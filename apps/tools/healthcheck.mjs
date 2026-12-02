import { get } from 'node:http';

const publicHost =
  (process.env.SHORT_HOSTS ?? '')
    .split(',')
    .map((host) => host.trim())
    .find(Boolean) ??
  new URL(
    process.env.SHORT_BASE_URL ?? 'http://s.localhost:4101',
  ).hostname;

function check(port, path, host) {
  return new Promise((resolve, reject) => {
    // node:http preserves the Host header required by the public routes.
    get(
      { headers: { host }, hostname: '127.0.0.1', path, port },
      (response) => {
        response.resume();
        if (response.statusCode === 200) {
          resolve();
        } else {
          reject(
            new Error(`${path}: HTTP ${response.statusCode}`),
          );
        }
      },
    ).on('error', reject);
  });
}

try {
  await Promise.all([
    check(process.env.PORT, '/api/health', 'localhost'),
    check(process.env.PUBLIC_PORT, '/health', publicHost),
  ]);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
