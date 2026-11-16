import * as z from 'zod';

const optionalUrl = z.url().optional();
const optionalText = z.string().trim().min(1).optional();

/**
 * Shape of `${DATA_DIR}/app.json`. Every customer-facing piece of brand
 * information lives here (or in a matching BRAND_* env var) so the portal
 * can be operated by any organization.
 */
export const brandConfigSchema = z.object({
  footerMarkdown: optionalText,
  homepageUrl: optionalUrl,
  legalName: optionalText,
  logo: z
    .object({
      alt: z.string().trim().min(1),
      height: z.number().int().positive(),
      src: z.string().regex(/^\/\S*$/),
      width: z.number().int().positive(),
    })
    .optional(),
  name: z.string().trim().min(1),
  privacyUrl: optionalUrl,
  seo: z
    .object({
      description: optionalText,
      title: optionalText,
    })
    .default({}),
  shortName: optionalText,
  siteUrl: optionalUrl,
  supportEmail: z.email().optional(),
  supportPhone: optionalText,
  taxId: optionalText,
  termsUrl: optionalUrl,
});
export type BrandConfig = z.infer<typeof brandConfigSchema>;

/** Brand information as served to the browser by `GET /api/brand`. */
export const publicBrandSchema = brandConfigSchema
  .omit({ footerMarkdown: true })
  .extend({
    footerHtml: z.string().nullable(),
    shortName: z.string(),
    /** `${DATA_DIR}/public/brand/styles.css` when present. */
    styles: z.string().nullable(),
  });
export type PublicBrand = z.infer<typeof publicBrandSchema>;
