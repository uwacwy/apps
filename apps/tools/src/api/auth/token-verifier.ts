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

/**
 * Verifies OIDC JWT access tokens (signature, issuer, audience,
 * expiry). Works with Dex (dev) and Azure AD (production).
 */
export function createTokenVerifier(options: {
  audience: string;
  issuer: string;
  jwksUrl?: string;
  /** Override for tests; defaults to the remote JWKS. */
  keys?: JWTVerifyGetKey;
}): TokenVerifier {
  const keys =
    options.keys ??
    createRemoteJWKSet(
      new URL(options.jwksUrl ?? `${options.issuer}/keys`),
      { cooldownDuration: 30_000, timeoutDuration: 5_000 },
    );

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
        throw new InvalidTokenError(error.code, {
          cause: error,
        });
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
