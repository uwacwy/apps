import { lt, sql } from 'drizzle-orm';

import type { Database } from '../db/client';

import { hits, type HitSource, links } from '../db/schema';

export interface RedirectService {
  /** Deletes raw hits older than `days`; returns how many. */
  prune(days: number): Promise<number>;
  /** Counts a click or scan. Stores only the link, source and time. */
  record(linkId: number, source: HitSource): Promise<void>;
  resolve(slug: string): Promise<Resolution>;
}

export type Resolution =
  | { id: number; kind: 'redirect'; targetUrl: string }
  | { kind: 'gone' }
  | { kind: 'missing' };

export function createRedirectService(deps: {
  db: Database;
}): RedirectService {
  const { db } = deps;
  return {
    async prune(days) {
      const cutoff = new Date(Date.now() - days * 86_400_000);
      const removed = await db
        .delete(hits)
        .where(lt(hits.hitAt, cutoff))
        .returning({ id: hits.id });
      return removed.length;
    },

    async record(linkId, source) {
      await db.insert(hits).values({ linkId, source });
    },

    async resolve(slug) {
      // Slugs are unique case-insensitively, so lookups ignore case.
      const [row] = await db
        .select({
          disabled: links.disabled,
          expiresAt: links.expiresAt,
          id: links.id,
          targetUrl: links.targetUrl,
        })
        .from(links)
        .where(sql`lower(${links.urlSlug}) = lower(${slug})`);
      if (!row) return { kind: 'missing' };
      if (
        row.disabled ||
        (row.expiresAt && row.expiresAt.getTime() <= Date.now())
      ) {
        return { kind: 'gone' };
      }
      return {
        id: row.id,
        kind: 'redirect',
        targetUrl: row.targetUrl,
      };
    },
  };
}
