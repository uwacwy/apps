import * as z from 'zod';

/** Public OIDC client settings served by `GET /api/auth/config`. */
export const authConfigSchema = z.object({
  clientId: z.string(),
  issuer: z.url(),
  /** Connectors offered on the staff sign-in button. */
  platformConnectorIds: z.array(z.string()),
  scope: z.string(),
});
export type AuthConfig = z.infer<typeof authConfigSchema>;

export const adminRoleSchema = z.enum([
  'platform_admin',
  'org_admin',
]);
export type AdminRole = z.infer<typeof adminRoleSchema>;

export const orgRefSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
});
export type OrgRef = z.infer<typeof orgRefSchema>;

export const membershipSchema = z.object({
  org: orgRefSchema.nullable(),
  role: adminRoleSchema,
});
export type Membership = z.infer<typeof membershipSchema>;

export const userSchema = z.object({
  connectorId: z.string(),
  email: z.string().nullable(),
  id: z.uuid(),
  name: z.string().nullable(),
});
export type User = z.infer<typeof userSchema>;

/** `GET /api/me`: the signed-in user and what they may administer. */
export const meSchema = z.object({
  isPlatformAdmin: z.boolean(),
  memberships: z.array(membershipSchema),
  user: userSchema,
});
export type Me = z.infer<typeof meSchema>;

/**
 * How employees (and org admins) of an organization sign in. `label`
 * is an optional per-locale override of the default button text
 * ("Sign in with {displayName}").
 */
export const orgSignInSchema = z.object({
  connectorId: z.string(),
  displayName: z.string(),
  label: z.string().nullable(),
});
export type OrgSignIn = z.infer<typeof orgSignInSchema>;

/** `GET /api/orgs/:slug/employee/session`. */
export const employeeSessionSchema = z.object({
  org: orgRefSchema,
  user: z.object({
    email: z.string().nullable(),
    name: z.string().nullable(),
    /** Directory user ID (the connector's userIDKey claim). */
    subject: z.string(),
  }),
});
export type EmployeeSession = z.infer<
  typeof employeeSessionSchema
>;
