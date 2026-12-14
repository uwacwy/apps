import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
} from 'jose';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { resolveRole } from './roles';
import {
  createTokenVerifier,
  InvalidTokenError,
  type TokenVerifier,
} from './token-verifier';

const ISSUER = 'http://dex.localhost:5556/dex';

describe('resolveRole', () => {
  const oidc = {
    adminRoles: ['Tools.Admin'],
    defaultRole: null,
    editorRoles: ['Tools.Editor'],
    emailAdmins: ['boss@example.org'],
    emailEditors: ['staff@example.org'],
  };
  const identity = (
    email: null | string,
    roles: string[] = [],
  ) => ({
    email,
    name: null,
    roles,
    subject: 's',
  });

  it('maps claims and emails, with admin winning', () => {
    expect(
      resolveRole(identity(null, ['Tools.Editor']), oidc),
    ).toBe('editor');
    expect(resolveRole(identity('boss@example.org'), oidc)).toBe(
      'admin',
    );
    expect(
      resolveRole(
        identity('staff@example.org', ['Tools.Admin']),
        oidc,
      ),
    ).toBe('admin');
  });

  it('grants nothing to unknown users', () => {
    expect(
      resolveRole(identity('x@example.org', ['Other']), oidc),
    ).toBe(null);
  });

  it('grants the default role to everyone else', () => {
    const open = { ...oidc, defaultRole: 'editor' as const };
    expect(resolveRole(identity('x@example.org'), open)).toBe(
      'editor',
    );
    expect(resolveRole(identity('boss@example.org'), open)).toBe(
      'admin',
    );
  });
});

describe('token verifier', () => {
  let key: CryptoKey;
  let verify: TokenVerifier;

  beforeAll(async () => {
    const pair = await generateKeyPair('RS256');
    key = pair.privateKey;
    const jwk = {
      ...(await exportJWK(pair.publicKey)),
      kid: 'k1',
    };
    verify = createTokenVerifier({
      audience: 'tools',
      issuer: ISSUER,
      keys: createLocalJWKSet({ keys: [jwk] }),
    });
  });

  const sign = (audience: string, issuer = ISSUER) =>
    new SignJWT({
      email: 'a@example.org',
      roles: ['Tools.Editor'],
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setSubject('user-1')
      .setIssuer(issuer)
      .setAudience(audience)
      .setExpirationTime('5m')
      .sign(key);

  it('accepts a valid token', async () => {
    await expect(
      verify(await sign('tools')),
    ).resolves.toMatchObject({
      email: 'a@example.org',
      roles: ['Tools.Editor'],
      subject: 'user-1',
    });
  });

  it('rejects the wrong audience or issuer', async () => {
    await expect(
      verify(await sign('donate')),
    ).rejects.toBeInstanceOf(InvalidTokenError);
    await expect(
      verify(await sign('tools', 'http://evil.example')),
    ).rejects.toBeInstanceOf(InvalidTokenError);
  });

  it('finds the JWKS through OIDC discovery', async () => {
    // Azure AD's keys are not at `<issuer>/keys`.
    const issuer =
      'https://login.microsoftonline.com/tenant/v2.0';
    const jwksUri =
      'https://login.microsoftonline.com/tenant/discovery/v2.0/keys';
    const pair = await generateKeyPair('RS256');
    const jwk = {
      ...(await exportJWK(pair.publicKey)),
      kid: 'k2',
    };
    const fetchMock = vi.fn((input: Request | string | URL) => {
      const url =
        input instanceof Request ? input.url : String(input);
      if (url === `${issuer}/.well-known/openid-configuration`) {
        return Promise.resolve(
          Response.json({ jwks_uri: jwksUri }),
        );
      }
      if (url === jwksUri) {
        return Promise.resolve(Response.json({ keys: [jwk] }));
      }
      return Promise.resolve(
        new Response(null, { status: 404 }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const token = await new SignJWT({})
        .setProtectedHeader({ alg: 'RS256', kid: 'k2' })
        .setSubject('user-2')
        .setIssuer(issuer)
        .setAudience('client-id')
        .setExpirationTime('5m')
        .sign(pair.privateKey);
      const discovered = createTokenVerifier({
        audience: 'client-id',
        issuer,
      });
      await expect(discovered(token)).resolves.toMatchObject({
        subject: 'user-2',
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
