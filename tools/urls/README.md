# URLs

A vertically owned tool with separate administrative and public server views.
It is source-consumed through TypeScript aliases, not an npm package.

| Directory / entry                           | Responsibility                                                                     |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| `client` / `@urls/client`                   | Lazy Angular routes, pages, HTTP client, required host capabilities                |
| `server` / `@urls/server`                   | Management API, owner/admin policy, admin pool and migration/retention lifecycle   |
| `redirect-server` / `@urls/redirect-server` | Public Fastify plugin, standalone bootstrap, redirects, hit recording              |
| `server-shared` / `@urls/server-shared`     | Database schema/client, migration history, resolution, QR rendering, safe failures |
| `shared` / `@urls/shared`                   | Browser-safe Zod contracts, QR/slug helpers, public configuration DTO              |

Client and backend code meet only through shared contracts and HTTP(S).
Neither backend imports the other; both use server-shared and connect to
the same database through independent pools. The tools host composes both
apps into one process/container with separate listeners. Shared code cannot import any
runtime. Pure design-system contrast helpers are an intentional dependency.

The admin app owns OIDC, HttpClient interceptors, title/focus behavior, and
navigation. Its lazy client adapter supplies public configuration and title
handling; its API adapter supplies authorization and error schemas. The
legacy `/api/auth/config.shortBaseUrl` field is retained for compatibility.

The public plugin export has no startup side effects. Its separate
`main.ts` owns configuration, listen/signals, schema readiness, and cleanup.
The public app factory is also exported for host composition. The public
view has no Angular, OIDC, admin routes, migration runner, or retention timer.
Admin `/api/qr` previews and public QR images reuse the same backend renderer
and never count as visits. Tracking remains best-effort and failure-logged.

## Operations

See the [host README](../../apps/tools/README.md) for development, deployment,
environment settings, and validation commands. The host initializes admin
migrations before starting either listener. Migration and pruning ownership
remains admin-side; shutting down the combined process stops both listeners.
The standalone public entry remains available for independent use, where
schema provisioning is the caller's responsibility.

The standalone Node build resolves local aliases and externalizes package
dependencies, including native `sharp` and `pg`, for the runtime container.
No Angular bootstrap is built into that entry. Production public hostnames
remain unchanged; tools/redirector ports default to 4000/4100 locally and
in containers (`TOOLS_PORT`, `REDIRECTOR_HTTP_PORT`). Both server views ship in the same tools image.

Migrations and Drizzle metadata live in `server-shared/db/migrations` and
must retain their original identities and contents. Independent deployments
still need compatible database schema versions and sufficient connections.

## Boundaries and tests

`architecture.test.ts` resolves imports, exports, type references, and
literal dynamic imports and checks transitive local dependencies. Computed
module loads cannot bypass the check. Browser-only TypeScript checks and
ESLint restrictions complement it; aliases alone are not access control.

Node/shared tests remain discoverable through the tools server test command,
and Angular specs through the tools Angular test target. Database integration
tests explicitly require a disposable database. See the host README before
running them against any database.

This separation does not use module federation. Federation would be a later
frontend release/distribution decision, not a way to isolate this public
backend or grant browser access to server code.
