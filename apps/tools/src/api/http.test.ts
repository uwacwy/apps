import { redirectRoutes } from '@urls/redirect-server';
import Fastify, { type FastifyInstance } from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadConfig } from './config';
import { HttpError } from './http-error';
import { apiPlugin } from './plugins/api.plugin';
import { createServices } from './services';

const apps: FastifyInstance[] = [];

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

async function setup() {
  const app = Fastify();
  apps.push(app);
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  const config = loadConfig({
    DB_MIGRATE_ON_BOOT: 'false',
    NODE_ENV: 'test',
    REDIRECTOR_SITE_URL: 'https://s.example.org',
  });
  const services = await createServices(config, app.log);
  app.addHook('onClose', () => services.urls.close());
  return { app, services };
}

describe('URLs HTTP contracts', () => {
  it('preserves config, authenticated list queries, and validation errors', async () => {
    const { app, services } = await setup();
    vi.spyOn(services.auth, 'requireRole').mockResolvedValue({
      identity: {
        email: null,
        name: null,
        roles: [],
        subject: 'editor',
      },
      role: 'editor',
    });
    const list = vi
      .spyOn(services.urls.links, 'list')
      .mockResolvedValue({ items: [], total: 0 });
    await app.register(apiPlugin, { prefix: '/api', services });
    const config = await app.inject('/api/auth/config');
    expect(config.json()).toMatchObject({
      shortBaseUrl: 'https://s.example.org',
    });
    expect(config.headers['cache-control']).toBe(
      'public, max-age=300',
    );
    const response = await app.inject('/api/links?mine=1');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ items: [], total: 0 });
    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'editor' }),
      { limit: 25, mine: '1', offset: 0, sort: 'created' },
    );
    const invalid = await app.inject('/api/links?limit=101');
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json()).toMatchObject({
      error: 'Bad Request',
      statusCode: 400,
    });
  });

  it('preserves safe authorization errors and API not-found responses', async () => {
    const { app, services } = await setup();
    vi.spyOn(services.auth, 'requireRole').mockRejectedValue(
      new HttpError(401, 'Sign in to continue.'),
    );
    await app.register(apiPlugin, { prefix: '/api', services });
    const denied = await app.inject('/api/links');
    expect(denied.json()).toEqual({
      error: 'Unauthorized',
      message: 'Sign in to continue.',
      statusCode: 401,
    });
    expect((await app.inject('/api/missing')).statusCode).toBe(
      404,
    );
  });

  it('preserves public redirect, QR attribution, and expired/missing behavior', async () => {
    const { app, services } = await setup();
    const resolve = vi
      .spyOn(services.urls.qr.resolver, 'resolve')
      .mockResolvedValue({
        id: 1,
        kind: 'redirect',
        targetUrl: 'https://example.org/destination',
      });
    const record = vi
      .fn<
        import('@urls/redirect-server').RedirectServices['record']
      >()
      .mockResolvedValue();
    await app.register(redirectRoutes, {
      services: {
        qr: services.urls.qr,
        record,
        rootRedirect: undefined,
        shortHosts: ['s.example.org'],
      },
    });
    const request = (url: string) =>
      app.inject({ headers: { host: 's.example.org' }, url });
    const response = await request('/give');
    expect(response.statusCode).toBe(302);
    expect(response.headers).toMatchObject({
      'cache-control': 'no-store',
      location: 'https://example.org/destination',
      'referrer-policy': 'no-referrer',
    });
    expect(record).toHaveBeenLastCalledWith(1, 'link');
    expect((await request('/qr/give')).statusCode).toBe(302);
    expect(record).toHaveBeenLastCalledWith(1, 'qr');
    const calls = record.mock.calls.length;
    const image = await request('/give.qr.svg?dl=1');
    expect(image.statusCode).toBe(200);
    expect(image.headers['content-type']).toContain(
      'image/svg+xml',
    );
    expect(image.headers['content-disposition']).toBe(
      'attachment; filename="give.svg"',
    );
    const noMargin = await request('/give.qr.svg?margin=0');
    expect(noMargin.statusCode).toBe(200);
    const viewBoxWidth = (svg: string) =>
      Number(/viewBox="0 0 (\d+) \d+"/.exec(svg)?.[1]);
    expect(
      viewBoxWidth(image.body) - viewBoxWidth(noMargin.body),
    ).toBe(8);
    expect(record).toHaveBeenCalledTimes(calls);
    resolve.mockResolvedValue({ kind: 'gone' });
    expect((await request('/give')).statusCode).toBe(410);
    expect((await request('/give.qr.svg')).statusCode).toBe(404);
    resolve.mockResolvedValue({ kind: 'missing' });
    expect((await request('/give')).statusCode).toBe(404);
  });
});
