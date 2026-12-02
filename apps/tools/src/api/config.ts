import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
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
  DATABASE_URL: z
    .string()
    .default('postgres://tools:tools@localhost:5433/tools'),
  DB_MIGRATE_ON_BOOT: booleanString.optional(),
  DB_MIGRATIONS_DIR: z.string().optional(),
  HIT_RETENTION_DAYS: z.coerce.number().int().min(0).default(0),
  NG_ALLOWED_HOSTS: z.string().optional(),
  NODE_ENV: z.string().default('development'),
  OIDC_ADMIN_ROLES: csv,
  OIDC_AUDIENCE: z.string().optional(),
  OIDC_CLIENT_ID: z.string().min(1).default('tools'),
  OIDC_EDITOR_ROLES: csv,
  OIDC_ISSUER: url.default('http://dex.localhost:5556/dex'),
  OIDC_JWKS_URL: z.url().optional(),
  PORT: z.coerce.number().int().positive().default(4100),
  /** Public origin of the vanity host, e.g. https://s.uwacwy.org */
  SHORT_BASE_URL: url.default('http://s.localhost:4100'),
  /** Hostnames (no port) served by the public redirector. */
  SHORT_HOSTS: csv,
  TOOLS_ADMIN_EMAILS: csv,
  TOOLS_EDITOR_EMAILS: csv,
  /** Trust X-Forwarded-* from a reverse proxy (rate limiting, scheme). */
  TRUST_PROXY: booleanString.optional(),
  /** Where the short host's `/` redirects (e.g. the main website). */
  URL_SHORTENER_ROOT_REDIRECT: z
    .union([z.url(), z.literal('')])
    .optional(),
});

export interface AppConfig {
  allowedHosts: string[];
  databaseUrl: string;
  /** Raw hits older than this many days are deleted; 0 keeps them. */
  hitRetentionDays: number;
  migrateOnBoot: boolean;
  migrationsDir: string;
  oidc: OidcConfig;
  port: number;
  production: boolean;
  rootRedirect: string | undefined;
  shortBaseUrl: string;
  shortHosts: string[];
  trustProxy: boolean;
}

export interface OidcConfig {
  /** Role/group claim values that grant admin. */
  adminRoles: string[];
  /** Expected `aud`. Azure AD uses the API's application ID URI. */
  audience: string;
  clientId: string;
  editorRoles: string[];
  /** Lower-case emails granted admin without a role claim (dev). */
  emailAdmins: string[];
  emailEditors: string[];
  issuer: string;
  jwksUrl: string;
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
  const shortHosts = (
    parsed.SHORT_HOSTS.length
      ? parsed.SHORT_HOSTS
      : [new URL(parsed.SHORT_BASE_URL).hostname]
  ).map((h) => h.toLowerCase());
  const lower = (list: string[]) =>
    list.map((e) => e.toLowerCase());

  return {
    allowedHosts: (parsed.NG_ALLOWED_HOSTS ?? '')
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean),
    databaseUrl: parsed.DATABASE_URL,
    hitRetentionDays: parsed.HIT_RETENTION_DAYS,
    migrateOnBoot: parsed.DB_MIGRATE_ON_BOOT ?? !production,
    migrationsDir: resolve(
      parsed.DB_MIGRATIONS_DIR ?? 'apps/tools/drizzle',
    ),
    oidc: {
      adminRoles: parsed.OIDC_ADMIN_ROLES,
      audience: parsed.OIDC_AUDIENCE ?? parsed.OIDC_CLIENT_ID,
      clientId: parsed.OIDC_CLIENT_ID,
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
      jwksUrl:
        parsed.OIDC_JWKS_URL ?? `${parsed.OIDC_ISSUER}/keys`,
    },
    port: parsed.PORT,
    production,
    rootRedirect:
      parsed.URL_SHORTENER_ROOT_REDIRECT || undefined,
    shortBaseUrl: parsed.SHORT_BASE_URL,
    shortHosts,
    trustProxy: parsed.TRUST_PROXY ?? false,
  };
}
