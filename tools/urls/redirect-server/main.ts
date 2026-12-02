import { createRedirectApp } from './app';
import { loadRedirectConfig } from './config';

try {
  const config = loadRedirectConfig();
  const app = await createRedirectApp(config);
  try {
    await app.listen({ host: '0.0.0.0', port: config.port });
  } catch (error) {
    await app.close();
    throw error;
  }
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      void app.close().catch((error: unknown) => {
        app.log.error(error);
        process.exitCode = 1;
      });
    });
  }
} catch (error) {
  console.error(
    'Unable to start the URLs redirect server',
    error,
  );
  process.exitCode = 1;
}
