import type { FastifyBaseLogger } from 'fastify';

import type { AppConfig } from './config';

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
  createOrgService,
  type OrgService,
} from './orgs/org.service';

export interface Services {
  brand: BrandStore;
  config: AppConfig;
  database: DatabaseHandle;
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

  return {
    brand: createBrandStore({
      dataDir: config.dataDir,
      publicDir: servedPublicDir,
    }),
    config,
    database,
    orgs: createOrgService({
      db: database.db,
      publicDir: servedPublicDir,
    }),
    publicDir,
  };
}
