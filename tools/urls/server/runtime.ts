import type { FastifyBaseLogger } from 'fastify';

import {
  createDatabase,
  createLinkResolver,
  type QrServices,
} from '@urls/server-shared';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

import type { UrlsConfig } from './config';

import { pruneHits } from './maintenance/prune';
import { createLinkService } from './services/links';

export type UrlsRuntime = Awaited<
  ReturnType<typeof createUrlsRuntime>
>;

export async function createUrlsRuntime(
  config: UrlsConfig,
  log: FastifyBaseLogger,
) {
  const database = createDatabase(config.databaseUrl, log);
  let timer: NodeJS.Timeout | undefined;
  let pruning: Promise<unknown> = Promise.resolve();
  try {
    if (config.migrateOnBoot) {
      await migrate(database.db, {
        migrationsFolder: config.migrationsDir,
      });
      log.info('URLs database migrations applied');
    }
    const links = createLinkService({
      db: database.db,
      shortHosts: config.shortHosts,
    });
    const qr: QrServices = {
      resolver: createLinkResolver({ db: database.db }),
      shortBaseUrl: config.shortBaseUrl,
    };
    if (config.hitRetentionDays > 0) {
      const prune = () => {
        pruning = pruning
          .then(() =>
            pruneHits(database.db, config.hitRetentionDays),
          )
          .catch((error: unknown) => {
            log.error(error);
          });
      };
      prune();
      timer = setInterval(prune, 86_400_000);
      timer.unref();
    }
    return {
      close: async () => {
        clearInterval(timer);
        await pruning;
        await database.close();
      },
      links,
      ping: () => database.ping(),
      publicConfig: { shortBaseUrl: config.shortBaseUrl },
      qr,
    };
  } catch (error) {
    clearInterval(timer);
    await database.close();
    throw error;
  }
}
