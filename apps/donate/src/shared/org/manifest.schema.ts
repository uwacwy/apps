import * as z from 'zod';

const rootRelativeUrl = z
  .string()
  .regex(/^\/\S*$/, 'Must be a root-relative URL');

export const logoAssetSchema = z.object({
  alt: z.string(),
  /** Display size in CSS pixels (stored at up to 2× for HiDPI). */
  height: z.number().int().positive(),
  /**
   * The logo shows the organization's name, so pages may hide the
   * name visually (keeping it for screen readers) to avoid saying
   * it twice.
   */
  includesName: z.boolean(),
  /**
   * Raster rendition for consumers without SVG support, such as
   * social previews (`og:image`). Equals `src` for raster logos.
   */
  raster: rootRelativeUrl,
  src: rootRelativeUrl,
  type: z.enum([
    'image/png',
    'image/jpeg',
    'image/gif',
    'image/svg+xml',
  ]),
  /** WebP variant of a raster logo; null for SVG. */
  webp: rootRelativeUrl.nullable(),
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
