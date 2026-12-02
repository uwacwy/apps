import * as z from 'zod';

export const booleanString = z
  .enum(['true', 'false', '1', '0'])
  .transform((value) => value === 'true' || value === '1');

export const urlsEnvironmentSchema = z.object({
  DATABASE_URL: z
    .string()
    .default('postgres://tools:tools@localhost:5433/tools'),
  SHORT_BASE_URL: z
    .url()
    .transform((value) => value.replace(/\/+$/, ''))
    .default('http://s.localhost:4101'),
  SHORT_HOSTS: z.string().default(''),
});

export function publicSettings(
  env: z.output<typeof urlsEnvironmentSchema>,
) {
  const hosts = env.SHORT_HOSTS.split(',')
    .map((host) => host.trim())
    .filter(Boolean);
  return {
    databaseUrl: env.DATABASE_URL,
    shortBaseUrl: env.SHORT_BASE_URL,
    shortHosts: (hosts.length
      ? hosts
      : [new URL(env.SHORT_BASE_URL).hostname]
    ).map((host) => host.toLowerCase()),
  };
}
