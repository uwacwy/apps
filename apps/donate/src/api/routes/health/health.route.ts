import type { FastifyPluginCallbackZod } from 'fastify-type-provider-zod';

import { healthResponseSchema } from '@donate/shared/api';

import type { ApiOptions } from '../../index';

export const healthRoute: FastifyPluginCallbackZod<
  ApiOptions
> = (app, { services }, done) => {
  app.get(
    '/health',
    { schema: { response: { 200: healthResponseSchema } } },
    async () => {
      const database = await services.database.ping();
      return {
        checks: {
          database,
          publicDir:
            services.publicDir.status === 'ignored'
              ? ('ignored' as const)
              : ('served' as const),
        },
        status: database
          ? ('ok' as const)
          : ('degraded' as const),
        timestamp: new Date().toISOString(),
      };
    },
  );
  done();
};
