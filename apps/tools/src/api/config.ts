import type { Role } from '@tools/shared/auth';

import { loadUrlsConfig, type UrlsConfig } from '@urls/server';
import { existsSync } from 'node:fs';
import * as z from 'zod';

const booleanString = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

const csv = z
  .string()
  .optional()
  .transform((v) =>
    (v ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  );

const url = z.url().transform((v) => v.replace(/\/+$/, ''));

const envSchema = z.object({
  NG_ALLOWED_HOSTS: z.string().optional(),
  NODE_ENV: z.string().default('development'),
  OIDC_ADMIN_ROLES: csv,

  /** Scope that makes the IdP issue an access token for this API (Azure AD). */
  OIDC_API_SCOPE: z.string().optional(),
  OIDC_AUDIENCE: z.string().optional(),
  OIDC_CLIENT_ID: z.string().min(1).default('tools'),
  /** Role for any verified user without a role claim or listed email. */
  OIDC_DEFAULT_ROLE: z.enum(['admin', 'editor']).optional(),
  OIDC_EDITOR_ROLES: csv,
  OIDC_ISSUER: url.default('http://dex.localhost:5556/dex'),
  OIDC_JWKS_URL: z.url().optional(),
  OIDC_TRUSTED_ORIGINS: csv,

  TOOLS_ADMIN_EMAILS: csv,
  TOOLS_EDITOR_EMAILS: csv,
  TOOLS_PORT: z.coerce.number().int().positive().default(4000),
  /** Public origin of the tools site; its host is always allowed. */
  TOOLS_SITE_URL: z.url().optional(),
  /** Trust X-Forwarded-* from a reverse proxy (rate limiting, scheme). */
  TRUST_PROXY: booleanString.optional(),
});

export interface AppConfig {
  allowedHosts: string[];
  oidc: OidcConfig;
  port: number;
  production: boolean;
  trustProxy: boolean;
  urls: UrlsConfig;
}

export interface OidcConfig {
  /** Role/group claim values that grant admin. */
  adminRoles: string[];
  /** Extra scope requested so the access token's audience is this API. */
  apiScope: string | undefined;
  /** Expected `aud`. Azure AD uses the API's application ID URI. */
  audience: string;
  clientId: string;
  /** Role granted to every verified user (tenants without app roles). */
  defaultRole: null | Role;
  editorRoles: string[];
  /** Lower-case emails granted admin without a role claim (dev). */
  emailAdmins: string[];
  emailEditors: string[];
  issuer: string;
  /** Unset: discovered from the issuer's openid-configuration. */
  jwksUrl: string | undefined;
  /** Extra origins the OIDC service worker may call (e.g. userinfo). */
  trustedOrigins: string[];
}

// The repository-root `.env` belongs to the donate app (its DATABASE_URL,
// PORT and OIDC_CLIENT_ID would silently point tools at the wrong database
// and client), so tools only reads its own file.
// Dex's seeded users, so a fresh checkout can sign in. Never used in production.
const DEV_ADMIN_EMAILS = ['admin@example.org'];
const DEV_EDITOR_EMAILS = ['editor@example.org'];

const ENV_FILE = 'apps/tools/.env';

/** Loads `apps/tools/.env` (if present, without overriding real env) and validates. */
export function loadConfig(
  env: NodeJS.ProcessEnv = process.env,
): AppConfig {
  if (env === process.env && existsSync(ENV_FILE)) {
    process.loadEnvFile(ENV_FILE);
  }
  const parsed = envSchema.parse(
    env === process.env ? process.env : env,
  );
  const production = parsed.NODE_ENV === 'production';
  const lower = (list: string[]) =>
    list.map((e) => e.toLowerCase());

  return {
    allowedHosts: [
      ...(parsed.NG_ALLOWED_HOSTS ?? '')
        .split(',')
        .map((h) => h.trim())
        .filter(Boolean),
      ...(parsed.TOOLS_SITE_URL
        ? [new URL(parsed.TOOLS_SITE_URL).hostname]
        : []),
    ],
    oidc: {
      adminRoles: parsed.OIDC_ADMIN_ROLES,
      apiScope: parsed.OIDC_API_SCOPE,
      audience: parsed.OIDC_AUDIENCE ?? parsed.OIDC_CLIENT_ID,
      clientId: parsed.OIDC_CLIENT_ID,
      defaultRole: parsed.OIDC_DEFAULT_ROLE ?? null,
      editorRoles: parsed.OIDC_EDITOR_ROLES,
      emailAdmins: lower(
        parsed.TOOLS_ADMIN_EMAILS.length || production
          ? parsed.TOOLS_ADMIN_EMAILS
          : DEV_ADMIN_EMAILS,
      ),
      emailEditors: lower(
        parsed.TOOLS_EDITOR_EMAILS.length || production
          ? parsed.TOOLS_EDITOR_EMAILS
          : DEV_EDITOR_EMAILS,
      ),
      issuer: parsed.OIDC_ISSUER,
      jwksUrl: parsed.OIDC_JWKS_URL,
      trustedOrigins: parsed.OIDC_TRUSTED_ORIGINS,
    },
    port: parsed.TOOLS_PORT,
    production,
    trustProxy: parsed.TRUST_PROXY ?? false,
    urls: loadUrlsConfig(env),
  };
}
