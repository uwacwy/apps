import { sql } from 'drizzle-orm';

import type { Database } from './db/client';

import { links } from './db/schema';

export interface LinkResolver {
  resolve(slug: string): Promise<Resolution>;
}

export type Resolution =
  | { id: number; kind: 'redirect'; targetUrl: string }
  | { kind: 'gone' }
  | { kind: 'missing' };

export function createLinkResolver(deps: {
  db: Database;
}): LinkResolver {
  const { db } = deps;
  return {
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
      if (!row) {
        return { kind: 'missing' };
      }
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
