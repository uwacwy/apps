import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { join } from 'node:path';

import { apiPlugin } from './api';

const browserDistFolder = join(
  import.meta.dirname,
  '../browser',
);

const angularApp = new AngularNodeAppEngine();

function buildApp() {
  const app = Fastify().withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  void app.register(apiPlugin, { prefix: '/api' });

  void app.register(fastifyStatic, {
    index: false,
    maxAge: '1y',
    redirect: false,
    root: browserDistFolder,
    wildcard: false,
  });

  // Everything that is not an API route or static file is rendered by Angular.
  app.setNotFoundHandler(async (request, reply) => {
    const response = await angularApp.handle(request.raw);

    if (!response) {
      return reply.code(404).send('Not Found');
    }

    reply.hijack();
    await writeResponseToNodeResponse(response, reply.raw);
  });

  return app;
}

const app = buildApp();

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = Number(process.env['PORT'] ?? 4000);
  app.listen({ port }).then(
    () => {
      console.log(
        `Node Fastify server listening on http://localhost:${String(port)}`,
      );
    },
    (error: unknown) => {
      console.error(error);
      process.exit(1);
    },
  );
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
