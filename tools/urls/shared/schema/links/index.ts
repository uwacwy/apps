import * as z from 'zod';

export const SLUG_PATTERN = /^[A-Za-z0-9_-]{3,64}$/;

/**
 * Slugs that would shadow short-host routes or well-known files.
 * Compared case-insensitively.
 */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'admin',
  'api',
  'app',
  'assets',
  'auth',
  'favicon',
  'health',
  'healthz',
  'login',
  'logout',
  'qr',
  'robots',
  'static',
  'tools',
  'urls',
  'www',
]);

export const MAX_TARGET_URL_LENGTH = 2048;

/** A reason the slug cannot be used, or null when it is acceptable. */
export function slugProblem(slug: string): null | string {
  if (!SLUG_PATTERN.test(slug)) {
    return 'Use 3 to 64 letters, numbers, hyphens or underscores.';
  }
  if (RESERVED_SLUGS.has(slug.toLowerCase())) {
    return 'That name is reserved. Choose another.';
  }
  return null;
}

export const slugSchema = z
  .string()
  .superRefine((value, ctx) => {
    const problem = slugProblem(value);
    if (problem) {
      ctx.addIssue({ code: 'custom', message: problem });
    }
  });

export const targetUrlSchema = z
  .string()
  .trim()
  .max(MAX_TARGET_URL_LENGTH)
  .refine(
    (value) => {
      try {
        const { protocol } = new URL(value);
        return protocol === 'https:' || protocol === 'http:';
      } catch {
        return false;
      }
    },
    {
      message: 'Enter a full web address starting with https://',
    },
  );

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable();

const expiresAt = z.iso.datetime({ offset: true }).nullable();

export const createLinkSchema = z.object({
  expiresAt: expiresAt.default(null),
  notes: optionalText(2000).default(null),
  /** Leave empty to have a short unique slug generated. */
  slug: slugSchema.nullish().transform((v) => v ?? null),
  targetUrl: targetUrlSchema,
  title: optionalText(200).default(null),
});
export type CreateLink = z.output<typeof createLinkSchema>;

/** The slug is fixed once created so printed QR codes keep working. */
export const updateLinkSchema = z.object({
  disabled: z.boolean().optional(),
  expiresAt: expiresAt.optional(),
  notes: optionalText(2000).optional(),
  targetUrl: targetUrlSchema.optional(),
  title: optionalText(200).optional(),
});
export type UpdateLink = z.output<typeof updateLinkSchema>;

export const linkSchema = z.object({
  createdAt: z.iso.datetime(),
  disabled: z.boolean(),
  /** The signed-in user may edit and delete this link. */
  editable: z.boolean(),
  expiresAt: z.iso.datetime().nullable(),
  /** Scans and clicks over the link's lifetime. */
  hits: z.object({ link: z.number(), qr: z.number() }),
  id: z.number().int(),
  notes: z.string().nullable(),
  ownerName: z.string().nullable(),
  slug: z.string(),
  targetUrl: z.string(),
  title: z.string().nullable(),
  updatedAt: z.iso.datetime(),
});
export type Link = z.infer<typeof linkSchema>;

export const linkListSchema = z.object({
  items: z.array(linkSchema),
  total: z.number().int(),
});
export type LinkList = z.infer<typeof linkListSchema>;

export const linkListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  mine: z.enum(['0', '1']).optional(),
  offset: z.coerce.number().int().min(0).default(0),
  q: z.string().trim().max(200).optional(),
  sort: z
    .enum(['created', 'hits', 'slug', 'title'])
    .default('created'),
});
export type LinkListQuery = z.output<typeof linkListQuerySchema>;

export const slugAvailabilitySchema = z.object({
  available: z.boolean(),
  /** Why the slug is unavailable, when it is. */
  reason: z.string().nullable(),
});
export type SlugAvailability = z.infer<
  typeof slugAvailabilitySchema
>;

export const STATS_MAX_DAYS = 365;

export const linkStatsQuerySchema = z.object({
  days: z.coerce
    .number()
    .int()
    .min(1)
    .max(STATS_MAX_DAYS)
    .default(30),
});

export const linkStatsSchema = z.object({
  /** One entry per calendar day, oldest first, zero-filled. */
  daily: z.array(
    z.object({
      day: z.iso.date(),
      link: z.number(),
      qr: z.number(),
    }),
  ),
  totals: z.object({ link: z.number(), qr: z.number() }),
});
export type LinkStats = z.infer<typeof linkStatsSchema>;
