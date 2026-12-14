import { createUrlsRuntime, loadUrlsConfig } from '@urls/server';
import Fastify from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { loadConfig } from '../../apps/tools/src/api/config';
import { HttpError } from '../../apps/tools/src/api/http-error';
import { apiPlugin } from '../../apps/tools/src/api/plugins/api.plugin';
import { createServices } from '../../apps/tools/src/api/services';
import { createRedirectApp } from './redirect-server/app';
import { loadRedirectConfig } from './redirect-server/config';
import { linkSchema, linkStatsSchema } from './shared';

const databaseUrl = process.env['URLS_TEST_DATABASE_URL'];

describe.skipIf(!databaseUrl)(
  'URLs isolated database integration',
  () => {
    const admin = Fastify();
    let publicApp:
      Awaited<ReturnType<typeof createRedirectApp>> | undefined;
    const database = new pg.Client({
      connectionString: databaseUrl,
    });
    const env = {
      DATABASE_URL: databaseUrl,
      DB_MIGRATE_ON_BOOT: 'true',
      DB_MIGRATIONS_DIR: fileURLToPath(
        new URL(
          './server-shared/db/migrations',
          import.meta.url,
        ),
      ),
      NODE_ENV: 'test',
      REDIRECTOR_SITE_URL: 'https://s.example.org',
    };
    const publicRequest = (url: string) => {
      if (!publicApp) {
        throw new Error('Public app has not started');
      }
      return publicApp.inject({
        headers: { host: 's.example.org' },
        url,
      });
    };
    const adminHeaders = { authorization: 'Bearer admin' };

    beforeAll(async () => {
      if (
        !databaseUrl ||
        new URL(databaseUrl).pathname !== '/urls_test'
      ) {
        throw new Error(
          'URLS_TEST_DATABASE_URL must name a disposable urls_test database',
        );
      }
      await database.connect();
      admin.setValidatorCompiler(validatorCompiler);
      admin.setSerializerCompiler(serializerCompiler);
      const services = await createServices(
        loadConfig(env),
        admin.log,
      );
      await database.query(
        'TRUNCATE hits, links RESTART IDENTITY CASCADE',
      );
      admin.addHook('onClose', () => services.urls.close());
      vi.spyOn(services.auth, 'requireRole').mockImplementation(
        (request) => {
          const subject = request.headers.authorization?.replace(
            'Bearer ',
            '',
          );
          if (!subject) {
            return Promise.reject(
              new HttpError(401, 'Sign in to continue.'),
            );
          }
          return Promise.resolve({
            identity: {
              email: null,
              name: null,
              roles: [],
              subject,
            },
            role: subject === 'admin' ? 'admin' : 'editor',
          });
        },
      );
      await admin.register(apiPlugin, {
        prefix: '/api',
        services,
      });
      publicApp = await createRedirectApp(
        loadRedirectConfig(env),
      );
    });

    afterAll(async () => {
      await admin.close();
      await publicApp?.close();
      await database.end();
    });

    it('shares persisted mutations, preserves ownership, and survives admin shutdown', async () => {
      const created = await admin.inject({
        headers: adminHeaders,
        method: 'POST',
        payload: {
          targetUrl: 'https://example.org/first',
          title: 'Test link',
        },
        url: '/api/links',
      });
      expect(created.statusCode).toBe(201);
      const link = linkSchema.parse(created.json());
      const id = String(link.id);
      expect(link.slug.length).toBeGreaterThanOrEqual(3);
      const redirect = await publicRequest(`/${link.slug}`);
      expect(redirect.statusCode).toBe(302);
      expect(redirect.headers.location).toBe(
        'https://example.org/first',
      );
      const qr = await publicRequest(`/qr/${link.slug}`);
      expect(qr.statusCode).toBe(302);
      await vi.waitFor(async () => {
        const stats = await admin.inject({
          headers: adminHeaders,
          url: `/api/links/${id}/stats`,
        });
        expect(
          linkStatsSchema.parse(stats.json()).totals,
        ).toEqual({ link: 1, qr: 1 });
      });
      const image = await publicRequest(
        `/${link.slug}.qr.png?dl=1`,
      );
      const preview = await admin.inject(
        `/api/qr/${link.slug}.qr.png?dl=1`,
      );
      expect(image.rawPayload).toEqual(preview.rawPayload);
      expect(image.headers['content-type']).toBe('image/png');
      const stats = await admin.inject({
        headers: adminHeaders,
        url: `/api/links/${id}/stats`,
      });
      expect(linkStatsSchema.parse(stats.json()).totals).toEqual(
        { link: 1, qr: 1 },
      );

      expect(
        (
          await admin.inject({
            headers: { authorization: 'Bearer another-editor' },
            method: 'PATCH',
            payload: { title: 'Not mine' },
            url: `/api/links/${id}`,
          })
        ).statusCode,
      ).toBe(403);
      const updated = await admin.inject({
        headers: adminHeaders,
        method: 'PATCH',
        payload: { targetUrl: 'https://example.org/updated' },
        url: `/api/links/${id}`,
      });
      expect(
        linkSchema.parse(updated.json()).updatedAt >
          link.updatedAt,
      ).toBe(true);
      expect(
        (await publicRequest(`/${link.slug}`)).headers.location,
      ).toBe('https://example.org/updated');

      await admin.inject({
        headers: adminHeaders,
        method: 'PATCH',
        payload: { disabled: true },
        url: `/api/links/${id}`,
      });
      expect(
        (await publicRequest(`/${link.slug}`)).statusCode,
      ).toBe(410);
      expect(
        (await publicRequest(`/${link.slug}.qr.svg`)).statusCode,
      ).toBe(404);
      await admin.inject({
        headers: adminHeaders,
        method: 'DELETE',
        url: `/api/links/${id}`,
      });
      expect(
        (await publicRequest(`/${link.slug}`)).statusCode,
      ).toBe(404);

      await admin.inject({
        headers: adminHeaders,
        method: 'POST',
        payload: {
          slug: 'Survivor',
          targetUrl: 'https://example.org/survives',
        },
        url: '/api/links',
      });
      const conflict = await admin.inject({
        headers: adminHeaders,
        method: 'POST',
        payload: {
          slug: 'survivor',
          targetUrl: 'https://example.org/duplicate',
        },
        url: '/api/links',
      });
      expect(conflict.statusCode).toBe(409);
      const migrations = await database.query<{ hash: string }>(
        'select hash from drizzle.__drizzle_migrations order by id',
      );
      await admin.close();
      await publicApp?.close();
      publicApp = await createRedirectApp(
        loadRedirectConfig({
          DATABASE_URL: databaseUrl,
          REDIRECTOR_SITE_URL: env.REDIRECTOR_SITE_URL,
        }),
      );
      expect(
        (await publicRequest('/SURVIVOR')).headers.location,
      ).toBe('https://example.org/survives');
      await vi.waitFor(async () => {
        const count = await database.query<{ count: string }>(
          'select count(*) from hits',
        );
        expect(Number(count.rows[0]?.count)).toBe(1);
      });
      expect(
        (
          await database.query(
            'select hash from drizzle.__drizzle_migrations order by id',
          )
        ).rows,
      ).toEqual(migrations.rows);
    });

    it('has no admin, Angular, or OIDC surface regardless of host', async () => {
      if (!publicApp) {
        throw new Error('Public app has not started');
      }
      for (const host of [
        's.example.org',
        'tools.example.org',
      ]) {
        for (const url of [
          '/api/links',
          '/api/auth/config',
          '/OidcServiceWorker.js',
          '/OidcTrustedDomains.js',
          '/urls',
          '/sign-in',
        ]) {
          expect(
            (await publicApp.inject({ headers: { host }, url }))
              .statusCode,
          ).toBe(404);
        }
      }
      expect((await publicRequest('/health')).json()).toEqual({
        status: 'ok',
      });
      expect(
        (await publicRequest('/robots.txt')).body,
      ).toContain('Disallow: /');
    });

    it('rejects startup without the URLs schema', async () => {
      if (!databaseUrl) {
        throw new Error('Missing test database');
      }
      const empty = new URL(databaseUrl);
      empty.searchParams.set(
        'options',
        '-c search_path=pg_catalog',
      );
      await expect(
        createRedirectApp(
          loadRedirectConfig({
            DATABASE_URL: empty.toString(),
          }),
        ),
      ).rejects.toThrow();
    });

    it('keeps retention admin-side and clears its timer on shutdown', async () => {
      await database.query(
        "insert into hits(link_id, source, hit_at) select id, 'link', now() - interval '10 days' from links where url_slug = 'Survivor'",
      );
      vi.useFakeTimers({
        toFake: ['setInterval', 'clearInterval'],
      });
      try {
        const runtime = await createUrlsRuntime(
          loadUrlsConfig({
            ...env,
            DB_MIGRATE_ON_BOOT: 'false',
            HIT_RETENTION_DAYS: '1',
          }),
          admin.log,
        );
        try {
          expect(vi.getTimerCount()).toBe(1);
        } finally {
          await runtime.close();
        }
        expect(vi.getTimerCount()).toBe(0);
        const old = await database.query<{ count: string }>(
          "select count(*) from hits where hit_at < now() - interval '1 day'",
        );
        expect(old.rows[0]?.count).toBe('0');
      } finally {
        vi.useRealTimers();
      }
    });
  },
);
