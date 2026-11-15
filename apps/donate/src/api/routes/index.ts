import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { healthRoute } from './health/health.route';

// Register each feature route plugin here.
export const routes: FastifyPluginAsyncZod = async (app) => {
  await app.register(healthRoute);
};
