import * as z from 'zod';

/**
 * Slugs that collide with application routes, API prefixes or well-known
 * files and therefore can never be used for an organization.
 */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'about',
  'accessibility',
  'account',
  'admin',
  'api',
  'assets',
  'auth',
  'brand',
  'contact',
  'donate',
  'enroll',
  'help',
  'login',
  'logout',
  'media',
  'orgs',
  'privacy',
  'public',
  'robots',
  'sitemap',
  'static',
  'terms',
]);

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9](?:[a-z0-9-]{0,62})$/, {
    message:
      'Use 1–63 lowercase letters, numbers or hyphens, starting with a letter or number.',
  })
  .refine((slug) => !RESERVED_SLUGS.has(slug), {
    message: 'This address is reserved.',
  });

export type Slug = z.infer<typeof slugSchema>;
