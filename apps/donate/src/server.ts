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

import type { SsrRequestContext } from './shared/ssr-context';

import { apiPlugin } from './api';
import { loadConfig } from './api/config';
import { DEFAULT_LOCALE } from './api/orgs/org.service';
import { oidcWorkerRoutes } from './api/routes/oidc-worker.route';
import { seoRoutes } from './api/routes/seo.route';
import { createServices } from './api/services';

const browserDistFolder = join(
  import.meta.dirname,
  '../browser',
);
const config = loadConfig();

const angularApp = new AngularNodeAppEngine({
  allowedHosts: config.allowedHosts,
});

const SSR_CACHE_CONTROL =
  'public, max-age=60, stale-while-revalidate=600';

function buildApp(): FastifyInstance {
  const app = Fastify({
    logger: { level: config.production ? 'info' : 'debug' },
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // Services are created when the server becomes ready (not at import
  // time) so build-time tooling can load this module without a database.
  void app.register(async (root) => {
    const services = await createServices(config, root.log);
    root.addHook('onClose', async () => {
      services.dex.close();
      await services.database.close();
    });

    await root.register(apiPlugin, { prefix: '/api', services });
    await root.register(seoRoutes, { services });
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

    if (services.publicDir.status !== 'ignored') {
      // Operator/admin-managed files (DATA_DIR/public) from the site root.
      // Misses fall through to the not-found handler (Angular SSR).
      await root.register(fastifyStatic, {
        // Directory paths (including "/") are pages, not listings.
        allowedPath: (pathName) => !pathName.endsWith('/'),
        cacheControl: false,
        decorateReply: false,
        dotfiles: 'deny',
        index: false,
        redirect: false,
        root: services.publicDir.path,
        setHeaders: (reply, path) => {
          void reply.header('cache-control', 'public, no-cache');
          void reply.header('x-content-type-options', 'nosniff');
          if (/\.svgz?$/i.test(path)) {
            // Opened directly, an SVG is a document on this origin.
            // Even if sanitizing missed something, it may not run
            // script or load anything external.
            void reply.header(
              'content-security-policy',
              "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
            );
          }
        },
        wildcard: true,
      });
    }

    root.setNotFoundHandler(async (request, reply) => {
      if (
        request.method !== 'GET' &&
        request.method !== 'HEAD'
      ) {
        return reply.code(404).send({ message: 'Not Found' });
      }
      const brand = await services.brand.get();
      const context: SsrRequestContext = {
        brand,
        getOrgLanding: (slug) =>
          services.orgs.getLanding(slug, DEFAULT_LOCALE),
      };
      const response = await angularApp.handle(
        request.raw,
        context,
      );
      if (!response) {
        return reply.code(404).send({ message: 'Not Found' });
      }
      if (!response.headers.has('cache-control')) {
        response.headers.set(
          'cache-control',
          response.status === 200
            ? SSR_CACHE_CONTROL
            : 'no-cache',
        );
      }
      reply.hijack();
      await writeResponseToNodeResponse(response, reply.raw);
    });
  });

  return app;
}

const app = buildApp();

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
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

/**
 * Request handler used by the Angular CLI (for dev-server and during build).
 */
export const reqHandler = createNodeRequestHandler(
  async (req, res) => {
    await app.ready();
    app.server.emit('request', req, res);
  },
);
