import {
  createRedirectApp,
  loadRedirectConfig,
} from '@urls/redirect-server';
import Fastify from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { startServers } from './server-runtime';

vi.mock('@urls/redirect-server', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@urls/redirect-server')
  >()),
  createRedirectApp: vi.fn(),
}));

afterEach(() => vi.restoreAllMocks());

describe('tools server lifecycle', () => {
  it('initializes admin migrations before public readiness and listens on distinct ports', async () => {
    const adminApp = Fastify();
    const publicApp = Fastify();
    const events: string[] = [];
    adminApp.addHook('onReady', () => {
      events.push('migrations');
      return Promise.resolve();
    });
    const closed = vi.fn(() => Promise.resolve());
    adminApp.addHook('onClose', closed);
    publicApp.addHook('onClose', closed);
    vi.mocked(createRedirectApp).mockImplementation(async () => {
      events.push('public readiness');
      return publicApp;
    });
    const adminListen = vi
      .spyOn(adminApp, 'listen')
      .mockResolvedValue(undefined);
    const publicListen = vi
      .spyOn(publicApp, 'listen')
      .mockResolvedValue(undefined);
    const runtime = await startServers(
      adminApp,
      8080,
      loadRedirectConfig({ REDIRECTOR_HTTP_PORT: '8181' }),
    );
    try {
      expect(events).toEqual(['migrations', 'public readiness']);
      expect(adminListen).toHaveBeenCalledWith({
        host: '0.0.0.0',
        port: 8080,
      });
      expect(publicListen).toHaveBeenCalledWith({
        host: '0.0.0.0',
        port: 8181,
      });
    } finally {
      await runtime.close();
    }
    expect(closed).toHaveBeenCalledTimes(2);
  });

  it('closes both apps when the second listener fails', async () => {
    const adminApp = Fastify();
    const publicApp = Fastify();
    const closed = vi.fn(() => Promise.resolve());
    adminApp.addHook('onClose', closed);
    publicApp.addHook('onClose', closed);
    vi.mocked(createRedirectApp).mockResolvedValue(publicApp);
    vi.spyOn(publicApp, 'listen').mockRejectedValue(
      new Error('Port in use'),
    );
    await expect(
      startServers(
        adminApp,
        0,
        loadRedirectConfig({ REDIRECTOR_HTTP_PORT: '8181' }),
      ),
    ).rejects.toThrow('Port in use');
    expect(adminApp.server.listening).toBe(false);
    expect(closed).toHaveBeenCalledTimes(2);
  });

  it('does not initialize the public app when migrations fail', async () => {
    vi.mocked(createRedirectApp).mockClear();
    const adminApp = Fastify();
    const closed = vi.fn(() => Promise.resolve());
    adminApp.addHook('onClose', closed);
    adminApp.addHook('onReady', () =>
      Promise.reject(new Error('Migration failed')),
    );
    await expect(
      startServers(
        adminApp,
        8080,
        loadRedirectConfig({ REDIRECTOR_HTTP_PORT: '8181' }),
      ),
    ).rejects.toThrow('Migration failed');
    expect(createRedirectApp).not.toHaveBeenCalled();
    expect(closed).toHaveBeenCalledOnce();
    expect(adminApp.server.listening).toBe(false);
  });
});
