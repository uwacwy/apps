import type { FastifyBaseLogger } from 'fastify';

import type { AppConfig } from './config';

import {
  type AccessService,
  createAccessService,
} from './auth/access.service';
import {
  type AuthGuards,
  createAuthGuards,
} from './auth/auth.guards';
import { createTokenVerifier } from './auth/token-verifier';
import {
  type BrandStore,
  createBrandStore,
} from './brand/brand.store';
import {
  preparePublicDir,
  type PublicDirStatus,
} from './data-dir';
import {
  createDatabase,
  type DatabaseHandle,
} from './db/client';
import {
  createDexClient,
  type DexConnectorApi,
} from './dex/dex.client';
import {
  createIdpService,
  type IdpService,
} from './idp/idp.service';
import {
  createOrgService,
  type OrgService,
} from './orgs/org.service';

export interface Services {
  access: AccessService;
  auth: AuthGuards;
  brand: BrandStore;
  config: AppConfig;
  database: DatabaseHandle;
  dex: DexConnectorApi;
  idp: IdpService;
  orgs: OrgService;
  publicDir: PublicDirStatus;
}

/** Composition root for all server-side services. */
export async function createServices(
  config: AppConfig,
  log: FastifyBaseLogger,
): Promise<Services> {
  const publicDir = await preparePublicDir(config.dataDir);
  if (publicDir.status === 'ignored') {
    log.warn(
      { path: publicDir.path, reason: publicDir.reason },
      'DATA_DIR/public is not served',
    );
  } else {
    log.info(publicDir, 'Serving DATA_DIR/public');
  }
  const servedPublicDir =
    publicDir.status === 'ignored' ? null : publicDir.path;

  const database = createDatabase(config.databaseUrl);
  if (config.migrateOnBoot) {
    await database.migrate(config.migrationsDir);
    log.info('Database migrations applied');
  }

  if (config.adminDevToken) {
    log.warn(
      'ADMIN_DEV_TOKEN is set: it grants platform admin access.',
    );
  }

  const brand = createBrandStore({
    dataDir: config.dataDir,
    publicDir: servedPublicDir,
  });
  const orgs = createOrgService({
    baseTheme: () => brand.getTheme(),
    db: database.db,
    publicDir: servedPublicDir,
  });
  const access = createAccessService({
    db: database.db,
    platformConnectorIds: config.oidc.platformConnectorIds,
    platformEmails: config.oidc.platformEmails,
  });
  const dex = createDexClient(config.dex);
  const idp = createIdpService({
    db: database.db,
    dex,
    discovery: { allowPrivate: !config.production },
    redirectUri: config.oidc.connectorRedirectUri,
  });

  return {
    access,
    auth: createAuthGuards({
      access,
      devToken: config.adminDevToken,
      idp,
      orgs,
      verify: createTokenVerifier({
        audience: config.oidc.clientId,
        issuer: config.oidc.issuer,
      }),
    }),
    brand,
    config,
    database,
    dex,
    idp,
    orgs,
    publicDir,
  };
}
