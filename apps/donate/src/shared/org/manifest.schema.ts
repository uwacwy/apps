import * as z from 'zod';

const rootRelativeUrl = z
  .string()
  .regex(/^\/\S*$/, 'Must be a root-relative URL');

export const logoAssetSchema = z.object({
  alt: z.string(),
  height: z.number().int().positive(),
  src: rootRelativeUrl,
  type: z.enum(['image/png', 'image/jpeg', 'image/gif']),
  webp: rootRelativeUrl,
  width: z.number().int().positive(),
});
export type LogoAsset = z.infer<typeof logoAssetSchema>;

/** Which per-organization override files exist under DATA_DIR/public. */
export const orgManifestSchema = z.object({
  assets: z.object({
    logo: logoAssetSchema.nullable(),
    styles: rootRelativeUrl.nullable(),
  }),
  name: z.string(),
  slug: z.string(),
});
export type OrgManifest = z.infer<typeof orgManifestSchema>;
