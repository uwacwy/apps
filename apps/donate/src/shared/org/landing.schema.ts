import * as z from 'zod';

import { orgManifestSchema } from './manifest.schema';

/** Everything the public landing page at `/:slug` needs to render. */
export const orgLandingSchema = z.object({
  appealHtml: z.string(),
  locale: z.string(),
  manifest: orgManifestSchema,
  /** Null means the page composes a localized default. */
  seo: z.object({
    description: z.string().nullable(),
    title: z.string().nullable(),
  }),
  updatedAt: z.iso.datetime(),
});
export type OrgLanding = z.infer<typeof orgLandingSchema>;
