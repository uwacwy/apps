# donate

A white-label workplace-giving portal. Partner organizations
(employers) get a branded, search-indexed landing page at
`/<slug>`, and their employees sign in through the organization's own
identity provider to pledge by payroll deduction. United Way of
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
├── app.json                       # operator brand (created on first start)
└── public/
    ├── brand/styles.css           # operator theme ("Site colors" page)
    └── orgs/<slug>/
        ├── logo.{svg,png,jpg,gif} # normalized upload
        ├── logo.{webp,png}        # generated variant (PNG for SVG)
        └── styles.css             # organization theme overrides
```

Everything under `public/` is sent with
`X-Content-Type-Options: nosniff`. SVG files also get
`Content-Security-Policy: default-src 'none'; style-src
'unsafe-inline'; img-src data:; sandbox`, so an SVG opened directly
cannot run script or load anything.

`BRAND_*` environment variables take precedence over `app.json`
(see `.env.example`).

### Theming

Default tokens follow the United Way brand guidelines and live in
`src/styles/_tokens.scss`, mirrored by
`src/shared/theme/tokens.ts`. A unit test keeps the two in sync.

Colours cascade in three layers: built-in defaults, then the
operator's `brand/styles.css`, then each organization's
`styles.css`. Both stylesheets can only set CSS custom properties
on `:root`. The API rejects selectors, `url()`, `@import` and any
override that fails WCAG AA contrast for the required colour
pairs. Operator colours are checked against the defaults;
organization colours are checked against the defaults plus the
operator colours. Changing operator colours does not recheck saved
organization stylesheets, so review partner pages that set their
own colours afterwards.

Each button style (primary, danger, accent) has a background, a
text colour and a hover background (`--color-*-strong`); the text
colour must reach 4.5:1 on both backgrounds. Button backgrounds
are never used as text, so they may be bright; outline buttons
draw their label in the link colour. Stylesheets saved
before these hover checks existed may need adjusting when next
saved.

### Logos

Logos may be SVG, PNG, JPEG, GIF or WebP (at most 5 MB).

- **Raster** uploads are re-encoded and resized to fit 960×320, and
  a WebP variant is generated.
- **SVG** uploads are sanitized against an allowlist of
  presentational elements and attributes. Scripts, event handlers,
  `foreignObject`, DOCTYPE/entities and external references
  (`href`, `url()`) are removed or rejected; only `#fragment`
  links and embedded `data:image/*` rasters remain. A PNG
  rendition (`logo.png`) is generated for social previews
  (`og:image`), exposed as `raster` in the manifest.
- **Inline SVG:** on the landing page, SVG logos up to 64 KB are
  inlined (re-sanitized, ids prefixed, `<style>` scoped) so they
  can use `currentColor`, which follows the hero text colour.

If the logo spells out the organization's name, administrators can
tick "The logo includes our organization's name" on the Logo page
(`logoIncludesName`, exposed as `includesName` in the manifest).
The landing page then visually hides its `<h1>`; screen readers
still announce it.

The operator logo is configured in `app.json`
(`logo: { src, alt, width, height }`). `src` may point at an SVG
placed in `${DATA_DIR}/public`, for example `/brand/logo.svg`.
That file is served as-is, so it should come from a trusted
source.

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

`ng serve` also works because it uses the same `server.ts` through
`reqHandler`.

#### Development accounts

The password for every account is `password`.

| Account                  | Directory                     | Access                                            |
| ------------------------ | ----------------------------- | ------------------------------------------------- |
| `admin@example.org`      | Dex local (`local` connector) | Platform administrator (`PLATFORM_ADMIN_EMAILS`)  |
| `jane.doe@example.edu`   | `dex-partner` (Example U)     | Org admin of `example-university` (seeded invite) |
| `john.smith@example.edu` | `dex-partner` (Example U)     | Employee of `example-university` only             |

Sign in to the admin area at <http://localhost:4000/admin>.
Employees start at the giving page and choose "Sign in with
ExampleU Login".

## Authentication

```text
browser ──PKCE──▶ Dex broker ──▶ partner IdP (OIDC; SAML/LDAP via Dex)
   │  (service worker holds tokens)
   └──Bearer──▶ /api ──verifies JWT (JWKS)──▶ users / memberships
                  └──gRPC──▶ Dex (creates one connector per org)
```

- **Dex is the only issuer the app trusts.** The browser is a public
  OIDC client using PKCE (`@axa-fr/oidc-client`). Tokens stay in a
  service worker and are attached only to trusted domains
  (`/OidcTrustedDomains.js` is generated from `OIDC_ISSUER`).
- **Every partner organization gets its own Dex connector**
  (`org-<orgId>`). Org admins configure it on the "Sign-in" admin page:
  issuer, client ID and secret, scopes, and claim mapping. The API
  writes the connector over the Dex gRPC API (`DEX_GRPC_ADDR`). The
  page shows the redirect URI the partner must register and can test
  the issuer's discovery document. Outside development, that test only
  contacts public `https` hosts and never follows redirects (SSRF
  protection).
- **The API verifies Dex access tokens** (signature, issuer, audience
  and expiry) and needs the `federated:id` scope, so it can tell which
  connector authenticated the user.
  - An **employee** of an organization is anyone signed in through
    that organization's connector.
  - An **administrator** holds a membership:
    - `platform_admin` is granted on sign-in to verified
      `PLATFORM_ADMIN_EMAILS`, but only through
      `PLATFORM_ADMIN_CONNECTOR_IDS`.
    - `org_admin` comes from accepting an emailed invite. An invite
      can only be claimed through the inviting organization's own
      connector (or a platform connector).
- `ADMIN_DEV_TOKEN` is a development-only bearer credential that acts
  as a platform admin. Scripts and the seed use it. The server
  refuses to start in production while it is set.

### Admin UI (`/admin`)

| Page                              | Who            | What                                                                    |
| --------------------------------- | -------------- | ----------------------------------------------------------------------- |
| Organizations                     | Platform admin | List, create, publish and archive organizations                         |
| Details / Appeal / Logo / Colours | Org admin      | Name and status, markdown appeal and SEO text per locale, logo, theme   |
| Sign-in                           | Org admin      | Partner IdP connector and connection test                               |
| Administrators                    | Org admin      | Invite and remove org admins                                            |
| Platform administrators / Brand   | Platform admin | Platform admins and operator branding (env-locked fields are read-only) |
| Site colors                       | Platform admin | Operator theme inherited by every organization                          |

The colour editors (site and organization) group related colours:
page colours, the alternate background, and a Buttons table with
Primary / Danger / Accent columns and Background / Text /
Background (hover) rows. Each colour has a hex field plus a
Darken / colour picker / Lighten button group; Darken and Lighten
step every RGB channel by `#11`, clamped to `00`–`ff`, and are
`aria-disabled` at black and white so keyboard focus stays put.
They also show a live preview of a
sample page drawn with the current colours. The preview is visual
only: it is hidden from assistive technology and inert, and the
contrast table beside it reports the same information as text.
The editors check WCAG AA contrast for every colour pair before
saving. All forms use an error summary that receives focus, inline
`aria-describedby` errors, and live status messages.

### API

| Route                                                                           | Guard          |
| ------------------------------------------------------------------------------- | -------------- |
| `GET /api/auth/config`, `GET /api/orgs/:slug/{landing,manifest,sign-in}`        | Public         |
| `GET /api/me`                                                                   | Signed in      |
| `GET /api/orgs/:slug/employee/session`                                          | Org employee   |
| `/api/admin/orgs/:slug/**` (content, logo, styles, idp, admins)                 | Org admin      |
| `GET /api/admin/brand/styles` (base theme for org colour editors)               | Any admin      |
| `GET/POST /api/admin/orgs`, `/api/admin/platform-admins/**`, `/api/admin/brand` | Platform admin |
| `PUT/DELETE /api/admin/brand/styles` (`text/css` body)                          | Platform admin |

### Scripts

| Command                                 | Purpose                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------ |
| `npm run db:generate`                   | Generate a migration from `src/api/db/schema.ts`                               |
| `npm run db:migrate`                    | Apply migrations (also run on boot unless `DB_MIGRATE_ON_BOOT=false`)          |
| `npm run db:seed`                       | Dev brand, published `example-university`, its IdP and Jane's invite           |
| `npm run i18n:extract`                  | Extract messages to `src/locale/messages.xlf`                                  |
| `npm test`                              | Angular component specs (`*.spec.ts`, includes axe)                            |
| `npm run test:server -w @uwacwy/donate` | Server/shared tests (`*.test.ts`, PGlite)                                      |
| `npm run e2e -w @uwacwy/donate`         | Playwright + axe against the production build on :4300 (needs the steps above) |
| `npm run lint` / `npm run lint:typed`   | Fast / type-aware ESLint                                                       |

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
2. **Identity and admin UI** (done): Dex broker, per-organization
   connectors through gRPC, admin roles and invites, the admin UI and
   employee sign-in.
3. **Enrollment**: the pledge form, plus email and webhook
   notifications (`IGlobalNotification` / `INotification`) through a
   transactional outbox.
4. **Hardening**: additional locales, SAML and CAS connector forms,
   and production RDS deployment.
