import * as grpc from '@grpc/grpc-js';
import { loadSync } from '@grpc/proto-loader';
import { fileURLToPath } from 'node:url';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';

import { HttpError } from '../http-error';
import {
  createDexClient,
  type DexConnectorApi,
} from './dex.client';

type Handler = (
  call: { request: Record<string, unknown> },
  callback: grpc.sendUnaryData<unknown>,
) => void;

interface ProtoConnector {
  config: Buffer;
  id: string;
  name: string;
  type: string;
}

/**
 * A fake Dex built from the vendored `api.proto` with the original
 * snake_case field names, so the hand-written client descriptor is
 * checked against the real wire format.
 */
function startFakeDex(store: Map<string, ProtoConnector>) {
  const definition = loadSync(
    fileURLToPath(new URL('./proto/api.proto', import.meta.url)),
    { defaults: true, keepCase: true, longs: Number },
  );
  const proto = grpc.loadPackageDefinition(
    definition,
  ) as unknown as {
    api: { Dex: { service: grpc.ServiceDefinition } };
  };
  const handlers: Record<string, Handler> = {
    CreateConnector: ({ request }, done) => {
      const connector = request['connector'] as ProtoConnector;
      if (store.has(connector.id)) {
        done(null, { already_exists: true });
        return;
      }
      store.set(connector.id, connector);
      done(null, {});
    },
    DeleteConnector: ({ request }, done) => {
      const found = store.delete(String(request['id']));
      done(null, { not_found: !found });
    },
    GetVersion: (_, done) => {
      done(null, { api: 2, server: 'v2.44.0' });
    },
    ListConnectors: (_, done) => {
      done(null, { connectors: [...store.values()] });
    },
    UpdateConnector: ({ request }, done) => {
      const id = String(request['id']);
      const current = store.get(id);
      if (!current) {
        done(null, { not_found: true });
        return;
      }
      const config = request['new_config'] as Buffer;
      const name = String(request['new_name']);
      const type = String(request['new_type']);
      if (!config.length && !name && !type) {
        done({
          code: grpc.status.INTERNAL,
          details: 'nothing to update',
        });
        return;
      }
      store.set(id, {
        config: config.length ? config : current.config,
        id,
        name: name || current.name,
        type: type || current.type,
      });
      done(null, {});
    },
  };
  const server = new grpc.Server();
  const service = proto.api.Dex.service;
  const implementation = Object.fromEntries(
    Object.keys(service).map((name) => [
      name,
      handlers[name] ??
        ((_: unknown, done: grpc.sendUnaryData<unknown>) => {
          done({ code: grpc.status.UNIMPLEMENTED });
        }),
    ]),
  );
  server.addService(service, implementation);
  return new Promise<{ address: string; server: grpc.Server }>(
    (resolve, reject) => {
      server.bindAsync(
        '127.0.0.1:0',
        grpc.ServerCredentials.createInsecure(),
        (error, port) => {
          if (error) reject(error);
          else
            resolve({
              address: `127.0.0.1:${String(port)}`,
              server,
            });
        },
      );
    },
  );
}

describe('Dex gRPC client', () => {
  const store = new Map<string, ProtoConnector>();
  let server: grpc.Server;
  let dex: DexConnectorApi;

  beforeAll(async () => {
    const started = await startFakeDex(store);
    server = started.server;
    dex = createDexClient({
      address: started.address,
      tls: null,
    });
  });

  afterAll(() => {
    dex.close();
    server.forceShutdown();
  });

  beforeEach(() => {
    store.clear();
  });

  const connector = {
    config: {
      clientID: 'broker',
      issuer: 'https://idp.example',
    },
    id: 'org-uwyo',
    name: 'UW Login',
    type: 'oidc',
  };

  it('reports the server version', async () => {
    await expect(dex.version()).resolves.toEqual({
      api: 2,
      server: 'v2.44.0',
    });
  });

  it('creates, lists and gets connectors with JSON config', async () => {
    await dex.create(connector);
    expect(
      JSON.parse(store.get('org-uwyo')?.config.toString() ?? ''),
    ).toEqual(connector.config);
    await expect(dex.list()).resolves.toEqual([connector]);
    await expect(dex.get('org-uwyo')).resolves.toEqual(
      connector,
    );
    await expect(dex.get('missing')).resolves.toBeNull();
  });

  it('maps already_exists to a 409', async () => {
    await dex.create(connector);
    await expect(dex.create(connector)).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  it('sends every update field (snake_case on the wire)', async () => {
    await dex.create(connector);
    await dex.update({
      ...connector,
      config: { issuer: 'https://new.example' },
      name: 'Renamed',
    });
    await expect(dex.get('org-uwyo')).resolves.toEqual({
      ...connector,
      config: { issuer: 'https://new.example' },
      name: 'Renamed',
    });
  });

  it('maps not_found on update to a 404', async () => {
    await expect(dex.update(connector)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('deletes connectors', async () => {
    await dex.create(connector);
    await dex.delete('org-uwyo');
    expect(store.size).toBe(0);
  });

  it('tolerates unparseable stored config', async () => {
    store.set('bad', {
      config: Buffer.from('{not json'),
      id: 'bad',
      name: 'Bad',
      type: 'oidc',
    });
    await expect(dex.get('bad')).resolves.toMatchObject({
      config: {},
    });
  });

  it('maps an unreachable server to 503', async () => {
    const offline = createDexClient(
      { address: '127.0.0.1:1', tls: null },
      { timeoutMs: 500 },
    );
    try {
      const error: unknown = await offline
        .list()
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(HttpError);
      expect(error).toMatchObject({ statusCode: 503 });
    } finally {
      offline.close();
    }
  });
});
