import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import fastifyStatic from '@fastify/static';
import {
  createRedirectApp,
  loadRedirectConfig,
} from '@urls/redirect-server';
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
import { createServices } from './api/services';
import { startServers } from './server-runtime';

const browserDistFolder = join(
  import.meta.dirname,
  '../browser',
);
const config = loadConfig();

const angularApp = new AngularNodeAppEngine({
  allowedHosts: config.allowedHosts,
});

function buildApp(): FastifyInstance {
  const app = Fastify({
    logger: { level: config.production ? 'info' : 'debug' },
    trustProxy: config.trustProxy,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  void app.register(async (root) => {
    const services = await createServices(config, root.log);
    root.addHook('onClose', async () => {
      await services.urls.close();
    });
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

const adminApp = buildApp();

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  void (async () => {
    const publicConfig = loadRedirectConfig({
      ...process.env,
      PORT: process.env['PUBLIC_PORT'] ?? '4101',
    });
    const { close } = await startServers(
      adminApp,
      config.port,
      publicConfig,
    );
    let closing = false;
    for (const signal of ['SIGINT', 'SIGTERM'] as const) {
      process.once(signal, () => {
        if (closing) {
          return;
        }
        closing = true;
        void close().catch((error: unknown) => {
          adminApp.log.error(error);
          process.exitCode = 1;
        });
      });
    }
  })().catch((error: unknown) => {
    adminApp.log.fatal(error);
    process.exitCode = 1;
  });
}

/**
 * `ng serve` only mounts `reqHandler` on the dev-server port, so the public
 * redirector gets its own listener on PUBLIC_PORT.
 */
function startDevRedirector() {
  const publicConfig = loadRedirectConfig({
    ...process.env,
    PORT: process.env['PUBLIC_PORT'] ?? '4101',
  });
  void (async () => {
    const publicApp = await createRedirectApp(publicConfig);
    await publicApp.listen({
      host: '0.0.0.0',
      port: publicConfig.port,
    });
  })().catch((error: unknown) => {
    adminApp.log.error(error, 'Dev redirector failed to start');
  });
}

if (
  process.env['NG_DEV_REDIRECTOR'] !== '0' &&
  !isMainModule(import.meta.url) &&
  !process.env['pm_id']
) {
  startDevRedirector();
}

/** Request handler used by the Angular CLI (dev-server and build). */
export const reqHandler = createNodeRequestHandler(
  async (req, res) => {
    await adminApp.ready();
    adminApp.server.emit('request', req, res);
  },
);
