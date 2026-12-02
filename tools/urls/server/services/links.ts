import type {
  CreateLink,
  Link,
  LinkList,
  LinkListQuery,
  LinkStats,
  SlugAvailability,
  UpdateLink,
} from '@urls/shared';

import {
  conflict,
  type Database,
  hits,
  links,
  notFound,
  UrlsError,
} from '@urls/server-shared';
import { slugProblem } from '@urls/shared';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';

export interface Actor {
  identity: {
    email: null | string;
    name: null | string;
    subject: string;
  };
  role: 'admin' | 'editor';
}

export interface LinkService {
  checkSlug(
    slug: string,
    excludeId?: number,
  ): Promise<SlugAvailability>;
  create(actor: Actor, input: CreateLink): Promise<Link>;
  get(actor: Actor, id: number): Promise<Link>;
  list(actor: Actor, query: LinkListQuery): Promise<LinkList>;
  remove(actor: Actor, id: number): Promise<void>;
  stats(id: number, days: number): Promise<LinkStats>;
  update(
    actor: Actor,
    id: number,
    input: UpdateLink,
  ): Promise<Link>;
}

type Row = typeof links.$inferSelect & {
  linkHits: number;
  qrHits: number;
};

const UNIQUE_VIOLATION = '23505';

export function createLinkService(deps: {
  db: Database;
  /** Hosts whose URLs may not be shortened (avoids redirect loops). */
  shortHosts: string[];
}): LinkService {
  const { db } = deps;

  const hitCounts = db
    .select({
      linkHits:
        sql<number>`count(*) filter (where ${hits.source} = 'link')`
          .mapWith(Number)
          .as('link_hits'),
      linkId: hits.linkId,
      qrHits:
        sql<number>`count(*) filter (where ${hits.source} = 'qr')`
          .mapWith(Number)
          .as('qr_hits'),
    })
    .from(hits)
    .groupBy(hits.linkId)
    .as('hit_counts');

  const selection = {
    link: links,
    linkHits: sql<number>`coalesce(${hitCounts.linkHits}, 0)`
      .mapWith(Number)
      .as('link_hits'),
    qrHits: sql<number>`coalesce(${hitCounts.qrHits}, 0)`
      .mapWith(Number)
      .as('qr_hits'),
  };

  function toLink(actor: Actor, row: Row): Link {
    return {
      createdAt: row.createdAt.toISOString(),
      disabled: row.disabled,
      editable: canEdit(actor, row),
      expiresAt: row.expiresAt?.toISOString() ?? null,
      hits: { link: row.linkHits, qr: row.qrHits },
      id: row.id,
      notes: row.notes,
      ownerName: row.ownerName ?? row.ownerEmail,
      slug: row.urlSlug,
      targetUrl: row.targetUrl,
      title: row.title,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  function canEdit(
    actor: Actor,
    row: { ownerSub: string },
  ): boolean {
    return (
      actor.role === 'admin' ||
      row.ownerSub === actor.identity.subject
    );
  }

  async function load(id: number) {
    const [found] = await db
      .select(selection)
      .from(links)
      .leftJoin(hitCounts, eq(hitCounts.linkId, links.id))
      .where(eq(links.id, id));
    if (!found) {
      throw notFound('Link');
    }
    return {
      ...found.link,
      linkHits: found.linkHits,
      qrHits: found.qrHits,
    };
  }

  async function loadEditable(actor: Actor, id: number) {
    const row = await load(id);
    if (!canEdit(actor, row)) {
      throw new UrlsError(
        403,
        'Only the owner or an admin can change this link.',
      );
    }
    return row;
  }

  function assertTarget(targetUrl: string) {
    const host = new URL(targetUrl).hostname.toLowerCase();
    if (deps.shortHosts.includes(host)) {
      throw new UrlsError(
        400,
        'That address already points to the short link host.',
      );
    }
  }

  return {
    async checkSlug(slug, excludeId) {
      const problem = slugProblem(slug);
      if (problem) {
        return { available: false, reason: problem };
      }
      const [taken] = await db
        .select({ id: links.id })
        .from(links)
        .where(sql`lower(${links.urlSlug}) = lower(${slug})`);
      const available = !taken || taken.id === excludeId;
      return {
        available,
        reason: available
          ? null
          : 'That name is already in use.',
      };
    },

    async create(actor, input) {
      assertTarget(input.targetUrl);
      try {
        const [inserted] = await db
          .insert(links)
          .values({
            expiresAt: input.expiresAt
              ? new Date(input.expiresAt)
              : null,
            notes: input.notes,
            ownerEmail: actor.identity.email,
            ownerName: actor.identity.name,
            ownerSub: actor.identity.subject,
            targetUrl: input.targetUrl,
            title: input.title,
            ...(input.slug ? { urlSlug: input.slug } : {}),
          })
          .returning({ id: links.id });
        if (!inserted) {
          throw new Error('Link insert returned no row');
        }
        return toLink(actor, await load(inserted.id));
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw conflict('That name is already in use.');
        }
        throw error;
      }
    },

    async get(actor, id) {
      return toLink(actor, await load(id));
    },

    async list(actor, query) {
      const conditions: (SQL | undefined)[] = [];
      if (query.q) {
        const pattern = `%${query.q.replace(/[\\%_]/g, '\\$&')}%`;
        conditions.push(
          or(
            ilike(links.urlSlug, pattern),
            ilike(links.title, pattern),
            ilike(links.targetUrl, pattern),
          ),
        );
      }
      if (query.mine === '1') {
        conditions.push(
          eq(links.ownerSub, actor.identity.subject),
        );
      }
      const where = conditions.length
        ? and(...conditions)
        : undefined;
      const total = sql`coalesce(${hitCounts.linkHits}, 0) + coalesce(${hitCounts.qrHits}, 0)`;
      const order = {
        created: desc(links.createdAt),
        hits: desc(total),
        slug: asc(links.urlSlug),
        title: asc(sql`lower(${links.title})`),
      }[query.sort];

      const [rows, [counted]] = await Promise.all([
        db
          .select(selection)
          .from(links)
          .leftJoin(hitCounts, eq(hitCounts.linkId, links.id))
          .where(where)
          .orderBy(order, desc(links.id))
          .limit(query.limit)
          .offset(query.offset),
        db.select({ total: count() }).from(links).where(where),
      ]);
      return {
        items: rows.map((r) =>
          toLink(actor, {
            ...r.link,
            linkHits: r.linkHits,
            qrHits: r.qrHits,
          }),
        ),
        total: counted?.total ?? 0,
      };
    },

    async remove(actor, id) {
      await loadEditable(actor, id);
      await db.delete(links).where(eq(links.id, id));
    },

    async stats(id, days) {
      await load(id);
      const since = new Date();
      since.setUTCHours(0, 0, 0, 0);
      since.setUTCDate(since.getUTCDate() - (days - 1));
      const day = sql<string>`to_char(date_trunc('day', ${hits.hitAt} at time zone 'UTC'), 'YYYY-MM-DD')`;
      const rows = await db
        .select({
          day,
          link: sql<number>`count(*) filter (where ${hits.source} = 'link')`.mapWith(
            Number,
          ),
          qr: sql<number>`count(*) filter (where ${hits.source} = 'qr')`.mapWith(
            Number,
          ),
        })
        .from(hits)
        .where(and(eq(hits.linkId, id), gte(hits.hitAt, since)))
        .groupBy(day);
      const byDay = new Map(rows.map((r) => [r.day, r]));
      const daily: LinkStats['daily'] = [];
      const totals = { link: 0, qr: 0 };
      for (let i = 0; i < days; i++) {
        const d = new Date(since);
        d.setUTCDate(d.getUTCDate() + i);
        const key = d.toISOString().slice(0, 10);
        const found = byDay.get(key);
        const entry = {
          day: key,
          link: found?.link ?? 0,
          qr: found?.qr ?? 0,
        };
        totals.link += entry.link;
        totals.qr += entry.qr;
        daily.push(entry);
      }
      return { daily, totals };
    },

    async update(actor, id, input) {
      await loadEditable(actor, id);
      if (input.targetUrl) {
        assertTarget(input.targetUrl);
      }
      const values: Partial<typeof links.$inferInsert> = {};
      if (input.disabled !== undefined) {
        values.disabled = input.disabled;
      }
      if (input.expiresAt !== undefined) {
        values.expiresAt = input.expiresAt
          ? new Date(input.expiresAt)
          : null;
      }
      if (input.notes !== undefined) {
        values.notes = input.notes;
      }
      if (input.targetUrl !== undefined) {
        values.targetUrl = input.targetUrl;
      }
      if (input.title !== undefined) {
        values.title = input.title;
      }
      if (Object.keys(values).length) {
        await db
          .update(links)
          .set(values)
          .where(eq(links.id, id));
      }
      return toLink(actor, await load(id));
    },
  };
}

function isUniqueViolation(error: unknown): boolean {
  const code = (e: unknown) =>
    typeof e === 'object' && e !== null && 'code' in e
      ? e.code
      : undefined;
  return (
    code(error) === UNIQUE_VIOLATION ||
    code(
      typeof error === 'object' &&
        error !== null &&
        'cause' in error
        ? error.cause
        : undefined,
    ) === UNIQUE_VIOLATION
  );
}
