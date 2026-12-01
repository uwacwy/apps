import type { Org } from '@donate/shared/org';

import {
  type Idp,
  type IdpRequestParsed,
  type IdpStatus,
  type IdpTestResult,
  type OidcSettings,
  oidcSettingsSchema,
} from '@donate/shared/idp';
import { eq } from 'drizzle-orm';

import type { Database } from '../db/client';
import type { DexConnectorApi } from '../dex/dex.client';

import { auditLog, orgIdentityProviders } from '../db/schema';
import { badRequest } from '../http-error';
import { type DiscoveryOptions, testIssuer } from './discovery';

export interface IdpService {
  connectorIdFor(orgId: string): Promise<null | string>;
  delete(org: Org, actor: string): Promise<void>;
  get(org: Org): Promise<IdpStatus>;
  /** Public sign-in details (no Dex call). */
  getPublic(orgId: string): Promise<null | {
    connectorId: string;
    displayName: string;
  }>;
  put(
    org: Org,
    request: IdpRequestParsed,
    actor: string,
  ): Promise<Idp>;
  test(org: Org, issuer: string): Promise<IdpTestResult>;
}

type IdpRow = typeof orgIdentityProviders.$inferSelect;

/** Stable Dex connector ID: survives slug and name changes. */
export const connectorIdForOrg = (orgId: string) =>
  `org-${orgId}`;

export function createIdpService(deps: {
  db: Database;
  dex: DexConnectorApi;
  discovery: DiscoveryOptions;
  redirectUri: string;
}): IdpService {
  const { db, dex, redirectUri } = deps;

  async function findRow(orgId: string): Promise<IdpRow | null> {
    const [row] = await db
      .select()
      .from(orgIdentityProviders)
      .where(eq(orgIdentityProviders.orgId, orgId))
      .limit(1);
    return row ?? null;
  }

  function toIdp(row: IdpRow, hasClientSecret: boolean): Idp {
    return {
      connectorId: row.connectorId,
      displayName: row.displayName,
      hasClientSecret,
      lastTest: row.lastTest ?? null,
      redirectUri,
      settings: oidcSettingsSchema.parse(row.settings),
      type: row.type,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async function audit(
    actor: string,
    action: string,
    org: Org,
    details?: Record<string, unknown>,
  ) {
    await db.insert(auditLog).values({
      action,
      actor,
      details,
      entityId: org.id,
      entityType: 'organization',
    });
  }

  return {
    async connectorIdFor(orgId) {
      return (await findRow(orgId))?.connectorId ?? null;
    },

    async delete(org, actor) {
      const row = await findRow(org.id);
      if (!row) return;
      await dex.delete(row.connectorId);
      await db
        .delete(orgIdentityProviders)
        .where(eq(orgIdentityProviders.orgId, org.id));
      await audit(actor, 'org.idp.delete', org, {
        connectorId: row.connectorId,
      });
    },

    async get(org) {
      const row = await findRow(org.id);
      if (!row) return { idp: null, redirectUri };
      const live = await dex.get(row.connectorId);
      return {
        idp: toIdp(row, !!live?.config['clientSecret']),
        redirectUri,
      };
    },

    async getPublic(orgId) {
      const row = await findRow(orgId);
      return row
        ? {
            connectorId: row.connectorId,
            displayName: row.displayName,
          }
        : null;
    },

    async put(org, request, actor) {
      const connectorId = connectorIdForOrg(org.id);
      const existing = await dex.get(connectorId);
      const secret =
        request.clientSecret ??
        (typeof existing?.config['clientSecret'] === 'string'
          ? existing.config['clientSecret']
          : null);
      if (!secret) {
        throw badRequest('A client secret is required.');
      }
      const connector = {
        config: toDexOidcConfig(
          request.settings,
          secret,
          redirectUri,
        ),
        id: connectorId,
        name: request.displayName,
        type: request.type,
      };
      if (existing) {
        await dex.update(connector);
      } else {
        await dex.create(connector);
      }

      const previous = await findRow(org.id);
      const values = {
        connectorId,
        displayName: request.displayName,
        // A new issuer invalidates the previous test result.
        lastTest:
          previous &&
          oidcSettingsSchema.parse(previous.settings).issuer ===
            request.settings.issuer
            ? previous.lastTest
            : null,
        orgId: org.id,
        settings: request.settings,
        type: request.type,
      };
      let row: IdpRow | undefined;
      try {
        [row] = await db
          .insert(orgIdentityProviders)
          .values(values)
          .onConflictDoUpdate({
            set: { ...values, updatedAt: new Date() },
            target: orgIdentityProviders.orgId,
          })
          .returning();
      } catch (error) {
        if (!existing) {
          await dex.delete(connectorId).catch(() => undefined);
        }
        throw error;
      }
      if (!row) throw new Error('IdP upsert returned no row');
      await audit(actor, 'org.idp.put', org, {
        clientSecretChanged: request.clientSecret !== null,
        connectorId,
        issuer: request.settings.issuer,
      });
      return toIdp(row, true);
    },

    async test(org, issuer) {
      const result = await testIssuer(issuer, deps.discovery);
      const row = await findRow(org.id);
      if (
        row &&
        oidcSettingsSchema.parse(row.settings).issuer ===
          issuer.replace(/\/+$/, '')
      ) {
        await db
          .update(orgIdentityProviders)
          .set({ lastTest: result })
          .where(eq(orgIdentityProviders.orgId, org.id));
      }
      return result;
    },
  };
}

/** Dex OIDC connector configuration (see dexidp.io/docs/connectors/oidc). */
export function toDexOidcConfig(
  settings: OidcSettings,
  clientSecret: string,
  redirectUri: string,
): Record<string, unknown> {
  const claimMapping = Object.fromEntries(
    Object.entries({
      email: settings.claimMapping.email,
      groups: settings.claimMapping.groups,
      preferred_username:
        settings.claimMapping.preferredUsername,
    }).filter(([, v]) => v),
  );
  return {
    clientID: settings.clientId,
    clientSecret,
    getUserInfo: settings.getUserInfo,
    insecureSkipEmailVerified:
      settings.insecureSkipEmailVerified,
    issuer: settings.issuer,
    redirectURI: redirectUri,
    scopes: settings.scopes,
    ...(Object.keys(claimMapping).length > 0 && {
      claimMapping,
    }),
    ...(settings.userIdKey && { userIDKey: settings.userIdKey }),
    ...(settings.userNameKey && {
      userNameKey: settings.userNameKey,
    }),
  };
}
