import type { FastifyPluginCallbackZod } from 'fastify-type-provider-zod';

import { healthResponseSchema } from '@donate/shared/api';

export const healthRoute: FastifyPluginCallbackZod = (
  app,
  _options,
  done,
) => {
  app.get(
    '/health',
    { schema: { response: { 200: healthResponseSchema } } },
    () => ({
      status: 'ok' as const,
      timestamp: new Date().toISOString(),
    }),
  );
  done();
};
