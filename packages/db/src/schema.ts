import {
  char,
  datetime,
  index,
  json,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';

export const systemRoles = ['admin', 'qa', 'member'] as const;
export type SystemRole = (typeof systemRoles)[number];

export const userStatuses = ['active', 'locked'] as const;
export type UserStatus = (typeof userStatuses)[number];

export const users = mysqlTable(
  'users',
  {
    id: char('id', { length: 36 }).primaryKey(),
    email: varchar('email', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 120 }).notNull(),
    systemRole: mysqlEnum('system_role', systemRoles).notNull().default('member'),
    status: mysqlEnum('status', userStatuses).notNull().default('active'),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 }).notNull(),
    lastLoginAt: datetime('last_login_at', { mode: 'date', fsp: 3 }),
  },
  (table) => [uniqueIndex('users_email_unique').on(table.email)],
);

export const userIdentities = mysqlTable(
  'user_identities',
  {
    id: char('id', { length: 36 }).primaryKey(),
    userId: char('user_id', { length: 36 })
      .notNull()
      .references(() => users.id),
    provider: varchar('provider', { length: 16 }).notNull(),
    issuer: varchar('issuer', { length: 255 }).notNull(),
    subject: varchar('subject', { length: 255 }).notNull(),
    emailAtLink: varchar('email_at_link', { length: 255 }).notNull(),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    uniqueIndex('user_identities_provider_issuer_subject_unique').on(
      table.provider,
      table.issuer,
      table.subject,
    ),
    uniqueIndex('user_identities_user_provider_unique').on(table.userId, table.provider),
  ],
);

export const sessions = mysqlTable(
  'sessions',
  {
    id: char('id', { length: 36 }).primaryKey(),
    userId: char('user_id', { length: 36 })
      .notNull()
      .references(() => users.id),
    tokenHash: char('token_hash', { length: 64 }).notNull(),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
    expiresAt: datetime('expires_at', { mode: 'date', fsp: 3 }).notNull(),
    revokedAt: datetime('revoked_at', { mode: 'date', fsp: 3 }),
    lastSeenAt: datetime('last_seen_at', { mode: 'date', fsp: 3 }),
    userAgent: varchar('user_agent', { length: 512 }),
  },
  (table) => [
    uniqueIndex('sessions_token_hash_unique').on(table.tokenHash),
    index('sessions_user_id_idx').on(table.userId),
    index('sessions_expires_at_idx').on(table.expiresAt),
  ],
);

export const authTransactions = mysqlTable(
  'auth_transactions',
  {
    id: char('id', { length: 36 }).primaryKey(),
    stateHash: char('state_hash', { length: 64 }).notNull(),
    nonce: varchar('nonce', { length: 128 }).notNull(),
    codeVerifier: varchar('code_verifier', { length: 128 }).notNull(),
    returnTo: varchar('return_to', { length: 512 }).notNull().default('/'),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
    expiresAt: datetime('expires_at', { mode: 'date', fsp: 3 }).notNull(),
    consumedAt: datetime('consumed_at', { mode: 'date', fsp: 3 }),
  },
  (table) => [
    uniqueIndex('auth_transactions_state_hash_unique').on(table.stateHash),
    index('auth_transactions_expires_at_idx').on(table.expiresAt),
  ],
);

export const auditEvents = mysqlTable(
  'audit_events',
  {
    id: char('id', { length: 36 }).primaryKey(),
    actorUserId: char('actor_user_id', { length: 36 }),
    action: varchar('action', { length: 100 }).notNull(),
    targetType: varchar('target_type', { length: 64 }).notNull(),
    targetId: varchar('target_id', { length: 64 }).notNull(),
    metadataJson: json('metadata_json').$type<Record<string, unknown>>(),
    requestId: varchar('request_id', { length: 64 }),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    index('audit_events_actor_idx').on(table.actorUserId),
    index('audit_events_action_idx').on(table.action),
    index('audit_events_created_at_idx').on(table.createdAt),
  ],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type UserIdentity = typeof userIdentities.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type AuthTransaction = typeof authTransactions.$inferSelect;
