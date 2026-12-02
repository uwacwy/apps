import type { FastifyBaseLogger } from 'fastify';

import type { AppConfig } from './config';

import {
  type AuthGuards,
  createAuthGuards,
} from './auth/auth.guards';
import { createTokenVerifier } from './auth/token-verifier';
import {
  createDatabase,
  type DatabaseHandle,
} from './db/client';
import {
  createLinkService,
  type LinkService,
} from './links/link.service';
import {
  createRedirectService,
  type RedirectService,
} from './links/redirect.service';

export interface Services {
  auth: AuthGuards;
  config: AppConfig;
  database: DatabaseHandle;
  links: LinkService;
  redirects: RedirectService;
}

/** Composition root for all server-side services. */
export async function createServices(
  config: AppConfig,
  log: FastifyBaseLogger,
): Promise<Services> {
  const database = createDatabase(config.databaseUrl);
  if (config.migrateOnBoot) {
    await database.migrate(config.migrationsDir);
    log.info('Database migrations applied');
  }
  const verify = createTokenVerifier({
    audience: config.oidc.audience,
    issuer: config.oidc.issuer,
    jwksUrl: config.oidc.jwksUrl,
  });
  return {
    auth: createAuthGuards({ oidc: config.oidc, verify }),
    config,
    database,
    links: createLinkService({
      db: database.db,
      shortHosts: config.shortHosts,
    }),
    redirects: createRedirectService({ db: database.db }),
  };
}
