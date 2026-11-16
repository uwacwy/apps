import * as z from 'zod';

import { slugSchema } from './slug.schema';

export const orgStatusSchema = z.enum([
  'draft',
  'published',
  'archived',
]);
export type OrgStatus = z.infer<typeof orgStatusSchema>;

export const localeSchema = z
  .string()
  .regex(/^[a-z]{2,3}(?:-[A-Z]{2})?$/, 'Invalid locale tag');

export const orgSchema = z.object({
  createdAt: z.iso.datetime(),
  id: z.uuid(),
  logoAlt: z.string().nullable(),
  name: z.string(),
  slug: z.string(),
  status: orgStatusSchema,
  updatedAt: z.iso.datetime(),
});
export type Org = z.infer<typeof orgSchema>;

export const orgListSchema = z.array(orgSchema);

export const createOrgRequestSchema = z.object({
  name: z.string().trim().min(2).max(200),
  slug: slugSchema,
});
export type CreateOrgRequest = z.infer<
  typeof createOrgRequestSchema
>;

export const updateOrgRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(200),
    status: orgStatusSchema,
  })
  .partial();
export type UpdateOrgRequest = z.infer<
  typeof updateOrgRequestSchema
>;

export const orgContentRequestSchema = z.object({
  appealMarkdown: z.string().max(20_000),
  seoDescription: z.string().trim().max(300).nullable(),
  seoTitle: z.string().trim().max(120).nullable(),
});
export type OrgContentRequest = z.infer<
  typeof orgContentRequestSchema
>;

export const orgContentSchema = orgContentRequestSchema.extend({
  appealHtml: z.string(),
  locale: localeSchema,
  updatedAt: z.iso.datetime(),
});
export type OrgContent = z.infer<typeof orgContentSchema>;

export const orgSlugParamsSchema = z.object({
  slug: slugSchema,
});
export const orgContentParamsSchema = orgSlugParamsSchema.extend(
  {
    locale: localeSchema,
  },
);
