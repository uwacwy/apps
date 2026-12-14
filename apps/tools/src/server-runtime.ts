import type { FastifyInstance } from 'fastify';

import {
  createRedirectApp,
  type RedirectConfig,
} from '@urls/redirect-server';

export async function startServers(
  adminApp: FastifyInstance,
  adminPort: number,
  publicConfig: RedirectConfig,
) {
  let publicApp: FastifyInstance | undefined;
  const close = async () => {
    const results = await Promise.allSettled([
      adminApp.close(),
      publicApp?.close(),
    ]);
    const failures = results.filter(
      (result) => result.status === 'rejected',
    );
    if (failures.length) {
      throw new AggregateError(
        failures.map((result): unknown => result.reason),
        'Unable to close tools servers',
      );
    }
  };
  try {
    if (adminPort === publicConfig.port) {
      throw new Error(
        'TOOLS_PORT and REDIRECTOR_HTTP_PORT must be different',
      );
    }
    // Admin initialization owns migrations; public schema checks must follow it.
    await adminApp.ready();
    publicApp = await createRedirectApp(publicConfig);
    await adminApp.listen({ host: '0.0.0.0', port: adminPort });
    await publicApp.listen({
      host: '0.0.0.0',
      port: publicConfig.port,
    });
    return { close, publicApp };
  } catch (error) {
    try {
      await close();
    } catch (closeError) {
      throw new AggregateError(
        [error, closeError],
        'Tools startup and cleanup failed',
        { cause: closeError },
      );
    }
    throw error;
  }
}
