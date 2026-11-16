import type { FastifyPluginCallbackZod } from 'fastify-type-provider-zod';

import { publicBrandSchema } from '@donate/shared/brand';

import type { ApiOptions } from '../../index';

export const brandRoute: FastifyPluginCallbackZod<ApiOptions> = (
  app,
  { services },
  done,
) => {
  app.get(
    '/brand',
    { schema: { response: { 200: publicBrandSchema } } },
    async (_request, reply) => {
      void reply.header('cache-control', 'public, max-age=60');
      return services.brand.get();
    },
  );
  done();
};
