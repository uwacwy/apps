import { describe, expect, it, vi } from 'vitest';

import { isPublicAddress, testIssuer } from './discovery';

const ISSUER = 'https://login.example.edu/dex';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json' },
    status,
  });
}

const publicResolve = () => Promise.resolve(['93.184.216.34']);

describe('isPublicAddress', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    'fc00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::ffff:10.0.0.1',
    '64:ff9b::a00:1',
    'not-an-ip',
  ])('rejects %s', (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it.each([
    '93.184.216.34',
    '8.8.8.8',
    '::ffff:8.8.8.8',
    '2606:4700::1111',
  ])('accepts %s', (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });
});

describe('testIssuer', () => {
  it('accepts a matching OpenID configuration', async () => {
    const fetch = vi.fn(() =>
      Promise.resolve(
        json({
          authorization_endpoint: `${ISSUER}/auth`,
          issuer: ISSUER,
          scopes_supported: ['openid', 'email'],
        }),
      ),
    );
    const result = await testIssuer(`${ISSUER}/`, {
      allowPrivate: false,
      fetch,
      resolve: publicResolve,
    });
    expect(result).toMatchObject({
      details: {
        authorizationEndpoint: `${ISSUER}/auth`,
        issuer: ISSUER,
        scopesSupported: ['openid', 'email'],
      },
      ok: true,
    });
    const [url, init] = fetch.mock.calls[0] as unknown as [
      URL,
      RequestInit,
    ];
    expect(String(url)).toBe(
      `${ISSUER}/.well-known/openid-configuration`,
    );
    expect(init.redirect).toBe('error');
  });

  it.each([
    ['not a url', 'not a valid URL'],
    ['https://user:pw@example.edu', 'credentials'],
    ['http://example.edu', 'https'],
  ])('rejects issuer %s', async (issuer, message) => {
    const fetch = vi.fn();
    const result = await testIssuer(issuer, {
      allowPrivate: false,
      fetch,
      resolve: publicResolve,
    });
    expect(result.ok).toBe(false);
    expect(result.message).toContain(message);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['https://127.0.0.1', undefined],
    ['https://[::1]', undefined],
    ['https://metadata.internal', ['169.254.169.254']],
    ['https://mixed.example', ['93.184.216.34', '10.0.0.1']],
    ['https://empty.example', []],
  ])(
    'blocks non-public host %s',
    async (issuer, addresses?: string[]) => {
      const fetch = vi.fn();
      const result = await testIssuer(issuer, {
        allowPrivate: false,
        fetch,
        resolve: () => Promise.resolve(addresses ?? []),
      });
      expect(result.ok).toBe(false);
      expect(result.message).toContain('public internet');
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it('reports unresolvable hosts', async () => {
    const result = await testIssuer(ISSUER, {
      allowPrivate: false,
      fetch: vi.fn(),
      resolve: () => Promise.reject(new Error('ENOTFOUND')),
    });
    expect(result.message).toContain('could not be resolved');
  });

  it('allows private http hosts in development', async () => {
    const issuer = 'http://partner-idp.localhost:5557/dex';
    const resolve = vi.fn();
    const result = await testIssuer(issuer, {
      allowPrivate: true,
      fetch: () => Promise.resolve(json({ issuer })),
      resolve,
    });
    expect(result.ok).toBe(true);
    expect(resolve).not.toHaveBeenCalled();
  });

  it('reports HTTP errors', async () => {
    const result = await testIssuer(ISSUER, {
      allowPrivate: false,
      fetch: () => Promise.resolve(json({}, 404)),
      resolve: publicResolve,
    });
    expect(result.message).toContain('HTTP 404');
  });

  it('reports network failures and timeouts', async () => {
    const timeout = new Error('timed out');
    timeout.name = 'TimeoutError';
    const timedOut = await testIssuer(ISSUER, {
      allowPrivate: false,
      fetch: () => Promise.reject(timeout),
      resolve: publicResolve,
    });
    expect(timedOut.message).toContain('in time');

    const unreachable = await testIssuer(ISSUER, {
      allowPrivate: false,
      fetch: () => Promise.reject(new TypeError('fetch failed')),
      resolve: publicResolve,
    });
    expect(unreachable.message).toContain(
      'could not be reached',
    );
  });

  it('rejects oversized documents', async () => {
    const huge = 'x'.repeat(300 * 1024);
    const result = await testIssuer(ISSUER, {
      allowPrivate: false,
      fetch: () => Promise.resolve(new Response(huge)),
      resolve: publicResolve,
    });
    expect(result.ok).toBe(false);
    expect(result.message).toContain('could not be reached');
  });

  it('rejects documents that are not OpenID configurations', async () => {
    const result = await testIssuer(ISSUER, {
      allowPrivate: false,
      fetch: () => Promise.resolve(json({ hello: 'world' })),
      resolve: publicResolve,
    });
    expect(result.message).toContain('not an OpenID');
  });

  it('flags an issuer mismatch with the reported value', async () => {
    const result = await testIssuer(ISSUER, {
      allowPrivate: false,
      fetch: () =>
        Promise.resolve(
          json({ issuer: 'https://other.example' }),
        ),
      resolve: publicResolve,
    });
    expect(result.ok).toBe(false);
    expect(result.details?.issuer).toBe('https://other.example');
    expect(result.message).toContain('"https://other.example"');
  });
});
