import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWTPayload,
  SignJWT,
} from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  createTokenVerifier,
  InvalidTokenError,
  type TokenVerifier,
} from './token-verifier';

const ISSUER = 'http://dex.localhost:5556/dex';
const AUDIENCE = 'donate-portal';

let privateKey: CryptoKey;
let verify: TokenVerifier;

beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  privateKey = pair.privateKey;
  const jwk = {
    ...(await exportJWK(pair.publicKey)),
    kid: 'k1',
  };
  verify = createTokenVerifier({
    audience: AUDIENCE,
    issuer: ISSUER,
    keys: createLocalJWKSet({ keys: [jwk] }),
  });
});

function sign(
  claims: JWTPayload,
  options: {
    audience?: string;
    expiresIn?: string;
    issuer?: string;
    key?: CryptoKey;
  } = {},
): Promise<string> {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(options.issuer ?? ISSUER)
    .setAudience(options.audience ?? AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? '5m')
    .sign(options.key ?? privateKey);
}

const federated = {
  federated_claims: { connector_id: 'org-uwyo', user_id: 'u-1' },
};

describe('createTokenVerifier', () => {
  it('maps federated claims to an identity', async () => {
    const token = await sign({
      ...federated,
      email: ' Jane.Doe@Example.EDU ',
      email_verified: true,
      name: ' Jane Doe ',
    });
    await expect(verify(token)).resolves.toEqual({
      connectorId: 'org-uwyo',
      email: 'jane.doe@example.edu',
      emailVerified: true,
      name: 'Jane Doe',
      subject: 'u-1',
    });
  });

  it('falls back to preferred_username and nulls blanks', async () => {
    const token = await sign({
      ...federated,
      email: '   ',
      email_verified: true,
      name: '',
      preferred_username: 'jdoe',
    });
    await expect(verify(token)).resolves.toMatchObject({
      email: null,
      emailVerified: false,
      name: 'jdoe',
    });
  });

  it('requires federated claims', async () => {
    const token = await sign({ email: 'a@example.edu' });
    await expect(verify(token)).rejects.toThrow(
      /federated claims/,
    );
  });

  it.each([
    ['issuer', { issuer: 'https://evil.example' }],
    ['audience', { audience: 'another-client' }],
    ['expiry', { expiresIn: '-10m' }],
  ])('rejects a bad %s', async (_, options) => {
    const token = await sign(federated, options);
    await expect(verify(token)).rejects.toBeInstanceOf(
      InvalidTokenError,
    );
  });

  it('rejects tokens signed by another key', async () => {
    const other = await generateKeyPair('RS256');
    const token = await sign(federated, {
      key: other.privateKey,
    });
    await expect(verify(token)).rejects.toBeInstanceOf(
      InvalidTokenError,
    );
  });

  it('rejects garbage', async () => {
    await expect(verify('not.a.jwt')).rejects.toBeInstanceOf(
      InvalidTokenError,
    );
  });
});
