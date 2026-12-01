import type { fromJSON } from '@grpc/proto-loader';

type Namespace = Parameters<typeof fromJSON>[0];

const field = (type: string, id: number) => ({ id, type });
const rpc = (requestType: string, responseType: string) => ({
  comment: '',
  requestType,
  responseType,
});

/**
 * The subset of the Dex gRPC API (`api.Dex`, v2) used to manage
 * connectors, as a protobuf.js JSON descriptor so the server bundle does
 * not need to read `.proto` files at runtime. Field numbers match
 * `proto/api.proto` (Dex v2.44.0, Apache-2.0); see dex.client.test.ts.
 */
export const DEX_API_DESCRIPTOR: Namespace = {
  nested: {
    api: {
      nested: {
        Connector: {
          fields: {
            config: field('bytes', 4),
            id: field('string', 1),
            name: field('string', 3),
            type: field('string', 2),
          },
        },
        CreateConnectorReq: {
          fields: { connector: field('Connector', 1) },
        },
        CreateConnectorResp: {
          fields: { alreadyExists: field('bool', 1) },
        },
        DeleteConnectorReq: {
          fields: { id: field('string', 1) },
        },
        DeleteConnectorResp: {
          fields: { notFound: field('bool', 1) },
        },
        Dex: {
          methods: {
            CreateConnector: rpc(
              'CreateConnectorReq',
              'CreateConnectorResp',
            ),
            DeleteConnector: rpc(
              'DeleteConnectorReq',
              'DeleteConnectorResp',
            ),
            GetVersion: rpc('VersionReq', 'VersionResp'),
            ListConnectors: rpc(
              'ListConnectorReq',
              'ListConnectorResp',
            ),
            UpdateConnector: rpc(
              'UpdateConnectorReq',
              'UpdateConnectorResp',
            ),
          },
        },
        ListConnectorReq: { fields: {} },
        ListConnectorResp: {
          fields: {
            connectors: {
              ...field('Connector', 1),
              rule: 'repeated',
            },
          },
        },
        UpdateConnectorReq: {
          fields: {
            id: field('string', 1),
            newConfig: field('bytes', 4),
            newName: field('string', 3),
            newType: field('string', 2),
          },
        },
        UpdateConnectorResp: {
          fields: { notFound: field('bool', 1) },
        },
        VersionReq: { fields: {} },
        VersionResp: {
          fields: {
            api: field('int32', 2),
            server: field('string', 1),
          },
        },
      },
    },
  },
};
