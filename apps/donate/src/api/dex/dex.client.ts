import * as grpc from '@grpc/grpc-js';
import { fromJSON } from '@grpc/proto-loader';
import { readFileSync } from 'node:fs';

import type { DexGrpcConfig } from '../config';

import { conflict, notFound, unavailable } from '../http-error';
import { DEX_API_DESCRIPTOR } from './dex-api.descriptor';

export interface DexConnector {
  config: Record<string, unknown>;
  id: string;
  name: string;
  type: string;
}

/** Connector management through the Dex gRPC API. */
export interface DexConnectorApi {
  close(): void;
  create(connector: DexConnector): Promise<void>;
  delete(id: string): Promise<void>;
  get(id: string): Promise<DexConnector | null>;
  list(): Promise<DexConnector[]>;
  update(connector: DexConnector): Promise<void>;
  version(): Promise<{ api: number; server: string }>;
}

interface DexStub extends grpc.Client {
  CreateConnector: Unary<
    { connector: WireConnector },
    { alreadyExists: boolean }
  >;
  DeleteConnector: Unary<{ id: string }, { notFound: boolean }>;
  GetVersion: Unary<
    Record<string, never>,
    { api: number; server: string }
  >;
  ListConnectors: Unary<
    Record<string, never>,
    { connectors: WireConnector[] }
  >;
  UpdateConnector: Unary<
    {
      id: string;
      newConfig: Buffer;
      newName: string;
      newType: string;
    },
    { notFound: boolean }
  >;
}

type DexStubConstructor = new (
  address: string,
  credentials: grpc.ChannelCredentials,
) => DexStub;

type Unary<Req, Res> = (
  request: Req,
  options: grpc.CallOptions,
  callback: (error: grpc.ServiceError | null, res: Res) => void,
) => void;

interface WireConnector {
  config: Buffer;
  id: string;
  name: string;
  type: string;
}

function credentialsFor(
  tls: DexGrpcConfig['tls'],
): grpc.ChannelCredentials {
  if (!tls) return grpc.credentials.createInsecure();
  return grpc.credentials.createSsl(
    readFileSync(tls.ca),
    tls.key ? readFileSync(tls.key) : null,
    tls.cert ? readFileSync(tls.cert) : null,
  );
}

function loadStub(): DexStubConstructor {
  const definition = fromJSON(DEX_API_DESCRIPTOR, {
    defaults: true,
    keepCase: false,
    longs: Number,
  });
  const loaded = grpc.loadPackageDefinition(
    definition,
  ) as unknown as {
    api: { Dex: DexStubConstructor };
  };
  return loaded.api.Dex;
}

const toWire = (c: DexConnector): WireConnector => ({
  config: Buffer.from(JSON.stringify(c.config)),
  id: c.id,
  name: c.name,
  type: c.type,
});

export function createDexClient(
  config: DexGrpcConfig,
  options: { timeoutMs?: number } = {},
): DexConnectorApi {
  const Dex = loadStub();
  const stub = new Dex(
    config.address,
    credentialsFor(config.tls),
  );
  const timeoutMs = options.timeoutMs ?? 5_000;

  function call<Req, Res>(
    method: Unary<Req, Res>,
    request: Req,
  ): Promise<Res> {
    return new Promise((resolve, reject) => {
      method.call(
        stub,
        request,
        { deadline: Date.now() + timeoutMs },
        (error, response) => {
          if (error) {
            reject(
              error.code === grpc.status.UNAVAILABLE ||
                error.code === grpc.status.DEADLINE_EXCEEDED
                ? unavailable(
                    'The sign-in service (Dex) is unavailable.',
                  )
                : error,
            );
          } else {
            resolve(response);
          }
        },
      );
    });
  }

  const api: DexConnectorApi = {
    close: () => {
      stub.close();
    },
    async create(connector) {
      const res = await call(stub.CreateConnector, {
        connector: toWire(connector),
      });
      if (res.alreadyExists) {
        throw conflict(
          `Connector ${connector.id} already exists.`,
        );
      }
    },
    async delete(id) {
      await call(stub.DeleteConnector, { id });
    },
    async get(id) {
      return (await api.list()).find((c) => c.id === id) ?? null;
    },
    async list() {
      const res = await call(stub.ListConnectors, {});
      return res.connectors.map(fromWire);
    },
    async update(connector) {
      const wire = toWire(connector);
      const res = await call(stub.UpdateConnector, {
        id: wire.id,
        newConfig: wire.config,
        newName: wire.name,
        newType: wire.type,
      });
      if (res.notFound) {
        throw notFound(`Connector ${connector.id}`);
      }
    },
    version: () => call(stub.GetVersion, {}),
  };
  return api;
}

function fromWire(c: WireConnector): DexConnector {
  let config: Record<string, unknown> = {};
  if (c.config.length > 0) {
    try {
      config = JSON.parse(c.config.toString('utf8')) as Record<
        string,
        unknown
      >;
    } catch {
      config = {};
    }
  }
  return { config, id: c.id, name: c.name, type: c.type };
}
