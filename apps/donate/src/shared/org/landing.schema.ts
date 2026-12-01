import * as z from 'zod';

import { orgSignInSchema } from '../auth/auth.schema';
import { orgManifestSchema } from './manifest.schema';

/** Everything the public landing page at `/:slug` needs to render. */
export const orgLandingSchema = z.object({
  appealHtml: z.string(),
  locale: z.string(),
  /**
   * Sanitized, scoped SVG markup for inlining when the logo is a
   * small SVG (so it can use `currentColor`); otherwise null.
   */
  logoSvg: z.string().nullable(),
  manifest: orgManifestSchema,
  /** Null means the page composes a localized default. */
  seo: z.object({
    description: z.string().nullable(),
    title: z.string().nullable(),
  }),
  /** Null until the organization has a sign-in connector. */
  signIn: orgSignInSchema.nullable(),
  updatedAt: z.iso.datetime(),
});
export type OrgLanding = z.infer<typeof orgLandingSchema>;
