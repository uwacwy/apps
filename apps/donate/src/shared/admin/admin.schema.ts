import * as z from 'zod';

import { brandConfigSchema } from '../brand/brand.schema';

export const adminMemberSchema = z.object({
  connectorId: z.string(),
  createdAt: z.iso.datetime(),
  email: z.string().nullable(),
  /** Membership ID (used to remove access). */
  id: z.uuid(),
  name: z.string().nullable(),
  userId: z.uuid(),
});
export type AdminMember = z.infer<typeof adminMemberSchema>;

export const adminInviteSchema = z.object({
  createdAt: z.iso.datetime(),
  email: z.string(),
  id: z.uuid(),
});
export type AdminInvite = z.infer<typeof adminInviteSchema>;

/** Administrators of one organization, or platform administrators. */
export const adminListSchema = z.object({
  invites: z.array(adminInviteSchema),
  members: z.array(adminMemberSchema),
});
export type AdminList = z.infer<typeof adminListSchema>;

export const inviteRequestSchema = z.object({
  email: z.email().trim().toLowerCase().max(320),
});
export type InviteRequest = z.infer<typeof inviteRequestSchema>;

export const idParamsSchema = z.object({ id: z.uuid() });

export const markdownPreviewRequestSchema = z.object({
  markdown: z.string().max(20_000),
});
export const markdownPreviewSchema = z.object({
  html: z.string(),
});
export type MarkdownPreview = z.infer<
  typeof markdownPreviewSchema
>;

/** `GET /api/admin/brand`: editable `app.json` plus env-locked keys. */
export const brandSettingsSchema = z.object({
  config: brandConfigSchema,
  /** Dotted keys overridden by BRAND_* environment variables. */
  locked: z.array(z.string()),
});
export type BrandSettings = z.infer<typeof brandSettingsSchema>;
