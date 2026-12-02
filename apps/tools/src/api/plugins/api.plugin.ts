import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import {
  type ApiError,
  apiErrorSchema,
  healthResponseSchema,
} from '@tools/shared/api';
import { authConfigSchema, meSchema } from '@tools/shared/auth';
import {
  createLinkSchema,
  linkListQuerySchema,
  linkListSchema,
  linkSchema,
  linkStatsQuerySchema,
  linkStatsSchema,
  slugAvailabilitySchema,
  updateLinkSchema,
} from '@tools/shared/links';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import * as z from 'zod';

import type { Services } from '../services';

import { HttpError } from '../http-error';
import { sendQr } from '../routes/qr.route';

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

const errors = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
};

const idParams = z.object({
  id: z.coerce.number().int().positive(),
});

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
    const expected = error instanceof HttpError;
    if (statusCode >= 500 && !expected) request.log.error(error);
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

  // await app.register(apiRoutes, { services });

  const { oidc } = services.config;

  app.get(
    '/health',
    { schema: { response: { 200: healthResponseSchema } } },
    async () => {
      const database = await services.database.ping();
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
      void reply.header('cache-control', 'public, max-age=300');
      return {
        clientId: oidc.clientId,
        issuer: oidc.issuer,
        scope: OIDC_SCOPE,
        shortBaseUrl: services.config.shortBaseUrl,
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

  // Previews are public: the slug is already public on the short host.
  app.get<{ Params: { file: string } }>(
    '/qr/:file',
    (request, reply) =>
      sendQr(services, request, reply, request.params.file),
  );

  app.get(
    '/links',
    {
      schema: {
        querystring: linkListQuerySchema,
        response: { 200: linkListSchema, ...errors },
      },
    },
    async (request) => {
      const actor = await services.auth.requireRole(request);
      return services.links.list(actor, request.query);
    },
  );

  app.get(
    '/links/slug-available',
    {
      schema: {
        querystring: z.object({
          exclude: z.coerce.number().int().optional(),
          slug: z.string().max(64),
        }),
        response: { 200: slugAvailabilitySchema, ...errors },
      },
    },
    async (request) => {
      await services.auth.requireRole(request);
      return services.links.checkSlug(
        request.query.slug,
        request.query.exclude,
      );
    },
  );

  app.post(
    '/links',
    {
      schema: {
        body: createLinkSchema,
        response: {
          201: linkSchema,
          409: apiErrorSchema,
          ...errors,
        },
      },
    },
    async (request, reply) => {
      const actor = await services.auth.requireRole(request);
      const link = await services.links.create(
        actor,
        request.body,
      );
      return reply.code(201).send(link);
    },
  );

  app.get(
    '/links/:id',
    {
      schema: {
        params: idParams,
        response: { 200: linkSchema, ...errors },
      },
    },
    async (request) => {
      const actor = await services.auth.requireRole(request);
      return services.links.get(actor, request.params.id);
    },
  );

  app.patch(
    '/links/:id',
    {
      schema: {
        body: updateLinkSchema,
        params: idParams,
        response: { 200: linkSchema, ...errors },
      },
    },
    async (request) => {
      const actor = await services.auth.requireRole(request);
      return services.links.update(
        actor,
        request.params.id,
        request.body,
      );
    },
  );

  app.delete(
    '/links/:id',
    {
      schema: {
        params: idParams,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const actor = await services.auth.requireRole(request);
      await services.links.remove(actor, request.params.id);
      return reply.code(204).send(null);
    },
  );

  app.get(
    '/links/:id/stats',
    {
      schema: {
        params: idParams,
        querystring: linkStatsQuerySchema,
        response: { 200: linkStatsSchema, ...errors },
      },
    },
    async (request) => {
      await services.auth.requireRole(request);
      return services.links.stats(
        request.params.id,
        request.query.days,
      );
    },
  );

  app.all('/*', (request, reply) =>
    reply.code(404).send(notFound(request.method, request.url)),
  );
};
