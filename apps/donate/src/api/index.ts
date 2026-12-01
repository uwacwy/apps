import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import {
  type ApiError,
  apiErrorSchema,
} from '@donate/shared/api';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';

import type { Services } from './services';

import { HttpError } from './http-error';
import {
  adminOrgAdminsRoutes,
  platformAdminsRoutes,
} from './routes/admin/admins.route';
import { adminOrgIdpRoutes } from './routes/admin/org-idp.route';
import { adminOrgRoutes } from './routes/admin/orgs.route';
import { adminPlatformRoutes } from './routes/admin/platform.route';
import { authRoutes } from './routes/auth/auth.route';
import { healthRoute } from './routes/health/health.route';
import { brandRoute } from './routes/public/brand.route';
import { publicOrgRoutes } from './routes/public/orgs.route';

export interface ApiOptions {
  services: Services;
}

function errorName(statusCode: number): string {
  switch (statusCode) {
    case 400:
      return 'Bad Request';
    case 401:
      return 'Unauthorized';
    case 403:
      return 'Forbidden';
    case 404:
      return 'Not Found';
    case 409:
      return 'Conflict';
    case 413:
      return 'Payload Too Large';
    case 415:
      return 'Unsupported Media Type';
    case 503:
      return 'Service Unavailable';
    default:
      return statusCode >= 500
        ? 'Internal Server Error'
        : 'Error';
  }
}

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
    // HttpError messages are written for clients; other 5xx are hidden.
    const expected = error instanceof HttpError;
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
      error: errorName(statusCode),
      message,
      statusCode,
    });
    return reply.code(statusCode).send(body);
  });

  await app.register(healthRoute, { services });
  await app.register(brandRoute, { services });
  await app.register(publicOrgRoutes, {
    prefix: '/orgs',
    services,
  });
  await app.register(authRoutes, { services });
  await app.register(adminOrgRoutes, {
    prefix: '/admin/orgs',
    services,
  });
  await app.register(adminOrgIdpRoutes, {
    prefix: '/admin/orgs',
    services,
  });
  await app.register(adminOrgAdminsRoutes, {
    prefix: '/admin/orgs',
    services,
  });
  await app.register(platformAdminsRoutes, {
    prefix: '/admin/platform-admins',
    services,
  });
  await app.register(adminPlatformRoutes, {
    prefix: '/admin',
    services,
  });

  // Ensures unknown /api/* paths never fall through to static files/SSR.
  app.all('/*', (request, reply) =>
    reply.code(404).send(notFound(request.method, request.url)),
  );
};
