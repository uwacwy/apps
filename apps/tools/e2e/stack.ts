import Fastify from 'fastify';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { type ChildProcess, spawn } from 'node:child_process';
import { resolve } from 'node:path';
import * as z from 'zod';

export async function startStack() {
  const database = process.env['URLS_TEST_DATABASE_URL'];
  if (!database || new URL(database).pathname !== '/urls_test') {
    throw new Error(
      'Provide URLS_TEST_DATABASE_URL pointing at a disposable urls_test database',
    );
  }
  const port = Number(process.env['E2E_PORT'] ?? 4410);
  const publicPort = Number(
    process.env['E2E_REDIRECT_PORT'] ?? 4411,
  );
  const adminOrigin = `http://localhost:${String(port)}`;
  const publicOrigin = `http://localhost:${String(publicPort)}`;
  const root = resolve(__dirname, '../../..');
  const processes: ChildProcess[] = [];
  const idp = Fastify();
  const { privateKey, publicKey } =
    await generateKeyPair('RS256');
  const jwk = {
    ...(await exportJWK(publicKey)),
    kid: 'urls-e2e',
    use: 'sig',
  };
  let issuer = '';
  let nonce = '';
  const claims = {
    email: 'admin@example.org',
    name: 'Test Admin',
    roles: ['admin'],
    sub: 'test-admin',
  };
  const token = (extra: Record<string, string> = {}) =>
    new SignJWT({ ...claims, ...extra })
      .setProtectedHeader({ alg: 'RS256', kid: 'urls-e2e' })
      .setIssuer(issuer)
      .setAudience('tools')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
  idp.addHook('onRequest', (_request, reply, done) => {
    void reply.header(
      'access-control-allow-origin',
      adminOrigin,
    );
    void reply.header(
      'access-control-allow-headers',
      'authorization,content-type',
    );
    void reply.header(
      'access-control-allow-methods',
      'GET,POST,OPTIONS',
    );
    done();
  });
  idp.options('/*', (_request, reply) => reply.code(204).send());
  idp.addContentTypeParser(
    'application/x-www-form-urlencoded',
    { parseAs: 'string' },
    (_request, body, done) => {
      done(
        null,
        Object.fromEntries(new URLSearchParams(body.toString())),
      );
    },
  );
  idp.get('/.well-known/openid-configuration', () => ({
    authorization_endpoint: `${issuer}/authorize`,
    code_challenge_methods_supported: ['S256'],
    grant_types_supported: [
      'authorization_code',
      'refresh_token',
    ],
    id_token_signing_alg_values_supported: ['RS256'],
    issuer,
    jwks_uri: `${issuer}/keys`,
    response_types_supported: ['code'],
    scopes_supported: [
      'openid',
      'profile',
      'email',
      'offline_access',
    ],
    subject_types_supported: ['public'],
    token_endpoint: `${issuer}/token`,
    token_endpoint_auth_methods_supported: ['none'],
    userinfo_endpoint: `${issuer}/userinfo`,
  }));
  idp.get('/keys', () => ({ keys: [jwk] }));
  idp.get('/userinfo', () => claims);
  idp.get('/authorize', (request, reply) => {
    const query = z
      .object({
        nonce: z.string().optional(),
        redirect_uri: z.url(),
        state: z.string(),
      })
      .parse(request.query);
    if (new URL(query.redirect_uri).origin !== adminOrigin) {
      return reply.code(400).send();
    }
    nonce = query.nonce ?? '';
    const target = new URL(query.redirect_uri);
    target.searchParams.set('code', 'test-code');
    target.searchParams.set('state', query.state);
    return reply.redirect(target.toString());
  });
  idp.post('/token', async () => ({
    access_token: await token(),
    expires_in: 300,
    id_token: await token({ nonce }),
    refresh_token: 'test-refresh',
    scope: 'openid profile email offline_access',
    token_type: 'Bearer',
  }));
  const close = async () => {
    await Promise.all(processes.map(stopProcess));
    await idp.close();
  };
  async function start(
    entry: string,
    env: NodeJS.ProcessEnv,
    health: string[],
  ) {
    let output = '';
    const child = spawn(process.execPath, [entry], {
      cwd: root,
      env: {
        DATABASE_URL: database,
        NODE_ENV: 'production',
        PATH: process.env['PATH'],
        REDIRECTOR_SITE_URL: publicOrigin,
        SHORT_HOSTS: 'localhost',
        ...env,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    processes.push(child);
    child.stdout.on('data', (data: Buffer) => {
      output += data.toString();
    });
    child.stderr.on('data', (data: Buffer) => {
      output += data.toString();
    });
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) {
        throw new Error(`${entry} exited: ${output}`);
      }
      try {
        if (output.includes('Server listening at')) {
          const responses = await Promise.all(
            health.map((url) => fetch(url)),
          );
          if (responses.every((response) => response.ok)) {
            return child;
          }
        }
      } catch (error) {
        if (!(error instanceof TypeError)) {
          throw error;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`${entry} did not become ready: ${output}`);
  }
  try {
    issuer = await idp.listen({ host: '127.0.0.1', port: 0 });
    const admin = await start(
      'dist/tools/server/server.mjs',
      {
        DB_MIGRATE_ON_BOOT: 'true',
        NG_ALLOWED_HOSTS: 'localhost,127.0.0.1',
        OIDC_ADMIN_ROLES: 'admin',
        OIDC_CLIENT_ID: 'tools',
        OIDC_ISSUER: issuer,
        REDIRECTOR_HTTP_PORT: String(publicPort),
        TOOLS_PORT: String(port),
      },
      [`${adminOrigin}/api/health`, `${publicOrigin}/health`],
    );
    return { admin, adminOrigin, close, publicOrigin, token };
  } catch (error) {
    await close();
    throw error;
  }
}

export async function stopProcess(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }
  const exited = new Promise<NodeJS.Signals | null>(
    (resolve) => {
      child.once('exit', (_code, signal) => {
        resolve(signal);
      });
    },
  );
  child.kill('SIGTERM');
  const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
  try {
    if ((await exited) === 'SIGKILL') {
      throw new Error(
        'Test server did not shut down gracefully',
      );
    }
  } finally {
    clearTimeout(timer);
  }
}
