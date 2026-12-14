import * as z from 'zod';

export const booleanString = z
  .enum(['true', 'false', '1', '0'])
  .transform((value) => value === 'true' || value === '1');

export const urlsEnvironmentSchema = z.object({
  DATABASE_URL: z
    .string()
    .default('postgres://tools:tools@localhost:5433/tools'),
  REDIRECTOR_SITE_URL: z
    .url()
    .transform((value) => value.replace(/\/+$/, ''))
    .default('http://s.localhost:4100'),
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
    shortBaseUrl: env.REDIRECTOR_SITE_URL,
    shortHosts: (hosts.length
      ? hosts
      : [new URL(env.REDIRECTOR_SITE_URL).hostname]
    ).map((host) => host.toLowerCase()),
  };
}
