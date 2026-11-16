# donate

A white-label workplace-giving portal. Partner organizations
(employers) get a branded, search-indexed landing page at
`/<slug>` and, from Phase 2 on, let employees sign in through their
own identity provider to pledge by payroll deduction. United Way of
Albany County is the first operator, but every customer-facing name,
link and colour is configuration.

## Architecture

| Area        | Technology                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------ |
| UI          | Angular 22, SSR (`RenderMode.Server`), `@angular/localize`                                       |
| Server      | Fastify 5 with `fastify-type-provider-zod` (`src/server.ts`)                                     |
| API         | `/api`, implemented in `src/api`                                                                 |
| Contracts   | zod schemas in `src/shared`, imported as `@donate/shared/*` by both sides                        |
| Database    | PostgreSQL via Drizzle ORM; migrations in `drizzle/`                                             |
| Identity    | Dex as an OIDC broker for partner IdPs (OIDC, SAML, LDAP; CAS through its OIDC or SAML endpoint) |
| Email (dev) | Mailpit                                                                                          |

### Request routing

1. `/api/*` goes to the API. Unknown API paths return a JSON 404.
2. `/robots.txt` and `/sitemap.xml` are generated from published
   organizations.
3. Hashed browser build files are served with a one-year cache.
4. Files in `${DATA_DIR}/public` are served from the site root
   with revalidation.
5. Everything else is rendered by Angular SSR with
   `Cache-Control: public, max-age=60, stale-while-revalidate=600`.

Pages are rendered on request, not prerendered at build time. Brand
and organization content are runtime data that administrators change
without redeploying, so build-time HTML would be stale. Put a CDN
in front to get prerender-like latency.

### `DATA_DIR`

On start, the server checks `${DATA_DIR}/public`:

- If it is missing, it is created.
- If it exists but is not a directory, it is ignored. The server
  logs a warning, and asset uploads return 503.
- If it is a directory, it is served from the site root.

```text
${DATA_DIR}/
├── app.json                      # operator brand (created on first start)
└── public/
    ├── brand/styles.css          # optional operator theme overrides
    └── orgs/<slug>/
        ├── logo.{png,jpg,gif}    # normalized upload
        ├── logo.webp             # generated variant
        └── styles.css            # organization theme overrides
```

`BRAND_*` environment variables take precedence over `app.json`
(see `.env.example`).

### Theming

Default tokens follow the United Way brand guidelines and live in
`src/styles/_tokens.scss`, mirrored by
`src/shared/theme/tokens.ts`. A unit test keeps the two in sync.

Organization stylesheets can only set CSS custom properties on
`:root`. The API rejects selectors, `url()`, `@import` and any
override that fails WCAG AA contrast for the required colour pairs.

## Development

```bash
cp .env.example .env
docker compose up -d                 # postgres, dex, dex-partner, mailpit
npm run db:migrate
npm run build && npm run serve:ssr:donate
npm run db:seed                      # in another terminal; server must be running
```

Then open <http://localhost:4000/example-university>. Mailpit runs
at <http://localhost:8025>, and Dex discovery is at
<http://dex.localhost:5556/dex/.well-known/openid-configuration>.
The test partner IdP users are `jane.doe@example.edu` and
`john.smith@example.edu`, both with the password `password`.

`ng serve` also works because it uses the same `server.ts` through
`reqHandler`.

### Admin API (Phase 1)

Until OIDC admin login lands in Phase 2, `/api/admin/*` requires
`Authorization: Bearer $ADMIN_DEV_TOKEN`. If the variable is unset,
those routes return 404.

```bash
H="authorization: Bearer $ADMIN_DEV_TOKEN"
curl -H "$H" -H 'content-type: application/json' \
  -d '{"name":"University of Wyoming","slug":"uwyo"}' \
  localhost:4000/api/admin/orgs
curl -H "$H" -X PUT -H 'content-type: application/json' \
  -d '{"appealMarkdown":"## Give today","seoTitle":null,"seoDescription":null}' \
  localhost:4000/api/admin/orgs/uwyo/content/en-US
curl -H "$H" -X PUT -F alt='University of Wyoming' -F file=@logo.png \
  localhost:4000/api/admin/orgs/uwyo/logo
curl -H "$H" -X PUT -H 'content-type: text/css' \
  --data ':root { --color-primary: #492f24; }' \
  localhost:4000/api/admin/orgs/uwyo/styles
curl -H "$H" -X PATCH -H 'content-type: application/json' \
  -d '{"status":"published"}' localhost:4000/api/admin/orgs/uwyo
```

### Scripts

| Command                                 | Purpose                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------ |
| `npm run db:generate`                   | Generate a migration from `src/api/db/schema.ts`                         |
| `npm run db:migrate`                    | Apply migrations (also run on boot unless `DB_MIGRATE_ON_BOOT=false`)    |
| `npm run db:seed`                       | Dev brand + published `example-university`                               |
| `npm run i18n:extract`                  | Extract messages to `src/locale/messages.xlf`                            |
| `npm test`                              | Angular component specs (`*.spec.ts`, includes axe)                      |
| `npm run test:server -w @uwacwy/donate` | Server/shared tests (`*.test.ts`, PGlite)                                |
| `npm run e2e -w @uwacwy/donate`         | Playwright + axe against the production build (requires the steps above) |
| `npm run lint` / `npm run lint:typed`   | Fast / type-aware ESLint                                                 |

## Accessibility and localization

The portal targets WCAG 2.2 AA:

- skip link
- landmarks
- one `h1` per page
- focus moves to `<main>` and the title is announced after client
  navigation
- visible focus rings
- reduced-motion support
- the contrast-checked theming described above

Every UI string is marked with an explicit `@@id` for
`@angular/localize`. User-supplied markdown is sanitized
server-side.

## Roadmap

1. **Foundation** (done): data dir, brand, organizations, theming,
   SSR landing pages and SEO.
2. **Identity**: OIDC admin login, organization admin roles, and
   connector management through the Dex gRPC API.
3. **Enrollment**: employee sign-in, the pledge form, and email and
   webhook notifications through a transactional outbox.
4. **Admin UI and hardening**: org editors (markdown, logo, theme),
   additional locales, and production RDS deployment.
