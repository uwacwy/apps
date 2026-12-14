# Tools

Internal tools for United Way staff, behind OIDC sign-in. The first tool is
a **URL shortener** with trackable QR codes.

- Admin UI: `tools.unitedwayalbanycounty.org/urls` (Angular SSR shell).
- Public redirector: `s.uwacwy.org/:slug` and `s.uwacwy.org/qr/:slug`, served
  by a separate Fastify app/listener in the same tools process and container.
  It shares the URLs database, but not admin routes, Angular handling, or OIDC.
  Only hosts in `SHORT_HOSTS` (default: the host of `REDIRECTOR_SITE_URL`) reach its public routes; it has no admin API.
- QR images: `/:slug.qr.svg|png` on the short host and
  `/api/qr/:slug.qr.svg|png` on the admin host. Codes encode
  `REDIRECTOR_SITE_URL/qr/:slug` so scans are counted separately from clicks.
  Query params: `fg`, `bg` (hex), `ecc` (L/M/Q/H), `margin` (0–16 modules),
  `size` (128–2048), `dl=1`. Defaults are black on white, ECC M, 4-module quiet
  zone. A smaller quiet zone can make the code harder to scan. QR parameters
  are never stored.
- Tracking: each visit stores only the link id, source (`link` or `qr`) and a
  timestamp. Set `HIT_RETENTION_DAYS` on the admin service to prune old hits.

The tool's implementation and architecture documentation live in
[tools/urls](../../tools/urls/README.md). This application owns the shell,
OIDC/session plumbing, and narrow client/server integration points.

## Local development

```sh
docker compose up -d --wait dex tools-postgres
cp apps/tools/.env.example apps/tools/.env   # optional; defaults match
npx ng build tools
npm run serve:ssr:tools   # admin :4000 and redirector :4100
```

Tools reads only `apps/tools/.env`, never the repository-root `.env`, which
belongs to donate (its `DATABASE_URL` and `OIDC_CLIENT_ID` would point tools at
the wrong database and sign-in client).

The host loads one runtime environment for both apps.

| Variable               | Default                   | Purpose                                                                |
| ---------------------- | ------------------------- | ---------------------------------------------------------------------- |
| `TOOLS_PORT`           | `4000`                    | Admin/tools site listener                                              |
| `TOOLS_SITE_URL`       | _unset_                   | Public origin of the tools site; its host is added to allowed hosts    |
| `REDIRECTOR_HTTP_PORT` | `4100`                    | Public redirector listener (must differ from `TOOLS_PORT`)             |
| `REDIRECTOR_SITE_URL`  | `http://s.localhost:4100` | Externally visible redirector origin, used in short links and QR codes |

Alias them behind a reverse proxy, e.g. `:4000` → `https://tools.unitedwayalbanycounty.org`
and `:4100` → `https://uwacwy.org`.

For Angular live reload, `ng serve tools` serves admin on `:4000` through the CLI
request handler and starts the redirector on `:4100` in the same process. Set
`NG_DEV_REDIRECTOR=0` to skip it. The portable standalone redirector entry uses
`REDIRECTOR_HTTP_PORT` (default 4100) and explicit environment variables;
it does not load the admin environment file or run migrations.

Admin migrations run on boot outside production; otherwise use
`npm run db:migrate:tools` with `DATABASE_URL` set in the command environment.
Sign in with `admin@example.org` (admin) or
`editor@example.org` (editor), password `password`. Browse
`http://s.localhost:4100/<slug>` to exercise the redirector.

For containers, the single entry initializes admin-owned migrations, checks
public schema readiness, then starts both listeners. Startup failure closes
both apps; SIGTERM/SIGINT closes both listeners and pools.

```sh
docker compose --profile app up -d --build --wait tools
```

The tools image exposes the site on **4000** and the redirector on **4100**;
the repository `compose.yml` publishes the same ports locally. Its health check
probes both apps, supplying an allowed Host header for the redirector's
`/health`. The Docker image defaults to migrations on boot. For multiple
replicas, designate one migration/pruning owner and keep rolling schema changes
backward-compatible with still-running containers.

### Published image

Pushing a tag matching `v*` (e.g. `v1.2.3`) runs
[`.github/workflows/tools-image.yml`](../../.github/workflows/tools-image.yml),
which builds `apps/tools/Dockerfile` and pushes `ghcr.io/uwacwy/tools` with
`1.2.3`, `1.2` and `latest` tags. The image is configured entirely at runtime;
route the site hostname to port 4000 and the redirector hostname to 4100,
preserving the Host header. Keep both ports on the reverse proxy's private
network in production. No Angular environment replacement or Docker-specific
frontend build is needed; OIDC/public configuration already comes from the
server. Do not bake deployment secrets into browser bundles.

### Docker Compose quick start

Local trial with the dev identity provider (from the repository root; builds
the image from source):

```sh
docker compose up -d --wait dex tools-postgres
docker compose --profile app up -d --build --wait tools
# site: http://localhost:4000   redirector: http://s.localhost:4100/<slug>
# sign in with admin@example.org / password
```

Production-style stack using the published image (save as `compose.yml`; set
the values in a `.env` file beside it):

```yaml
services:
  tools-postgres:
    image: postgres:17-alpine
    environment:
      POSTGRES_USER: tools
      POSTGRES_PASSWORD: ${TOOLS_DB_PASSWORD:?set TOOLS_DB_PASSWORD}
      POSTGRES_DB: tools
    volumes:
      - tools-postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U tools -d tools']
      interval: 5s
      timeout: 3s
      retries: 20

  tools:
    image: ghcr.io/uwacwy/tools:latest
    depends_on:
      tools-postgres:
        condition: service_healthy
    environment:
      DATABASE_URL: postgres://tools:${TOOLS_DB_PASSWORD}@tools-postgres:5432/tools
      TOOLS_PORT: 4000
      TOOLS_SITE_URL: https://tools.unitedwayalbanycounty.org
      REDIRECTOR_HTTP_PORT: 4100
      REDIRECTOR_SITE_URL: https://uwacwy.org
      TRUST_PROXY: 'true' # only behind a trusted reverse proxy
      OIDC_ISSUER: ${OIDC_ISSUER:?set OIDC_ISSUER}
      OIDC_CLIENT_ID: ${OIDC_CLIENT_ID:?set OIDC_CLIENT_ID}
      OIDC_ADMIN_ROLES: Tools.Admin
      OIDC_EDITOR_ROLES: Tools.Editor
    ports:
      - '4000:4000' # -> https://tools.unitedwayalbanycounty.org
      - '4100:4100' # -> https://uwacwy.org
    restart: unless-stopped

volumes:
  tools-postgres-data:
```

```sh
docker compose up -d --wait
```

This couples release and process lifetime while retaining portable server
views. Stopping/crashing the tools process now stops both listeners.

Slugs are generated by a Postgres `BEFORE INSERT` trigger on `links` when
none is provided, and are unique case-insensitively.

## Roles

`admin` manages every link; `editor` manages their own. Roles come from the
`roles`/`groups` claims matched against `OIDC_ADMIN_ROLES` /
`OIDC_EDITOR_ROLES`, or from the `TOOLS_ADMIN_EMAILS` / `TOOLS_EDITOR_EMAILS`
allow-lists. Anyone else who signs in gets `OIDC_DEFAULT_ROLE` (`admin` or
`editor`) if it is set, which suits tenants that cannot assign app roles to
groups (that requires Entra ID P1); only the issuer's users can sign in.

## Production (Azure AD)

1. Register a single-page application; redirect URIs
   `https://tools.unitedwayalbanycounty.org/auth/callback` and
   `/auth/silent-callback`.
2. Define app roles `Tools.Admin` and `Tools.Editor`, assign them to groups.
3. Set `OIDC_ISSUER=https://login.microsoftonline.com/<tenant>/v2.0`,
   `OIDC_CLIENT_ID`, optionally `OIDC_AUDIENCE`,
   `OIDC_ADMIN_ROLES=Tools.Admin`, `OIDC_EDITOR_ROLES=Tools.Editor`.
   Signing keys come from the issuer's discovery document (`jwks_uri`);
   set `OIDC_JWKS_URL` only to override it.
   Azure AD also needs an exposed API scope (App registration → Expose an
   API, application ID URI `api://<client-id>`, scope `Tools.Access`) and
   `accessTokenAcceptedVersion: 2` in the manifest. Set
   `OIDC_API_SCOPE=api://<client-id>/Tools.Access`; without it Azure issues a
   Microsoft Graph token that the API rejects with 401. Leave `OIDC_AUDIENCE` unset: v2 tokens carry the client ID as `aud`.
4. Route `tools.unitedwayalbanycounty.org` to tools port 4000 and
   `uwacwy.org` to the redirector port 4100, terminating TLS at ingress.
   Set `TOOLS_SITE_URL=https://tools.unitedwayalbanycounty.org` and
   `REDIRECTOR_SITE_URL=https://uwacwy.org` (the redirector answers for that
   host unless `SHORT_HOSTS` overrides it). Set `TRUST_PROXY=true` only behind
   a trusted proxy.
5. On the redirector, set `URL_SHORTENER_ROOT_REDIRECT` (e.g. `https://www.unitedwayalbanycounty.org`)
   so the short host's `/` redirects there; unset, `/` returns 404.
6. Point the container at the URLs Postgres (`DATABASE_URL`), separate
   from donate. Each has its own pool (up to 10 connections); account for both
   services and replicas. The redirector needs link reads and hit inserts,
   not migrations, pruning, or administrative CRUD permissions.

## Validation

```sh
npm run check:urls
npm run lint --workspace @uwacwy/tools
npm run lint:typed --workspace @uwacwy/tools
npm run test:server --workspace @uwacwy/tools
npx ng test tools --watch=false
npx ng build tools --configuration production
npm run build:urls-redirect
```

Database integration tests opt in with `URLS_TEST_DATABASE_URL`; it must name
a **disposable `urls_test` database**, whose links/hits are cleared by tests.
With that variable set, run the server tests above and
`npm run e2e --workspace @uwacwy/tools`. E2E starts the built two-listener process and
a loopback-only test identity provider, checks browser accessibility, and
verifies public route isolation and coordinated shutdown. Default E2E ports are
4410/4411; override `E2E_PORT` / `E2E_REDIRECT_PORT` if needed.
