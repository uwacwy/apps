# Dex (development)

`compose.yml` runs two [Dex](https://dexidp.io/) v2.44.0 instances
that stand in for production identity infrastructure.

| Service       | Config                                 | Role                                                                             |
| ------------- | -------------------------------------- | -------------------------------------------------------------------------------- |
| `dex`         | [broker.dev.yaml](./broker.dev.yaml)   | The broker the donate app trusts (`OIDC_ISSUER`), at `dex.localhost:5556`        |
| `dex-partner` | [partner.dev.yaml](./partner.dev.yaml) | A fake partner directory ("Example University"), at `partner-idp.localhost:5560` |

The broker:

- Stores state in Postgres, so connectors created through its gRPC API
  (`localhost:5557`, `DEX_GRPC_ADDR`) survive restarts. The donate
  server creates one connector per organization (`org-<orgId>`);
  partner connectors are never declared in YAML because Dex cannot
  update static connectors through the API.
- Has a local password database for platform admins
  (`admin@example.org`).
- Registers the public `donate` client with redirect URIs for
  ports 4200 (`ng serve`), 4000 (`serve:ssr`) and 4300 (Playwright).
- Registers the public `tools` client (ports 4000 and 4400) and the
  `editor@example.org` user (same password as the admin) for the tools app.

The partner has the static users `jane.doe@example.edu` and
`john.smith@example.edu`, and a `donate-broker` client whose redirect
URI is the broker's `/callback`.

All development passwords are `password`. These configs are for
local development only. In production, run Dex with TLS (including
mutual TLS on gRPC: `DEX_GRPC_TLS_*`), real secrets, and the gRPC port
closed to the internet.

## Attribution

`apps/donate/src/api/dex/proto/api.proto` is vendored unmodified (apart
from a header) from
[dexidp/dex v2.44.0](https://github.com/dexidp/dex/blob/v2.44.0/api/v2/api.proto),
Copyright the Dex Authors, licensed under the
[Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0).
The runtime client uses a hand-written JSON descriptor
(`dex-api.descriptor.ts`); `dex.client.test.ts` checks it against
the proto.
