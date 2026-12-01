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

const envSchema = z.object({
  ADMIN_DEV_TOKEN: z
    .string()
    .transform((v) => v.trim() || undefined)
    .pipe(z.string().min(16).optional())
    .optional(),
  DATA_DIR: z.string().default('./data'),
  DATABASE_URL: z
    .string()
    .default('postgres://donate:donate@localhost:5432/donate'),
  DB_MIGRATE_ON_BOOT: booleanString.optional(),
  DB_MIGRATIONS_DIR: z.string().optional(),
  DEX_CONNECTOR_REDIRECT_URI: z.url().optional(),
  DEX_GRPC_ADDR: z.string().default('localhost:5557'),
  DEX_GRPC_TLS_CA: z.string().optional(),
  DEX_GRPC_TLS_CERT: z.string().optional(),
  DEX_GRPC_TLS_KEY: z.string().optional(),
  NG_ALLOWED_HOSTS: z.string().optional(),
  NODE_ENV: z.string().default('development'),
  OIDC_CLIENT_ID: z.string().min(1).default('donate'),
  OIDC_ISSUER: z
    .url()
    .default('http://dex.localhost:5556/dex')
    .transform((v) => v.replace(/\/+$/, '')),
  PLATFORM_ADMIN_CONNECTOR_IDS: csv,
  PLATFORM_ADMIN_EMAILS: csv,
  PORT: z.coerce.number().int().positive().default(4000),
});

export interface AppConfig {
  /**
   * Non-production fallback credential that acts as a platform admin
   * (scripts and tests). Rejected when NODE_ENV=production.
   */
  adminDevToken: string | undefined;
  allowedHosts: string[];
  databaseUrl: string;
  dataDir: string;
  dex: DexGrpcConfig;
  migrateOnBoot: boolean;
  migrationsDir: string;
  oidc: OidcConfig;
  port: number;
  production: boolean;
}

export interface DexGrpcConfig {
  address: string;
  /** PEM file paths; all three enable mutual TLS. */
  tls: null | {
    ca: string;
    cert: string | undefined;
    key: string | undefined;
  };
}

export interface OidcConfig {
  clientId: string;
  /** Callback that partner identity providers must register. */
  connectorRedirectUri: string;
  issuer: string;
  /** Connectors whose users may become platform administrators. */
  platformConnectorIds: string[];
  /** Lower-case verified emails promoted to platform admin. */
  platformEmails: string[];
}

/** Loads `.env` (if present, without overriding real env) and validates. */
export function loadConfig(
  env: NodeJS.ProcessEnv = process.env,
): AppConfig {
  if (env === process.env && existsSync('.env')) {
    process.loadEnvFile('.env');
  }
  const parsed = envSchema.parse(env);
  const production = parsed.NODE_ENV === 'production';
  if (production && parsed.ADMIN_DEV_TOKEN) {
    throw new Error(
      'ADMIN_DEV_TOKEN must not be set in production.',
    );
  }
  const tlsCa = parsed.DEX_GRPC_TLS_CA;

  return {
    adminDevToken: parsed.ADMIN_DEV_TOKEN,
    allowedHosts: (parsed.NG_ALLOWED_HOSTS ?? '')
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean),
    databaseUrl: parsed.DATABASE_URL,
    dataDir: resolve(parsed.DATA_DIR),
    dex: {
      address: parsed.DEX_GRPC_ADDR,
      tls: tlsCa
        ? {
            ca: tlsCa,
            cert: parsed.DEX_GRPC_TLS_CERT,
            key: parsed.DEX_GRPC_TLS_KEY,
          }
        : null,
    },
    migrateOnBoot: parsed.DB_MIGRATE_ON_BOOT ?? !production,
    migrationsDir: resolve(
      parsed.DB_MIGRATIONS_DIR ?? 'apps/donate/drizzle',
    ),
    oidc: {
      clientId: parsed.OIDC_CLIENT_ID,
      connectorRedirectUri:
        parsed.DEX_CONNECTOR_REDIRECT_URI ??
        `${parsed.OIDC_ISSUER}/callback`,
      issuer: parsed.OIDC_ISSUER,
      platformConnectorIds: parsed.PLATFORM_ADMIN_CONNECTOR_IDS,
      platformEmails: parsed.PLATFORM_ADMIN_EMAILS.map((e) =>
        e.toLowerCase(),
      ),
    },
    port: parsed.PORT,
    production,
  };
}
