import type {
  AdminInvite,
  AdminList,
} from '@donate/shared/admin';
import type {
  AdminRole,
  Me,
  Membership,
} from '@donate/shared/auth';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

import { and, eq, isNull, sql } from 'drizzle-orm';

import type { Database } from '../db/client';
import type { Identity } from './token-verifier';

import {
  adminInvites,
  adminMemberships,
  auditLog,
  organizations,
  orgIdentityProviders,
  users,
} from '../db/schema';
import { conflict, notFound } from '../http-error';

export interface Access {
  orgIds: ReadonlySet<string>;
  platformAdmin: boolean;
}

export interface AccessService {
  audit(
    actor: string,
    action: string,
    orgId: Scope,
    details: Record<string, unknown>,
  ): Promise<void>;
  getAccess(userId: string): Promise<Access>;
  invite(
    orgId: Scope,
    email: string,
    actor: string,
  ): Promise<AdminInvite>;
  listAdmins(orgId: Scope): Promise<AdminList>;
  removeMember(
    orgId: Scope,
    membershipId: string,
    actor: string,
  ): Promise<void>;
  /** Finds the user for a verified token (creating it if new). */
  resolveUser(identity: Identity): Promise<UserRow>;
  revokeInvite(
    orgId: Scope,
    inviteId: string,
    actor: string,
  ): Promise<void>;
  /**
   * Called after each sign-in (`GET /api/me`): refreshes the profile,
   * applies the platform-admin allowlist and claims pending invites.
   */
  signIn(identity: Identity): Promise<Me>;
}

export type UserRow = typeof users.$inferSelect;

/** Null `orgId` means platform administrators. */
type Scope = null | string;

const roleFor = (orgId: Scope): AdminRole =>
  orgId === null ? 'platform_admin' : 'org_admin';

const orgMatch = (
  table: { orgId: AnyPgColumn },
  orgId: Scope,
) =>
  orgId === null ? isNull(table.orgId) : eq(table.orgId, orgId);

export function createAccessService(deps: {
  db: Database;
  platformConnectorIds: readonly string[];
  platformEmails: readonly string[];
}): AccessService {
  const { db } = deps;
  const platformConnectors = new Set(deps.platformConnectorIds);
  const platformEmails = new Set(deps.platformEmails);

  async function audit(
    actor: string,
    action: string,
    entityId: null | string,
    details: Record<string, unknown>,
  ) {
    await db.insert(auditLog).values({
      action,
      actor,
      details,
      entityId,
      entityType: entityId ? 'organization' : 'platform',
    });
  }

  async function resolveUser(identity: Identity) {
    const [existing] = await db
      .select()
      .from(users)
      .where(
        and(
          eq(users.connectorId, identity.connectorId),
          eq(users.subject, identity.subject),
        ),
      )
      .limit(1);
    if (existing) return existing;
    const [row] = await db
      .insert(users)
      .values({
        connectorId: identity.connectorId,
        email: identity.email,
        name: identity.name,
        subject: identity.subject,
      })
      .onConflictDoUpdate({
        set: { email: identity.email, name: identity.name },
        target: [users.connectorId, users.subject],
      })
      .returning();
    if (!row) throw new Error('User upsert returned no row');
    return row;
  }

  async function grant(
    userId: string,
    orgId: Scope,
  ): Promise<void> {
    await db
      .insert(adminMemberships)
      .values({ orgId, role: roleFor(orgId), userId })
      .onConflictDoNothing();
  }

  async function memberships(
    userId: string,
  ): Promise<Membership[]> {
    const rows = await db
      .select({
        orgId: organizations.id,
        orgName: organizations.name,
        orgSlug: organizations.slug,
        role: adminMemberships.role,
      })
      .from(adminMemberships)
      .leftJoin(
        organizations,
        eq(organizations.id, adminMemberships.orgId),
      )
      .where(eq(adminMemberships.userId, userId))
      .orderBy(organizations.name);
    return rows.map((r) => ({
      org:
        r.orgId && r.orgName && r.orgSlug
          ? { id: r.orgId, name: r.orgName, slug: r.orgSlug }
          : null,
      role: r.role,
    }));
  }

  /** Invites are only claimed through trusted connectors. */
  async function mayClaim(
    identity: Identity,
    orgId: Scope,
  ): Promise<boolean> {
    if (platformConnectors.has(identity.connectorId)) {
      return true;
    }
    if (orgId === null) return false;
    const [idp] = await db
      .select({ connectorId: orgIdentityProviders.connectorId })
      .from(orgIdentityProviders)
      .where(eq(orgIdentityProviders.orgId, orgId))
      .limit(1);
    return idp?.connectorId === identity.connectorId;
  }

  async function ensureNotLastPlatformAdmin(
    membershipId: string,
  ) {
    const [count] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(adminMemberships)
      .where(eq(adminMemberships.role, 'platform_admin'));
    const [target] = await db
      .select({ role: adminMemberships.role })
      .from(adminMemberships)
      .where(eq(adminMemberships.id, membershipId));
    if (
      target?.role === 'platform_admin' &&
      (count?.n ?? 0) <= 1
    ) {
      throw conflict(
        'The last platform administrator cannot be removed.',
      );
    }
  }

  return {
    audit,

    async getAccess(userId) {
      const rows = await db
        .select({
          orgId: adminMemberships.orgId,
          role: adminMemberships.role,
        })
        .from(adminMemberships)
        .where(eq(adminMemberships.userId, userId));
      return {
        orgIds: new Set(
          rows.flatMap((r) =>
            r.role === 'org_admin' && r.orgId ? [r.orgId] : [],
          ),
        ),
        platformAdmin: rows.some(
          (r) => r.role === 'platform_admin',
        ),
      };
    },

    async invite(orgId, email, actor) {
      const address = email.trim().toLowerCase();
      const [existing] = await db
        .select({ id: adminMemberships.id })
        .from(adminMemberships)
        .innerJoin(users, eq(users.id, adminMemberships.userId))
        .where(
          and(
            orgMatch(adminMemberships, orgId),
            eq(adminMemberships.role, roleFor(orgId)),
            sql`lower(${users.email}) = ${address}`,
          ),
        )
        .limit(1);
      if (existing) {
        throw conflict(
          'This person is already an administrator.',
        );
      }
      const [row] = await db
        .insert(adminInvites)
        .values({
          email: address,
          invitedBy: actor,
          orgId,
          role: roleFor(orgId),
        })
        .onConflictDoNothing()
        .returning();
      if (!row) {
        throw conflict('This person has already been invited.');
      }
      await audit(actor, 'admin.invite', orgId, {
        email: address,
        role: row.role,
      });
      return {
        createdAt: row.createdAt.toISOString(),
        email: row.email,
        id: row.id,
      };
    },

    async listAdmins(orgId) {
      const role = roleFor(orgId);
      const members = await db
        .select({
          connectorId: users.connectorId,
          createdAt: adminMemberships.createdAt,
          email: users.email,
          id: adminMemberships.id,
          name: users.name,
          userId: users.id,
        })
        .from(adminMemberships)
        .innerJoin(users, eq(users.id, adminMemberships.userId))
        .where(
          and(
            orgMatch(adminMemberships, orgId),
            eq(adminMemberships.role, role),
          ),
        )
        .orderBy(users.email);
      const invites = await db
        .select()
        .from(adminInvites)
        .where(
          and(
            orgMatch(adminInvites, orgId),
            eq(adminInvites.role, role),
          ),
        )
        .orderBy(adminInvites.email);
      return {
        invites: invites.map((i) => ({
          createdAt: i.createdAt.toISOString(),
          email: i.email,
          id: i.id,
        })),
        members: members.map((m) => ({
          ...m,
          createdAt: m.createdAt.toISOString(),
        })),
      };
    },

    async removeMember(orgId, membershipId, actor) {
      if (orgId === null) {
        await ensureNotLastPlatformAdmin(membershipId);
      }
      const [row] = await db
        .delete(adminMemberships)
        .where(
          and(
            eq(adminMemberships.id, membershipId),
            orgMatch(adminMemberships, orgId),
            eq(adminMemberships.role, roleFor(orgId)),
          ),
        )
        .returning();
      if (!row) throw notFound('Administrator');
      await audit(actor, 'admin.remove', orgId, {
        userId: row.userId,
      });
    },

    resolveUser,

    async revokeInvite(orgId, inviteId, actor) {
      const [row] = await db
        .delete(adminInvites)
        .where(
          and(
            eq(adminInvites.id, inviteId),
            orgMatch(adminInvites, orgId),
          ),
        )
        .returning();
      if (!row) throw notFound('Invitation');
      await audit(actor, 'admin.invite.revoke', orgId, {
        email: row.email,
      });
    },

    async signIn(identity) {
      const user = await resolveUser(identity);
      let current = user;
      if (
        user.email !== identity.email ||
        user.name !== identity.name
      ) {
        const [row] = await db
          .update(users)
          .set({ email: identity.email, name: identity.name })
          .where(eq(users.id, user.id))
          .returning();
        current = row ?? user;
      }
      const actor = `user:${current.id}`;

      if (identity.emailVerified && identity.email) {
        if (
          platformEmails.has(identity.email) &&
          platformConnectors.has(identity.connectorId)
        ) {
          await grant(current.id, null);
        }
        const invites = await db
          .select()
          .from(adminInvites)
          .where(eq(adminInvites.email, identity.email));
        for (const invite of invites) {
          if (!(await mayClaim(identity, invite.orgId)))
            continue;
          await grant(current.id, invite.orgId);
          await db
            .delete(adminInvites)
            .where(eq(adminInvites.id, invite.id));
          await audit(
            actor,
            'admin.invite.claim',
            invite.orgId,
            {
              role: invite.role,
            },
          );
        }
      }

      const list = await memberships(current.id);
      return {
        isPlatformAdmin: list.some(
          (m) => m.role === 'platform_admin',
        ),
        memberships: list,
        user: {
          connectorId: current.connectorId,
          email: current.email,
          id: current.id,
          name: current.name,
        },
      };
    },
  };
}
