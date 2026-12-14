import type { Role } from '@tools/shared/auth';
import type { FastifyRequest } from 'fastify';

import type { OidcConfig } from '../config';

import { HttpError } from '../http-error';
import { resolveRole } from './roles';
import {
  type Identity,
  InvalidTokenError,
  type TokenVerifier,
} from './token-verifier';

export interface AuthGuards {
  /** A signed-in user with any tools role. */
  requireRole(
    request: FastifyRequest,
  ): Promise<Principal & { role: Role }>;
  /** A signed-in user, with or without a role. */
  requireUser(request: FastifyRequest): Promise<Principal>;
}

export interface Principal {
  identity: Identity;
  role: null | Role;
}

export const unauthorized = () =>
  new HttpError(401, 'Sign in to continue.');
export const forbidden = () =>
  new HttpError(403, 'You do not have access to this tool.');

export function createAuthGuards(deps: {
  oidc: Pick<
    OidcConfig,
    | 'adminRoles'
    | 'defaultRole'
    | 'editorRoles'
    | 'emailAdmins'
    | 'emailEditors'
  >;
  verify: TokenVerifier;
}): AuthGuards {
  const principals = new WeakMap<
    FastifyRequest,
    Promise<Principal>
  >();

  async function resolve(request: FastifyRequest) {
    const match = /^Bearer\s+(\S+)$/i.exec(
      request.headers.authorization ?? '',
    );
    if (!match?.[1]) {
      throw unauthorized();
    }
    let identity: Identity;
    try {
      identity = await deps.verify(match[1]);
    } catch (error) {
      if (error instanceof InvalidTokenError) {
        request.log.info({ reason: error.message }, 'Bad token');
        throw new HttpError(
          401,
          'Your session has expired. Sign in again.',
        );
      }
      throw error;
    }
    return { identity, role: resolveRole(identity, deps.oidc) };
  }

  const requireUser = (request: FastifyRequest) => {
    let cached = principals.get(request);
    if (!cached) {
      cached = resolve(request);
      principals.set(request, cached);
    }
    return cached;
  };

  return {
    async requireRole(request) {
      const principal = await requireUser(request);
      if (!principal.role) {
        throw forbidden();
      }
      return { ...principal, role: principal.role };
    },
    requireUser,
  };
}
