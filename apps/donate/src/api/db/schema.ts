import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const orgStatus = pgEnum('org_status', [
  'draft',
  'published',
  'archived',
]);

export const organizations = pgTable(
  'organizations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    logoAlt: text('logo_alt'),
    /** The logo spells out the name, so the page heading is hidden. */
    logoIncludesName: boolean('logo_includes_name')
      .notNull()
      .default(false),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    status: orgStatus('status').notNull().default('draft'),
    ...timestamps,
  },
  (t) => [uniqueIndex('organizations_slug_key').on(t.slug)],
);

/** Localizable public copy; one row per organization and locale. */
export const orgContent = pgTable(
  'org_content',
  {
    appealHtml: text('appeal_html').notNull().default(''),
    appealMarkdown: text('appeal_markdown')
      .notNull()
      .default(''),
    locale: text('locale').notNull(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, {
        onDelete: 'cascade',
      }),
    seoDescription: text('seo_description'),
    seoTitle: text('seo_title'),
    signInLabel: text('sign_in_label'),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.orgId, t.locale] })],
);

/** Campaign/enrollment settings (used from Phase 3). */
export const orgSettings = pgTable('org_settings', {
  campaignYear: integer('campaign_year'),
  consentMarkdown: text('consent_markdown'),
  designations: jsonb('designations')
    .$type<{ id: string; label: string }[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  employeeIdClaim: text('employee_id_claim'),
  maxCentsPerPeriod: integer('max_cents_per_period'),
  minCentsPerPeriod: integer('min_cents_per_period'),
  orgId: uuid('org_id')
    .primaryKey()
    .references(() => organizations.id, { onDelete: 'cascade' }),
  ...timestamps,
});

/** Identities as asserted by the OIDC broker (Phase 2). */
export const users = pgTable(
  'users',
  {
    connectorId: text('connector_id').notNull(),
    email: text('email'),
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name'),
    subject: text('subject').notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('users_connector_subject_key').on(
      t.connectorId,
      t.subject,
    ),
  ],
);

export const adminRole = pgEnum('admin_role', [
  'platform_admin',
  'org_admin',
]);

export const adminMemberships = pgTable(
  'admin_memberships',
  {
    createdAt: timestamps.createdAt,
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id').references(() => organizations.id, {
      onDelete: 'cascade',
    }),
    role: adminRole('role').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (t) => [
    index('admin_memberships_user_idx').on(t.userId),
    unique('admin_memberships_user_role_org_key')
      .on(t.userId, t.role, t.orgId)
      .nullsNotDistinct(),
  ],
);

/** Pending administrator access, claimed on first verified sign-in. */
export const adminInvites = pgTable(
  'admin_invites',
  {
    createdAt: timestamps.createdAt,
    /** Lower-case email address. */
    email: text('email').notNull(),
    id: uuid('id').primaryKey().defaultRandom(),
    invitedBy: text('invited_by').notNull(),
    orgId: uuid('org_id').references(() => organizations.id, {
      onDelete: 'cascade',
    }),
    role: adminRole('role').notNull(),
  },
  (t) => [
    unique('admin_invites_email_role_org_key')
      .on(t.email, t.role, t.orgId)
      .nullsNotDistinct(),
  ],
);

/**
 * An organization's sign-in connector. The running configuration
 * (including the client secret) lives in Dex; this row mirrors the
 * non-secret settings for the admin UI.
 */
export const orgIdentityProviders = pgTable(
  'org_identity_providers',
  {
    connectorId: text('connector_id').notNull(),
    displayName: text('display_name').notNull(),
    lastTest: jsonb('last_test').$type<{
      at: string;
      details: null | {
        authorizationEndpoint: null | string;
        issuer: null | string;
        scopesSupported: string[];
      };
      message: string;
      ok: boolean;
    }>(),
    orgId: uuid('org_id')
      .primaryKey()
      .references(() => organizations.id, {
        onDelete: 'cascade',
      }),
    settings: jsonb('settings')
      .$type<Record<string, unknown>>()
      .notNull(),
    type: text('type').$type<'oidc'>().notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('org_identity_providers_connector_key').on(
      t.connectorId,
    ),
  ],
);

export const auditLog = pgTable(
  'audit_log',
  {
    action: text('action').notNull(),
    actor: text('actor').notNull(),
    at: timestamp('at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    details: jsonb('details').$type<Record<string, unknown>>(),
    entityId: text('entity_id'),
    entityType: text('entity_type').notNull(),
    id: uuid('id').primaryKey().defaultRandom(),
  },
  (t) => [
    index('audit_log_entity_idx').on(t.entityType, t.entityId),
  ],
);
