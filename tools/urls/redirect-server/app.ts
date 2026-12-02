import {
  createDatabase,
  createLinkResolver,
} from '@urls/server-shared';
import Fastify from 'fastify';

import type { RedirectConfig } from './config';

import { redirectRoutes } from './routes';
import { recordHit } from './tracking/record';

export async function createRedirectApp(config: RedirectConfig) {
  const app = Fastify({
    logger: { level: config.production ? 'info' : 'debug' },
    trustProxy: config.trustProxy,
  });
  const database = createDatabase(config.databaseUrl, app.log);
  app.addHook('onClose', () => database.close());
  try {
    await database.ready();
    await app.register(redirectRoutes, {
      services: {
        qr: {
          resolver: createLinkResolver({ db: database.db }),
          shortBaseUrl: config.shortBaseUrl,
        },
        record: (id, source) =>
          recordHit(database.db, id, source),
        rootRedirect: config.rootRedirect,
        shortHosts: config.shortHosts,
      },
    });
    app.setNotFoundHandler((_request, reply) =>
      reply
        .code(404)
        .type('text/plain; charset=utf-8')
        .send('This short link does not exist.'),
    );
    await app.ready();
    return await app;
  } catch (error) {
    await app.close();
    throw error;
  }
}
