import {
  createRemoteJWKSet,
  errors,
  jwtVerify,
  type JWTVerifyGetKey,
} from 'jose';
import * as z from 'zod';

/** A person as asserted by the OIDC broker (Dex). */
export interface Identity {
  /** Dex connector that authenticated the user (org directory). */
  connectorId: string;
  email: null | string;
  emailVerified: boolean;
  name: null | string;
  /** User ID within the connector (upstream `sub` / userIDKey). */
  subject: string;
}

export class InvalidTokenError extends Error {}

const claimsSchema = z.object({
  email: z.string().optional(),
  email_verified: z.boolean().optional(),
  federated_claims: z.object({
    connector_id: z.string().min(1),
    user_id: z.string().min(1),
  }),
  name: z.string().optional(),
  preferred_username: z.string().optional(),
});

export type TokenVerifier = (token: string) => Promise<Identity>;

/**
 * Verifies Dex-issued JWT access tokens (signature, issuer, audience,
 * expiry). Requires the `federated:id` scope so tokens carry the
 * connector that authenticated the user.
 */
export function createTokenVerifier(options: {
  audience: string;
  issuer: string;
  /** Override for tests; defaults to the issuer's `/keys` JWKS. */
  keys?: JWTVerifyGetKey;
}): TokenVerifier {
  const keys =
    options.keys ??
    createRemoteJWKSet(new URL(`${options.issuer}/keys`), {
      cooldownDuration: 30_000,
      timeoutDuration: 5_000,
    });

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
      throw new InvalidTokenError(
        'Token lacks federated claims (request federated:id)',
      );
    }
    const { federated_claims: federated } = claims.data;
    const email =
      (claims.data.email?.trim().toLowerCase() ?? '') || null;
    return {
      connectorId: federated.connector_id,
      email,
      emailVerified:
        email !== null && !!claims.data.email_verified,
      name:
        (claims.data.name?.trim() ?? '') ||
        (claims.data.preferred_username?.trim() ?? '') ||
        null,
      subject: federated.user_id,
    };
  };
}
