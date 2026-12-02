import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
} from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';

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
});
