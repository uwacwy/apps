import {
  createRemoteJWKSet,
  errors,
  jwtVerify,
  type JWTVerifyGetKey,
} from 'jose';
import * as z from 'zod';

/** A person as asserted by the identity provider. */
export interface Identity {
  email: null | string;
  name: null | string;
  /** Role / group claim values (Azure AD `roles` and `groups`). */
  roles: string[];
  subject: string;
}

export class InvalidTokenError extends Error {}

const claimsSchema = z.object({
  email: z.string().optional(),
  groups: z.array(z.string()).optional(),
  name: z.string().optional(),
  preferred_username: z.string().optional(),
  roles: z.array(z.string()).optional(),
  sub: z.string().min(1),
  upn: z.string().optional(),
});

export type TokenVerifier = (token: string) => Promise<Identity>;

const remoteJwks = (url: string) =>
  createRemoteJWKSet(new URL(url), {
    cooldownDuration: 30_000,
    timeoutDuration: 5_000,
  });

/**
 * Verifies OIDC JWT access tokens (signature, issuer, audience,
 * expiry). Works with Dex (dev) and Azure AD (production).
 */
export function createTokenVerifier(options: {
  audience: string;
  issuer: string;
  /** Defaults to the `jwks_uri` from the issuer's discovery document. */
  jwksUrl?: string | undefined;
  /** Override for tests; defaults to the remote JWKS. */
  keys?: JWTVerifyGetKey;
}): TokenVerifier {
  const keys =
    options.keys ??
    (options.jwksUrl
      ? remoteJwks(options.jwksUrl)
      : discoveredJwks(options.issuer));

  return async (token) => {
    let payload: unknown;
    try {
      ({ payload } = await jwtVerify(token, keys, {
        algorithms: ['RS256', 'ES256'],
        audience: options.audience,
        clockTolerance: 30,
        issuer: options.issuer,
      }));
    } catch (error) {
      if (
        error instanceof errors.JOSEError &&
        !(error instanceof errors.JWKSTimeout)
      ) {
        throw new InvalidTokenError(
          `${error.code}: ${error.message}`,
          { cause: error },
        );
      }
      throw error;
    }
    const claims = claimsSchema.safeParse(payload);
    if (!claims.success) {
      throw new InvalidTokenError('Token lacks a subject');
    }
    const c = claims.data;
    const email =
      ((c.email ?? c.upn)?.trim().toLowerCase() ?? '') || null;
    return {
      email,
      name:
        (c.name?.trim() ?? '') ||
        (c.preferred_username?.trim() ?? '') ||
        null,
      roles: [...(c.roles ?? []), ...(c.groups ?? [])],
      subject: c.sub,
    };
  };
}

/**
 * Resolves the JWKS from the issuer's discovery document. Dex serves keys at
 * `<issuer>/keys`, but Azure AD uses `<tenant>/discovery/v2.0/keys`.
 */
function discoveredJwks(issuer: string): JWTVerifyGetKey {
  let jwks: null | Promise<JWTVerifyGetKey> = null;
  const discover = async () => {
    const url = `${issuer}/.well-known/openid-configuration`;
    const response = await fetch(url, {
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) {
      throw new Error(
        `OIDC discovery failed: ${url} returned ${response.status}`,
      );
    }
    const { jwks_uri } = z
      .object({ jwks_uri: z.url() })
      .parse(await response.json());
    return remoteJwks(jwks_uri);
  };
  return async (header, token) => {
    jwks ??= discover().catch((error: unknown) => {
      jwks = null;
      throw error;
    });
    return (await jwks)(header, token);
  };
}
