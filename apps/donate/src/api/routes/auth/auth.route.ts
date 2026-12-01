import type { FastifyPluginCallbackZod } from 'fastify-type-provider-zod';

import { apiErrorSchema } from '@donate/shared/api';
import { authConfigSchema, meSchema } from '@donate/shared/auth';

import type { ApiOptions } from '../../index';

/** Scopes requested by the SPA (see infra/dex/broker.dev.yaml). */
export const OIDC_SCOPE =
  'openid profile email offline_access federated:id';

export const authRoutes: FastifyPluginCallbackZod<ApiOptions> = (
  app,
  { services },
  done,
) => {
  const { oidc } = services.config;

  app.get(
    '/auth/config',
    { schema: { response: { 200: authConfigSchema } } },
    (_request, reply) => {
      void reply.header('cache-control', 'public, max-age=300');
      return {
        clientId: oidc.clientId,
        issuer: oidc.issuer,
        platformConnectorIds: oidc.platformConnectorIds,
        scope: OIDC_SCOPE,
      };
    },
  );

  /**
   * The signed-in user. Also records the sign-in: refreshes the profile,
   * applies PLATFORM_ADMIN_EMAILS and claims pending invitations.
   */
  app.get(
    '/me',
    {
      schema: {
        response: {
          200: meSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const { identity } =
        await services.auth.requireUser(request);
      void reply.header('cache-control', 'no-store');
      return services.access.signIn(identity);
    },
  );
  done();
};
