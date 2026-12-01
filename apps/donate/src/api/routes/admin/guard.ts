import type { FastifyInstance, FastifyRequest } from 'fastify';

import type { Services } from '../../services';

/** The audit actor for an already-guarded admin request. */
export async function actorOf(
  services: Services,
  request: FastifyRequest,
): Promise<string> {
  return (await services.auth.requireAdmin(request)).actor;
}

/**
 * Registers the admin guard on a plugin: every route requires an
 * administrator before the body is read (`onRequest`), and routes with a
 * `:slug` parameter require access to that organization (`preHandler`,
 * after validation normalizes the slug).
 */
export function useAdminGuard(
  app: FastifyInstance,
  services: Services,
): void {
  app.addHook('onRequest', async (request) => {
    await services.auth.requireAdmin(request);
  });
  app.addHook('preHandler', adminGuard(services));
}

function adminGuard(services: Services) {
  return async (request: FastifyRequest): Promise<void> => {
    const params = request.params as
      undefined | { slug?: unknown };
    if (typeof params?.slug === 'string') {
      await services.auth.requireOrgAdmin(request, params.slug);
    } else {
      await services.auth.requireAdmin(request);
    }
  };
}
