import type {
  CreateOrgRequest,
  Org,
  OrgContent,
  OrgContentRequest,
  OrgLanding,
  OrgManifest,
  UpdateOrgRequest,
} from '@donate/shared/org';

import { DEFAULT_THEME } from '@donate/shared/theme';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';

import type { Database } from '../db/client';

import { renderMarkdown } from '../content/markdown';
import { orgPublicDir, writeFileAtomic } from '../data-dir';
import {
  auditLog,
  organizations,
  orgContent,
  orgIdentityProviders,
} from '../db/schema';
import {
  badRequest,
  conflict,
  notFound,
  unavailable,
} from '../http-error';
import { createInlineSvgReader } from './inline-svg';
import {
  LogoValidationError,
  processLogo,
  readLogoInfo,
  removeLogo,
} from './org-logo';
import {
  StylesValidationError,
  type ThemeTokens,
  validateThemeStyles,
} from './org-styles';

export const DEFAULT_LOCALE = 'en-US';
export const MAX_LOGO_ALT_LENGTH = 250;

export interface OrgService {
  create(input: CreateOrgRequest, actor: string): Promise<Org>;
  deleteLogo(slug: string, actor: string): Promise<void>;
  deleteStyles(slug: string, actor: string): Promise<void>;
  get(slug: string): Promise<Org>;
  getContent(slug: string, locale: string): Promise<OrgContent>;
  /** Public landing data; null unless the organization is published. */
  getLanding(
    slug: string,
    locale: string,
  ): Promise<null | OrgLanding>;
  getManifest(org: Org): Promise<OrgManifest>;
  getPublishedManifest(
    slug: string,
  ): Promise<null | OrgManifest>;
  getStyles(slug: string): Promise<null | string>;
  list(): Promise<Org[]>;
  /** Organizations by ID (for scoping admin lists). */
  listByIds(ids: readonly string[]): Promise<Org[]>;
  listPublished(): Promise<{ slug: string; updatedAt: Date }[]>;
  putContent(
    slug: string,
    locale: string,
    input: OrgContentRequest,
    actor: string,
  ): Promise<OrgContent>;
  putLogo(
    slug: string,
    file: Buffer,
    alt: string,
    actor: string,
  ): Promise<OrgManifest>;
  putStyles(
    slug: string,
    css: string,
    actor: string,
  ): Promise<OrgManifest>;
  update(
    slug: string,
    input: UpdateOrgRequest,
    actor: string,
  ): Promise<Org>;
}
type ContentRow = typeof orgContent.$inferSelect;

type OrgRow = typeof organizations.$inferSelect;

export function createOrgService(deps: {
  /** Platform theme that organization overrides are checked against. */
  baseTheme?: () => Promise<ThemeTokens>;
  db: Database;
  publicDir: null | string;
}): OrgService {
  const { db } = deps;
  const readInlineSvg = createInlineSvgReader();

  function assetDir(slug: string): string {
    if (!deps.publicDir) {
      throw unavailable(
        'Asset storage is unavailable: DATA_DIR/public is not a directory.',
      );
    }
    return orgPublicDir(deps.publicDir, slug);
  }

  async function findRow(
    slug: string,
  ): Promise<OrgRow | undefined> {
    const [row] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, slug))
      .limit(1);
    return row;
  }

  async function requireRow(slug: string): Promise<OrgRow> {
    const row = await findRow(slug);
    if (!row) {
      throw notFound('Organization');
    }
    return row;
  }

  async function audit(
    actor: string,
    action: string,
    org: OrgRow,
    details?: Record<string, unknown>,
  ): Promise<void> {
    await db.insert(auditLog).values({
      action,
      actor,
      details,
      entityId: org.id,
      entityType: 'organization',
    });
  }

  async function touch(org: OrgRow): Promise<void> {
    await db
      .update(organizations)
      .set({ updatedAt: new Date() })
      .where(eq(organizations.id, org.id));
  }

  async function inlineLogo(
    slug: string,
    manifest: OrgManifest,
  ): Promise<null | string> {
    const logo = manifest.assets.logo;
    if (!deps.publicDir || logo?.type !== 'image/svg+xml') {
      return null;
    }
    const version = new URL(
      logo.src,
      'http://x',
    ).searchParams.get('v');
    return readInlineSvg(
      join(orgPublicDir(deps.publicDir, slug), 'logo.svg'),
      version ?? '',
      'org-logo',
    );
  }

  async function manifestFor(org: Org): Promise<OrgManifest> {
    let logo: OrgManifest['assets']['logo'] = null;
    let styles: null | string = null;
    if (deps.publicDir) {
      const dir = orgPublicDir(deps.publicDir, org.slug);
      const base = `/orgs/${org.slug}`;
      const info = await readLogoInfo(dir);
      if (info) {
        const v = `?v=${info.version}`;
        const svg = info.ext === 'svg';
        logo = {
          alt: org.logoAlt ?? '',
          height: info.height,
          includesName: org.logoIncludesName,
          raster: `${base}/logo.${svg ? 'png' : info.ext}${v}`,
          src: `${base}/logo.${info.ext}${v}`,
          type: info.type,
          webp: svg ? null : `${base}/logo.webp${v}`,
          width: info.width,
        };
      }
      try {
        const css = await stat(join(dir, 'styles.css'));
        if (css.isFile()) {
          styles = `${base}/styles.css?v=${String(Math.trunc(css.mtimeMs))}-${String(css.size)}`;
        }
      } catch {
        styles = null;
      }
    }
    return {
      assets: { logo, styles },
      name: org.name,
      slug: org.slug,
    };
  }

  const service: OrgService = {
    async create(input, actor) {
      try {
        return await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(organizations)
            .values({ name: input.name, slug: input.slug })
            .returning();
          if (!row) throw new Error('Insert returned no row');
          await tx.insert(auditLog).values({
            action: 'org.create',
            actor,
            details: { ...input },
            entityId: row.id,
            entityType: 'organization',
          });
          return toOrg(row);
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw conflict(
            'An organization with this address exists.',
          );
        }
        throw error;
      }
    },

    async deleteLogo(slug, actor) {
      const org = await requireRow(slug);
      await removeLogo(assetDir(slug));
      await db
        .update(organizations)
        .set({ logoAlt: null })
        .where(eq(organizations.id, org.id));
      await audit(actor, 'org.logo.delete', org);
    },

    async deleteStyles(slug, actor) {
      const org = await requireRow(slug);
      await rm(join(assetDir(slug), 'styles.css'), {
        force: true,
      });
      await touch(org);
      await audit(actor, 'org.styles.delete', org);
    },

    async get(slug) {
      return toOrg(await requireRow(slug));
    },

    async getContent(slug, locale) {
      const org = await requireRow(slug);
      const [row] = await db
        .select()
        .from(orgContent)
        .where(
          and(
            eq(orgContent.orgId, org.id),
            eq(orgContent.locale, locale),
          ),
        )
        .limit(1);
      if (!row) {
        throw notFound('Content');
      }
      return toContent(row);
    },

    async getLanding(slug, locale) {
      const row = await findRow(slug);
      if (row?.status !== 'published') {
        return null;
      }
      const contents = await db
        .select()
        .from(orgContent)
        .where(eq(orgContent.orgId, row.id))
        .orderBy(desc(orgContent.updatedAt));
      const content =
        contents.find((c) => c.locale === locale) ??
        contents.find((c) => c.locale === DEFAULT_LOCALE) ??
        contents[0];
      const org = toOrg(row);
      const manifest = await manifestFor(org);
      const [idp] = await db
        .select()
        .from(orgIdentityProviders)
        .where(eq(orgIdentityProviders.orgId, row.id))
        .limit(1);
      const updated = [
        row.updatedAt,
        content?.updatedAt,
        idp?.updatedAt,
      ].filter((d): d is Date => d !== undefined);
      return {
        appealHtml: content?.appealHtml ?? '',
        locale: content?.locale ?? DEFAULT_LOCALE,
        logoSvg: await inlineLogo(org.slug, manifest),
        manifest,
        seo: {
          description: content?.seoDescription ?? null,
          title: content?.seoTitle ?? null,
        },
        signIn: idp
          ? {
              connectorId: idp.connectorId,
              displayName: idp.displayName,
              label: content?.signInLabel ?? null,
            }
          : null,
        updatedAt: new Date(
          Math.max(...updated.map((d) => d.getTime())),
        ).toISOString(),
      };
    },

    getManifest: manifestFor,

    async getPublishedManifest(slug) {
      const row = await findRow(slug);
      return row?.status === 'published'
        ? manifestFor(toOrg(row))
        : null;
    },

    async getStyles(slug) {
      await requireRow(slug);
      try {
        return await readFile(
          join(assetDir(slug), 'styles.css'),
          'utf8',
        );
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          return null;
        }
        throw error;
      }
    },

    async list() {
      const rows = await db
        .select()
        .from(organizations)
        .orderBy(organizations.name);
      return rows.map(toOrg);
    },

    async listByIds(ids) {
      if (ids.length === 0) return [];
      const rows = await db
        .select()
        .from(organizations)
        .where(inArray(organizations.id, [...ids]))
        .orderBy(organizations.name);
      return rows.map(toOrg);
    },

    async listPublished() {
      return db
        .select({
          slug: organizations.slug,
          updatedAt: organizations.updatedAt,
        })
        .from(organizations)
        .where(eq(organizations.status, 'published'))
        .orderBy(organizations.slug);
    },

    async putContent(slug, locale, input, actor) {
      const org = await requireRow(slug);
      const values = {
        appealHtml: renderMarkdown(input.appealMarkdown),
        appealMarkdown: input.appealMarkdown,
        locale,
        orgId: org.id,
        seoDescription: input.seoDescription,
        seoTitle: input.seoTitle,
        signInLabel: input.signInLabel ?? null,
      };
      const [row] = await db
        .insert(orgContent)
        .values(values)
        .onConflictDoUpdate({
          set: { ...values, updatedAt: new Date() },
          target: [orgContent.orgId, orgContent.locale],
        })
        .returning();
      if (!row) throw new Error('Upsert returned no row');
      await touch(org);
      await audit(actor, 'org.content.put', org, { locale });
      return toContent(row);
    },

    async putLogo(slug, file, alt, actor) {
      const org = await requireRow(slug);
      const altText = alt.trim();
      if (!altText) {
        throw badRequest(
          'Alternative text for the logo is required.',
        );
      }
      if (altText.length > MAX_LOGO_ALT_LENGTH) {
        throw badRequest(
          `Alternative text must be at most ${String(MAX_LOGO_ALT_LENGTH)} characters.`,
        );
      }
      try {
        await processLogo(file, assetDir(slug));
      } catch (error) {
        if (error instanceof LogoValidationError) {
          throw badRequest(error.message);
        }
        throw error;
      }
      const [row] = await db
        .update(organizations)
        .set({ logoAlt: altText })
        .where(eq(organizations.id, org.id))
        .returning();
      await audit(actor, 'org.logo.put', org);
      return manifestFor(toOrg(row ?? org));
    },

    async putStyles(slug, css, actor) {
      const org = await requireRow(slug);
      let clean: string;
      try {
        clean = validateThemeStyles(
          css,
          await (deps.baseTheme?.() ?? DEFAULT_THEME),
        );
      } catch (error) {
        if (error instanceof StylesValidationError) {
          throw badRequest(error.message);
        }
        throw error;
      }
      await writeFileAtomic(
        join(assetDir(slug), 'styles.css'),
        clean,
      );
      await touch(org);
      await audit(actor, 'org.styles.put', org);
      return manifestFor(toOrg(org));
    },

    async update(slug, input, actor) {
      const org = await requireRow(slug);
      if (Object.keys(input).length === 0) {
        return toOrg(org);
      }
      const [row] = await db
        .update(organizations)
        .set(input)
        .where(eq(organizations.id, org.id))
        .returning();
      if (!row) throw notFound('Organization');
      await audit(actor, 'org.update', org, { ...input });
      return toOrg(row);
    },
  };

  return service;
}

function isUniqueViolation(error: unknown): boolean {
  const cause = (error as { cause?: { code?: string } }).cause;
  return (
    (error as { code?: string }).code === '23505' ||
    cause?.code === '23505'
  );
}

function toContent(row: ContentRow): OrgContent {
  return {
    appealHtml: row.appealHtml,
    appealMarkdown: row.appealMarkdown,
    locale: row.locale,
    seoDescription: row.seoDescription,
    seoTitle: row.seoTitle,
    signInLabel: row.signInLabel,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toOrg(row: OrgRow): Org {
  return {
    createdAt: row.createdAt.toISOString(),
    id: row.id,
    logoAlt: row.logoAlt,
    logoIncludesName: row.logoIncludesName,
    name: row.name,
    slug: row.slug,
    status: row.status,
    updatedAt: row.updatedAt.toISOString(),
  };
}
