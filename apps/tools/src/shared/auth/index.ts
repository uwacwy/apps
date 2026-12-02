import * as z from 'zod';

/** Public OIDC client settings served by `GET /api/auth/config`. */
export const authConfigSchema = z.object({
  clientId: z.string(),
  issuer: z.url(),
  scope: z.string(),
  /** Public base URL of the vanity host, e.g. https://s.uwacwy.org */
  shortBaseUrl: z.string(),
});
export type AuthConfig = z.infer<typeof authConfigSchema>;

/** `admin` manages every link; `editor` manages their own. */
export const roleSchema = z.enum(['admin', 'editor']);
export type Role = z.infer<typeof roleSchema>;

/** `GET /api/me`. `role` is null for signed-in users without access. */
export const meSchema = z.object({
  email: z.string().nullable(),
  name: z.string().nullable(),
  role: roleSchema.nullable(),
  subject: z.string(),
});
export type Me = z.infer<typeof meSchema>;
