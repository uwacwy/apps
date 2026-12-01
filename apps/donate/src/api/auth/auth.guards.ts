import type { Org } from '@donate/shared/org';
import type { FastifyRequest } from 'fastify';

import { timingSafeEqual } from 'node:crypto';

import type { IdpService } from '../idp/idp.service';
import type { OrgService } from '../orgs/org.service';
import type {
  Access,
  AccessService,
  UserRow,
} from './access.service';

import { HttpError } from '../http-error';
import {
  type Identity,
  InvalidTokenError,
  type TokenVerifier,
} from './token-verifier';

export interface AuthGuards {
  /** Access of the current principal (cached per request). */
  access(request: FastifyRequest): Promise<Access>;
  /** Any administrator (platform or organization). */
  requireAdmin(request: FastifyRequest): Promise<Principal>;
  /** A signed-in employee of the organization's directory. */
  requireEmployee(
    request: FastifyRequest,
    slug: string,
  ): Promise<{ identity: Identity; org: Org }>;
  /** Platform admins, or org admins of this organization. */
  requireOrgAdmin(
    request: FastifyRequest,
    slug: string,
  ): Promise<{ org: Org; principal: Principal }>;
  requirePlatformAdmin(
    request: FastifyRequest,
  ): Promise<Principal>;
  /** A signed-in user (OIDC token only). */
  requireUser(
    request: FastifyRequest,
  ): Promise<Extract<Principal, { kind: 'user' }>>;
}

export type Principal =
  | {
      /** Audit actor. */
      actor: string;
      identity: Identity;
      kind: 'user';
      user: UserRow;
    }
  | { actor: 'admin-dev-token'; kind: 'dev-token' };

export const unauthorized = () =>
  new HttpError(401, 'Sign in to continue.');
export const forbidden = () =>
  new HttpError(403, 'You do not have access to this resource.');

export function createAuthGuards(deps: {
  access: AccessService;
  /** Non-production fallback credential (platform admin). */
  devToken: string | undefined;
  idp: Pick<IdpService, 'connectorIdFor'>;
  orgs: Pick<OrgService, 'get'>;
  verify: TokenVerifier;
}): AuthGuards {
  const principals = new WeakMap<
    FastifyRequest,
    Promise<null | Principal>
  >();
  const accesses = new WeakMap<
    FastifyRequest,
    Promise<Access>
  >();

  async function resolve(
    request: FastifyRequest,
  ): Promise<null | Principal> {
    const token = bearer(request);
    if (!token) return null;
    if (deps.devToken && equals(deps.devToken, token)) {
      return { actor: 'admin-dev-token', kind: 'dev-token' };
    }
    let identity: Identity;
    try {
      identity = await deps.verify(token);
    } catch (error) {
      if (error instanceof InvalidTokenError) {
        request.log.debug(
          { reason: error.message },
          'Bad token',
        );
        throw new HttpError(
          401,
          'Your session has expired. Sign in again.',
        );
      }
      throw error;
    }
    const user = await deps.access.resolveUser(identity);
    return {
      actor: `user:${user.id}`,
      identity,
      kind: 'user',
      user,
    };
  }

  function principal(request: FastifyRequest) {
    let cached = principals.get(request);
    if (!cached) {
      cached = resolve(request);
      principals.set(request, cached);
    }
    return cached;
  }

  async function signedIn(request: FastifyRequest) {
    const p = await principal(request);
    if (!p) throw unauthorized();
    return p;
  }

  const guards: AuthGuards = {
    access(request) {
      let cached = accesses.get(request);
      if (!cached) {
        cached = signedIn(request).then((p) =>
          p.kind === 'dev-token'
            ? { orgIds: new Set<string>(), platformAdmin: true }
            : deps.access.getAccess(p.user.id),
        );
        accesses.set(request, cached);
      }
      return cached;
    },

    async requireAdmin(request) {
      const p = await signedIn(request);
      const access = await guards.access(request);
      if (!access.platformAdmin && access.orgIds.size === 0) {
        throw forbidden();
      }
      return p;
    },

    async requireEmployee(request, slug) {
      const p = await signedIn(request);
      const org = await deps.orgs.get(slug);
      if (p.kind !== 'user' || org.status === 'archived') {
        throw forbidden();
      }
      const connectorId = await deps.idp.connectorIdFor(org.id);
      if (
        !connectorId ||
        connectorId !== p.identity.connectorId
      ) {
        throw forbidden();
      }
      return { identity: p.identity, org };
    },

    async requireOrgAdmin(request, slug) {
      const p = await signedIn(request);
      const access = await guards.access(request);
      if (!access.platformAdmin && access.orgIds.size === 0) {
        throw forbidden();
      }
      const org = await deps.orgs.get(slug);
      if (!access.platformAdmin && !access.orgIds.has(org.id)) {
        throw forbidden();
      }
      return { org, principal: p };
    },

    async requirePlatformAdmin(request) {
      const p = await signedIn(request);
      if (!(await guards.access(request)).platformAdmin) {
        throw forbidden();
      }
      return p;
    },

    async requireUser(request) {
      const p = await signedIn(request);
      if (p.kind !== 'user') throw forbidden();
      return p;
    },
  };
  return guards;
}

function bearer(request: FastifyRequest): null | string {
  const header = request.headers.authorization ?? '';
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  return match?.[1] ?? null;
}

function equals(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
