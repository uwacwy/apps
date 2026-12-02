import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { join } from 'node:path';

import { loadConfig } from './api/config';
import { apiPlugin } from './api/plugins/api.plugin';
import { oidcWorkerRoutes } from './api/routes/oidc-worker.route';
import {
  hostPattern,
  shortRoutes,
} from './api/routes/short.route';
import { createServices } from './api/services';

const browserDistFolder = join(
  import.meta.dirname,
  '../browser',
);
const config = loadConfig();

const angularApp = new AngularNodeAppEngine({
  allowedHosts: config.allowedHosts,
});

const HOUR_MS = 3_600_000;

function buildApp(): FastifyInstance {
  const app = Fastify({
    logger: { level: config.production ? 'info' : 'debug' },
    trustProxy: config.trustProxy,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  const shortHost = hostPattern(config.shortHosts);

  void app.register(async (root) => {
    const services = await createServices(config, root.log);
    let pruneTimer: NodeJS.Timeout | undefined;
    if (config.hitRetentionDays > 0) {
      const prune = () =>
        services.redirects
          .prune(config.hitRetentionDays)
          .catch((error: unknown) => {
            root.log.error(error);
          });
      void prune();
      pruneTimer = setInterval(prune, 24 * HOUR_MS);
      pruneTimer.unref();
    }
    root.addHook('onClose', async () => {
      clearInterval(pruneTimer);
      await services.database.close();
    });

    // The short host serves only the redirector, never the admin app.
    root.addHook('onRequest', (request, reply, done) => {
      if (
        shortHost.test(request.headers.host ?? '') &&
        (request.url.startsWith('/api/') ||
          request.url.startsWith('/OidcTrustedDomains'))
      ) {
        void reply.code(404).send('Not found');
        return;
      }
      done();
    });

    await root.register(shortRoutes, { services });
    await root.register(apiPlugin, { prefix: '/api', services });
    await root.register(oidcWorkerRoutes, { services });

    await root.register(fastifyStatic, {
      index: false,
      maxAge: '1y',
      redirect: false,
      root: browserDistFolder,
      setHeaders: (reply, path) => {
        // Service workers must update promptly after deploys.
        if (path.endsWith('OidcServiceWorker.js')) {
          void reply.header('cache-control', 'no-cache');
        }
      },
      wildcard: false,
    });

    root.setNotFoundHandler(async (request, reply) => {
      if (shortHost.test(request.hostname)) {
        return reply
          .code(404)
          .type('text/plain; charset=utf-8')
          .send('This short link does not exist.');
      }
      if (
        request.method !== 'GET' &&
        request.method !== 'HEAD'
      ) {
        return reply.code(404).send({ message: 'Not Found' });
      }
      const response = await angularApp.handle(request.raw);
      if (!response) {
        return reply.code(404).send({ message: 'Not Found' });
      }
      // Signed-in staff pages are never cached by shared caches.
      response.headers.set('cache-control', 'no-cache');
      reply.hijack();
      await writeResponseToNodeResponse(response, reply.raw);
    });
  });

  return app;
}

const app = buildApp();

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  app
    .listen({ host: '0.0.0.0', port: config.port })
    .catch((error: unknown) => {
      app.log.fatal(error);
      process.exit(1);
    });
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      void app.close().then(() => process.exit(0));
    });
  }
}

/** Request handler used by the Angular CLI (dev-server and build). */
export const reqHandler = createNodeRequestHandler(
  async (req, res) => {
    await app.ready();
    app.server.emit('request', req, res);
  },
);
