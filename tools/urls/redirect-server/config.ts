import {
  booleanString,
  publicSettings,
  urlsEnvironmentSchema,
} from '@urls/server-shared';
import * as z from 'zod';

const schema = urlsEnvironmentSchema.extend({
  NODE_ENV: z.string().default('development'),
  REDIRECTOR_HTTP_PORT: z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .default(4100),
  TRUST_PROXY: booleanString.default(false),
  URL_SHORTENER_ROOT_REDIRECT: z
    .union([z.url(), z.literal('')])
    .optional(),
});

export type RedirectConfig = ReturnType<
  typeof loadRedirectConfig
>;

export function loadRedirectConfig(
  env: NodeJS.ProcessEnv = process.env,
) {
  const parsed = schema.parse(env);
  return {
    ...publicSettings(parsed),
    port: parsed.REDIRECTOR_HTTP_PORT,
    production: parsed.NODE_ENV === 'production',
    rootRedirect:
      parsed.URL_SHORTENER_ROOT_REDIRECT === ''
        ? undefined
        : parsed.URL_SHORTENER_ROOT_REDIRECT,
    trustProxy: parsed.TRUST_PROXY,
  };
}
