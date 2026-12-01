import * as z from 'zod';

const claimName = z
  .string()
  .trim()
  .regex(/^[A-Za-z_][\w:.-]{0,99}$/, 'Invalid claim name');

const optionalClaim = claimName
  .nullish()
  .transform((v) => v ?? null);

/** Connector settings an administrator may edit (OIDC). */
export const oidcSettingsSchema = z.object({
  /** Claim renames applied by Dex before issuing our tokens. */
  claimMapping: z
    .object({
      email: optionalClaim,
      groups: optionalClaim,
      /**
       * Map an HR employee number here (e.g. `employeeNumber`): Dex
       * only forwards standard claims.
       */
      preferredUsername: optionalClaim,
    })
    .default({
      email: null,
      groups: null,
      preferredUsername: null,
    }),
  clientId: z.string().trim().min(1).max(500),
  getUserInfo: z.boolean().default(false),
  insecureSkipEmailVerified: z.boolean().default(false),
  issuer: z
    .url({ protocol: /^https?$/ })
    .transform((v) => v.replace(/\/+$/, '')),
  scopes: z
    .array(
      z
        .string()
        .trim()
        .regex(/^[\x21\x23-\x5B\x5D-\x7E]+$/, 'Invalid scope'),
    )
    .max(20)
    .default(['openid', 'profile', 'email']),
  userIdKey: optionalClaim,
  userNameKey: optionalClaim,
});
export type OidcSettings = z.infer<typeof oidcSettingsSchema>;

/**
 * Stored settings as returned by the API. Response schemas must not
 * contain transforms: the Fastify serializer encodes through them.
 */
export const oidcSettingsViewSchema = z.object({
  claimMapping: z.object({
    email: z.string().nullable(),
    groups: z.string().nullable(),
    preferredUsername: z.string().nullable(),
  }),
  clientId: z.string(),
  getUserInfo: z.boolean(),
  insecureSkipEmailVerified: z.boolean(),
  issuer: z.string(),
  scopes: z.array(z.string()),
  userIdKey: z.string().nullable(),
  userNameKey: z.string().nullable(),
}) satisfies z.ZodType<OidcSettings>;

const displayName = z.string().trim().min(1).max(80);

/**
 * `PUT /api/admin/orgs/:slug/idp`. `clientSecret` is write-only: leave
 * it empty to keep the stored secret.
 */
export const idpRequestSchema = z.discriminatedUnion('type', [
  z.object({
    clientSecret: z
      .string()
      .max(2000)
      .transform((v) => v.trim() || null)
      .nullish()
      .transform((v) => v ?? null),
    displayName,
    settings: oidcSettingsSchema,
    type: z.literal('oidc'),
  }),
]);
export type IdpRequest = z.input<typeof idpRequestSchema>;
export type IdpRequestParsed = z.output<typeof idpRequestSchema>;

export const idpTestResultSchema = z.object({
  at: z.iso.datetime(),
  details: z
    .object({
      authorizationEndpoint: z.string().nullable(),
      issuer: z.string().nullable(),
      scopesSupported: z.array(z.string()),
    })
    .nullable(),
  message: z.string(),
  ok: z.boolean(),
});
export type IdpTestResult = z.infer<typeof idpTestResultSchema>;

/** `GET /api/admin/orgs/:slug/idp` (never includes the secret). */
export const idpSchema = z.object({
  connectorId: z.string(),
  displayName: z.string(),
  hasClientSecret: z.boolean(),
  lastTest: idpTestResultSchema.nullable(),
  /** Callback URL to register with the partner identity provider. */
  redirectUri: z.string(),
  settings: oidcSettingsViewSchema,
  type: z.literal('oidc'),
  updatedAt: z.iso.datetime(),
});
export type Idp = z.infer<typeof idpSchema>;

/** Returned when no connector is configured yet. */
export const idpStatusSchema = z.object({
  idp: idpSchema.nullable(),
  redirectUri: z.string(),
});
export type IdpStatus = z.infer<typeof idpStatusSchema>;

export const idpTestRequestSchema = z.object({
  issuer: oidcSettingsSchema.shape.issuer,
});
export type IdpTestRequest = z.infer<
  typeof idpTestRequestSchema
>;
