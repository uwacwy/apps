import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import * as z from 'zod';

const booleanString = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

const envSchema = z.object({
  ADMIN_DEV_TOKEN: z.string().min(16).optional(),
  DATA_DIR: z.string().default('./data'),
  DATABASE_URL: z
    .string()
    .default('postgres://donate:donate@localhost:5432/donate'),
  DB_MIGRATE_ON_BOOT: booleanString.optional(),
  DB_MIGRATIONS_DIR: z.string().optional(),
  NG_ALLOWED_HOSTS: z.string().optional(),
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
});

export interface AppConfig {
  /** Undefined disables the Phase 1 admin API entirely. */
  adminDevToken: string | undefined;
  allowedHosts: string[];
  databaseUrl: string;
  dataDir: string;
  migrateOnBoot: boolean;
  migrationsDir: string;
  port: number;
  production: boolean;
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

  return {
    adminDevToken: parsed.ADMIN_DEV_TOKEN,
    allowedHosts: (parsed.NG_ALLOWED_HOSTS ?? '')
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean),
    databaseUrl: parsed.DATABASE_URL,
    dataDir: resolve(parsed.DATA_DIR),
    migrateOnBoot: parsed.DB_MIGRATE_ON_BOOT ?? !production,
    migrationsDir: resolve(
      parsed.DB_MIGRATIONS_DIR ?? 'apps/donate/drizzle',
    ),
    port: parsed.PORT,
    production,
  };
}
