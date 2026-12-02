import {
  booleanString,
  publicSettings,
  urlsEnvironmentSchema,
} from '@urls/server-shared';
import { resolve } from 'node:path';
import * as z from 'zod';

const schema = urlsEnvironmentSchema.extend({
  DB_MIGRATE_ON_BOOT: booleanString.optional(),
  DB_MIGRATIONS_DIR: z
    .string()
    .default('tools/urls/server-shared/db/migrations'),
  HIT_RETENTION_DAYS: z.coerce.number().int().min(0).default(0),
  NODE_ENV: z.string().default('development'),
});

export type UrlsConfig = ReturnType<typeof loadUrlsConfig>;

export function loadUrlsConfig(env: NodeJS.ProcessEnv) {
  const parsed = schema.parse(env);
  return {
    ...publicSettings(parsed),
    hitRetentionDays: parsed.HIT_RETENTION_DAYS,
    migrateOnBoot:
      parsed.DB_MIGRATE_ON_BOOT ??
      parsed.NODE_ENV !== 'production',
    migrationsDir: resolve(parsed.DB_MIGRATIONS_DIR),
  };
}
