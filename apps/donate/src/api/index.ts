import type { ApiError } from '@donate/shared/api';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { routes } from './routes';

export const apiPlugin: FastifyPluginAsyncZod = async (app) => {
  app.setNotFoundHandler((request, reply) => {
    const body: ApiError = {
      error: 'Not Found',
      message: `Route ${request.method} ${request.url} not found`,
      statusCode: 404,
    };
    return reply.code(404).send(body);
  });

  app.setErrorHandler((error, _request, reply) => {
    const statusCode =
      error instanceof Error && 'statusCode' in error
        ? Number(error.statusCode)
        : 500;
    const body: ApiError = {
      error:
        statusCode >= 500
          ? 'Internal Server Error'
          : 'Bad Request',
      message:
        statusCode >= 500
          ? 'Unexpected error'
          : (error as Error).message,
      statusCode,
    };
    return reply.code(statusCode).send(body);
  });

  await app.register(routes);
};
