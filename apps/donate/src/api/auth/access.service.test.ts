import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';

import type { Database } from '../db/client';
import type { Identity } from './token-verifier';

import * as schema from '../db/schema';
import { HttpError } from '../http-error';
import {
  type AccessService,
  createAccessService,
} from './access.service';

const migrationsFolder = fileURLToPath(
  new URL('../../../drizzle', import.meta.url),
);

const PLATFORM_CONNECTOR = 'local';

function identity(overrides: Partial<Identity> = {}): Identity {
  return {
    connectorId: 'org-uwyo',
    email: 'jane.doe@example.edu',
    emailVerified: true,
    name: 'Jane Doe',
    subject: 'jane',
    ...overrides,
  };
}

describe('AccessService', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;
  let access: AccessService;
  let orgId: string;
  let otherOrgId: string;

  beforeAll(async () => {
    client = new PGlite();
    db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder });
    access = createAccessService({
      db: db as unknown as Database,
      platformConnectorIds: [PLATFORM_CONNECTOR],
      platformEmails: ['admin@example.org'],
    });
  });

  afterAll(async () => {
    await client.close();
  });

  beforeEach(async () => {
    await db.delete(schema.adminInvites);
    await db.delete(schema.adminMemberships);
    await db.delete(schema.users);
    await db.delete(schema.organizations);
    const [org, other] = await db
      .insert(schema.organizations)
      .values([
        { name: 'University of Wyoming', slug: 'uwyo' },
        { name: 'Other', slug: 'other' },
      ])
      .returning();
    orgId = org?.id ?? '';
    otherOrgId = other?.id ?? '';
    await db.insert(schema.orgIdentityProviders).values({
      connectorId: 'org-uwyo',
      displayName: 'UW Login',
      orgId,
      settings: {},
      type: 'oidc',
    });
  });

  const actor = 'test';

  it('creates users once and refreshes their profile', async () => {
    const first = await access.signIn(identity());
    const again = await access.signIn(
      identity({ name: 'Jane Q. Doe' }),
    );
    expect(again.user.id).toBe(first.user.id);
    expect(again.user.name).toBe('Jane Q. Doe');
    expect(await db.select().from(schema.users)).toHaveLength(1);
  });

  it('grants platform admin only for allowlisted email on a platform connector', async () => {
    const platform = await access.signIn(
      identity({
        connectorId: PLATFORM_CONNECTOR,
        email: 'admin@example.org',
        subject: 'admin',
      }),
    );
    expect(platform.isPlatformAdmin).toBe(true);

    const spoofed = await access.signIn(
      identity({ email: 'admin@example.org', subject: 'spoof' }),
    );
    expect(spoofed.isPlatformAdmin).toBe(false);

    const unverified = await access.signIn(
      identity({
        connectorId: PLATFORM_CONNECTOR,
        email: 'admin@example.org',
        emailVerified: false,
        subject: 'unverified',
      }),
    );
    expect(unverified.isPlatformAdmin).toBe(false);
  });

  it("claims an org invite through the org's own connector", async () => {
    await access.invite(orgId, ' Jane.Doe@Example.edu ', actor);
    const me = await access.signIn(identity());
    expect(me.memberships).toEqual([
      {
        org: {
          id: orgId,
          name: 'University of Wyoming',
          slug: 'uwyo',
        },
        role: 'org_admin',
      },
    ]);
    const { invites, members } = await access.listAdmins(orgId);
    expect(invites).toEqual([]);
    expect(members.map((m) => m.email)).toEqual([
      'jane.doe@example.edu',
    ]);
    const granted = await access.getAccess(me.user.id);
    expect([...granted.orgIds]).toEqual([orgId]);
    expect(granted.platformAdmin).toBe(false);
  });

  it('does not let another directory claim an org invite', async () => {
    await access.invite(
      otherOrgId,
      'jane.doe@example.edu',
      actor,
    );
    const me = await access.signIn(identity());
    expect(me.memberships).toEqual([]);
    expect(
      (await access.listAdmins(otherOrgId)).invites,
    ).toHaveLength(1);
  });

  it('does not claim invites for unverified email', async () => {
    await access.invite(orgId, 'jane.doe@example.edu', actor);
    const me = await access.signIn(
      identity({ emailVerified: false }),
    );
    expect(me.memberships).toEqual([]);
  });

  it('claims platform invites only through platform connectors', async () => {
    await access.invite(null, 'jane.doe@example.edu', actor);
    const viaOrg = await access.signIn(identity());
    expect(viaOrg.isPlatformAdmin).toBe(false);
    const viaPlatform = await access.signIn(
      identity({
        connectorId: PLATFORM_CONNECTOR,
        subject: 'p',
      }),
    );
    expect(viaPlatform.isPlatformAdmin).toBe(true);
  });

  it('rejects duplicate invites and existing admins', async () => {
    await access.invite(orgId, 'jane.doe@example.edu', actor);
    await expect(
      access.invite(orgId, 'JANE.DOE@example.edu', actor),
    ).rejects.toMatchObject({ statusCode: 409 });
    await access.signIn(identity());
    await expect(
      access.invite(orgId, 'jane.doe@example.edu', actor),
    ).rejects.toBeInstanceOf(HttpError);
  });

  it('scopes removal and revocation to the given org', async () => {
    const invite = await access.invite(
      orgId,
      'someone@example.edu',
      actor,
    );
    await expect(
      access.revokeInvite(otherOrgId, invite.id, actor),
    ).rejects.toMatchObject({ statusCode: 404 });
    await access.revokeInvite(orgId, invite.id, actor);

    await access.invite(orgId, 'jane.doe@example.edu', actor);
    await access.signIn(identity());
    const [member] = (await access.listAdmins(orgId)).members;
    await expect(
      access.removeMember(otherOrgId, member?.id ?? '', actor),
    ).rejects.toMatchObject({ statusCode: 404 });
    await access.removeMember(orgId, member?.id ?? '', actor);
    expect((await access.listAdmins(orgId)).members).toEqual([]);

    const actions = await db
      .select({ action: schema.auditLog.action })
      .from(schema.auditLog)
      .where(eq(schema.auditLog.entityId, orgId));
    expect(actions.map((a) => a.action)).toEqual(
      expect.arrayContaining([
        'admin.invite',
        'admin.invite.revoke',
        'admin.invite.claim',
        'admin.remove',
      ]),
    );
  });

  it('refuses to remove the last platform admin', async () => {
    await access.signIn(
      identity({
        connectorId: PLATFORM_CONNECTOR,
        email: 'admin@example.org',
        subject: 'admin',
      }),
    );
    const [member] = (await access.listAdmins(null)).members;
    await expect(
      access.removeMember(null, member?.id ?? '', actor),
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});
