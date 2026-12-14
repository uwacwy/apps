import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import {
  type ApiError,
  apiErrorSchema,
  healthResponseSchema,
} from '@tools/shared/api';
import { authConfigSchema, meSchema } from '@tools/shared/auth';
import { urlsApiPlugin, UrlsError } from '@urls/server';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';

import type { Services } from '../services';

import { HttpError } from '../http-error';

export interface ApiOptions {
  services: Services;
}

const NAMES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  429: 'Too Many Requests',
};

export const OIDC_SCOPE = 'openid profile email offline_access';

export const apiPlugin: FastifyPluginAsyncZod<
  ApiOptions
> = async (app, { services }) => {
  const notFound = (method: string, url: string): ApiError => ({
    error: 'Not Found',
    message: `Route ${method} ${url} not found`,
    statusCode: 404,
  });
  app.setNotFoundHandler((request, reply) =>
    reply.code(404).send(notFound(request.method, request.url)),
  );
  app.setErrorHandler((error, request, reply) => {
    const raw =
      typeof error === 'object' &&
      error !== null &&
      'statusCode' in error
        ? Number(error.statusCode)
        : 500;
    const statusCode = raw >= 400 && raw < 600 ? raw : 500;
    const expected =
      error instanceof HttpError || error instanceof UrlsError;
    if (statusCode >= 500 && !expected) {
      request.log.error(error);
    }
    const message =
      statusCode >= 500 && !expected
        ? 'Unexpected error'
        : hasZodFastifySchemaValidationErrors(error)
          ? error.validation
              .map((v) =>
                `${error.validationContext ?? ''}${v.instancePath} ${v.message ?? ''}`.trim(),
              )
              .join('; ')
          : error instanceof Error
            ? error.message
            : 'Request failed';
    const body: ApiError = apiErrorSchema.parse({
      error:
        NAMES[statusCode] ??
        (statusCode >= 500 ? 'Internal Server Error' : 'Error'),
      message,
      statusCode,
    });
    return reply.code(statusCode).send(body);
  });

  app.get(
    '/health',
    { schema: { response: { 200: healthResponseSchema } } },
    async () => {
      const database = await services.urls.ping();
      return {
        checks: { database },
        status: database
          ? ('ok' as const)
          : ('degraded' as const),
        timestamp: new Date().toISOString(),
      };
    },
  );
  app.get(
    '/auth/config',
    { schema: { response: { 200: authConfigSchema } } },
    (_request, reply) => {
      // Dev config (ports, short host) changes often; don't let browsers pin it.
      void reply.header(
        'cache-control',
        services.config.production
          ? 'public, max-age=300'
          : 'no-cache',
      );
      return {
        clientId: services.config.oidc.clientId,
        issuer: services.config.oidc.issuer,
        scope: OIDC_SCOPE,
        ...services.urls.publicConfig,
      };
    },
  );
  app.get(
    '/me',
    {
      schema: {
        response: { 200: meSchema, 401: apiErrorSchema },
      },
    },
    async (request, reply) => {
      const { identity, role } =
        await services.auth.requireUser(request);
      void reply.header('cache-control', 'no-store');
      return {
        email: identity.email,
        name: identity.name,
        role,
        subject: identity.subject,
      };
    },
  );

  await app.register(urlsApiPlugin, {
    authorize: (request) => services.auth.requireRole(request),
    errorSchema: apiErrorSchema,
    services: services.urls,
  });
  app.all('/*', (request, reply) =>
    reply.code(404).send(notFound(request.method, request.url)),
  );
};
