import type { Org } from '@donate/shared/org';
import type { FastifyRequest } from 'fastify';

import { describe, expect, it, vi } from 'vitest';

import type {
  Access,
  AccessService,
  UserRow,
} from './access.service';

import { createAuthGuards } from './auth.guards';
import {
  type Identity,
  InvalidTokenError,
} from './token-verifier';

const ORG_ID = '00000000-0000-4000-8000-000000000001';

const tokens: Record<string, Identity> = {
  employee: {
    connectorId: 'org-uwyo',
    email: 'john@example.edu',
    emailVerified: true,
    name: null,
    subject: 'john',
  },
  other: {
    connectorId: 'org-other',
    email: 'x@example.com',
    emailVerified: true,
    name: null,
    subject: 'x',
  },
};

const grants: Record<string, Access> = {
  employee: { orgIds: new Set(), platformAdmin: false },
  orgAdmin: { orgIds: new Set([ORG_ID]), platformAdmin: false },
  other: {
    orgIds: new Set(['someone-else']),
    platformAdmin: false,
  },
  platform: { orgIds: new Set(), platformAdmin: true },
};

function request(token?: string): FastifyRequest {
  return {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    log: { debug: vi.fn() },
  } as unknown as FastifyRequest;
}

function setup(
  options: {
    archived?: boolean;
    connectorId?: null | string;
  } = {},
) {
  const verify = vi.fn((token: string) => {
    const [name] = token.split(':');
    const identity = tokens[name ?? ''] ?? tokens['employee'];
    if (token === 'expired' || !identity) {
      return Promise.reject(new InvalidTokenError('expired'));
    }
    return Promise.resolve({ ...identity, subject: token });
  });
  const getAccess = vi.fn((userId: string) =>
    Promise.resolve(
      grants[userId.split(':')[1] ?? ''] ?? grants['employee'],
    ),
  );
  const access = {
    getAccess,
    resolveUser: vi.fn((identity: Identity) =>
      Promise.resolve({ id: identity.subject } as UserRow),
    ),
  } as unknown as AccessService;
  const org = {
    id: ORG_ID,
    slug: 'uwyo',
    status: options.archived ? 'archived' : 'published',
  } as Org;
  const guards = createAuthGuards({
    access,
    devToken: 'dev-secret',
    idp: {
      connectorIdFor: () =>
        Promise.resolve(
          options.connectorId === undefined
            ? 'org-uwyo'
            : options.connectorId,
        ),
    },
    orgs: { get: () => Promise.resolve(org) },
    verify,
  });
  return { getAccess, guards, verify };
}

describe('auth guards', () => {
  it('requires a bearer token', async () => {
    const { guards } = setup();
    await expect(
      guards.requireUser(request()),
    ).rejects.toMatchObject({ statusCode: 401 });
    await expect(
      guards.requireUser({
        ...request(),
        headers: { authorization: 'Basic abc' },
      }),
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it('maps invalid tokens to 401', async () => {
    const { guards } = setup();
    await expect(
      guards.requireUser(request('expired')),
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it('resolves the principal once per request', async () => {
    const { getAccess, guards, verify } = setup();
    const req = request('employee:platform');
    await guards.requirePlatformAdmin(req);
    await guards.requireAdmin(req);
    await guards.requireOrgAdmin(req, 'uwyo');
    expect(verify).toHaveBeenCalledTimes(1);
    expect(getAccess).toHaveBeenCalledTimes(1);
  });

  it('treats the dev token as a platform admin but not a user', async () => {
    const { guards, verify } = setup();
    const req = request('dev-secret');
    await expect(
      guards.requirePlatformAdmin(req),
    ).resolves.toEqual({
      actor: 'admin-dev-token',
      kind: 'dev-token',
    });
    await expect(guards.requireUser(req)).rejects.toMatchObject({
      statusCode: 403,
    });
    expect(verify).not.toHaveBeenCalled();
  });

  it.each([
    ['employee:platform', 'platform', true],
    ['employee:orgAdmin', 'orgAdmin', true],
    ['employee:other', 'other org admin', false],
    ['employee:employee', 'employee', false],
  ])('org admin access for %s (%s)', async (token, _, ok) => {
    const { guards } = setup();
    const result = guards.requireOrgAdmin(
      request(token),
      'uwyo',
    );
    if (ok) {
      await expect(result).resolves.toMatchObject({
        org: { id: ORG_ID },
      });
    } else {
      await expect(result).rejects.toMatchObject({
        statusCode: 403,
      });
    }
  });

  it('allows any admin through requireAdmin but not employees', async () => {
    const { guards } = setup();
    await expect(
      guards.requireAdmin(request('employee:other')),
    ).resolves.toMatchObject({ kind: 'user' });
    await expect(
      guards.requireAdmin(request('employee:employee')),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      guards.requirePlatformAdmin(request('employee:orgAdmin')),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("admits employees from the org's own directory only", async () => {
    const { guards } = setup();
    await expect(
      guards.requireEmployee(request('employee:1'), 'uwyo'),
    ).resolves.toMatchObject({
      identity: { connectorId: 'org-uwyo' },
    });
    await expect(
      guards.requireEmployee(request('other:1'), 'uwyo'),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      guards.requireEmployee(request('dev-secret'), 'uwyo'),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it('rejects employees of archived or unconfigured orgs', async () => {
    await expect(
      setup({ archived: true }).guards.requireEmployee(
        request('employee:1'),
        'uwyo',
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      setup({ connectorId: null }).guards.requireEmployee(
        request('employee:1'),
        'uwyo',
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});
