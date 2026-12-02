import type { FastifyBaseLogger } from 'fastify';

import {
  createUrlsRuntime,
  type UrlsRuntime,
} from '@urls/server';

import type { AppConfig } from './config';

import {
  type AuthGuards,
  createAuthGuards,
} from './auth/auth.guards';
import { createTokenVerifier } from './auth/token-verifier';

export interface Services {
  auth: AuthGuards;
  config: AppConfig;
  urls: UrlsRuntime;
}

/** Composition root for all server-side services. */
export async function createServices(
  config: AppConfig,
  log: FastifyBaseLogger,
): Promise<Services> {
  const verify = createTokenVerifier({
    audience: config.oidc.audience,
    issuer: config.oidc.issuer,
    jwksUrl: config.oidc.jwksUrl,
  });
  return {
    auth: createAuthGuards({ oidc: config.oidc, verify }),
    config,
    urls: await createUrlsRuntime(config.urls, log),
  };
}
