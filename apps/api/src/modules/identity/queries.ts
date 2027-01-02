import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import {
  accessRequests,
  authTransactions,
  sessions,
  userIdentities,
  users,
  type AccessRequest,
  type AccessRequestStatus,
  type AuthTransaction,
  type DatabaseExecutor,
  type NewAccessRequest,
  type Session,
  type SystemRole,
  type User,
  type UserIdentity,
} from '@aether/db';

type NewAuthTransaction = typeof authTransactions.$inferInsert;
type NewSession = typeof sessions.$inferInsert;
type NewUserIdentity = typeof userIdentities.$inferInsert;

/** Admin đang hoạt động để báo yêu cầu cấp tài khoản mới. */
export async function listAdminUserIds(db: DatabaseExecutor): Promise<string[]> {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.status, 'active'), eq(users.systemRole, 'admin')));
  return rows.map((row) => row.id);
}

export async function insertAuthTransaction(
  db: DatabaseExecutor,
  values: NewAuthTransaction,
): Promise<void> {
  await db.insert(authTransactions).values(values);
}

export async function consumeAuthTransaction(
  db: DatabaseExecutor,
  stateHash: string,
  now: Date,
): Promise<AuthTransaction | null> {
  const result = await db
    .update(authTransactions)
    .set({ consumedAt: now })
    .where(
      and(
        eq(authTransactions.stateHash, stateHash),
        isNull(authTransactions.consumedAt),
        gt(authTransactions.expiresAt, now),
      ),
    );

  if (result[0].affectedRows !== 1) {
    return null;
  }

  const [transaction] = await db
    .select()
    .from(authTransactions)
    .where(eq(authTransactions.stateHash, stateHash))
    .limit(1);

  return transaction ?? null;
}

export async function insertUser(db: DatabaseExecutor, values: User): Promise<void> {
  await db.insert(users).values(values);
}

export async function findUserByEmail(db: DatabaseExecutor, email: string): Promise<User | null> {
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return user ?? null;
}

export async function findUserById(db: DatabaseExecutor, userId: string): Promise<User | null> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return user ?? null;
}

export async function findIdentity(
  db: DatabaseExecutor,
  provider: string,
  issuer: string,
  subject: string,
): Promise<UserIdentity | null> {
  const [identity] = await db
    .select()
    .from(userIdentities)
    .where(
      and(
        eq(userIdentities.provider, provider),
        eq(userIdentities.issuer, issuer),
        eq(userIdentities.subject, subject),
      ),
    )
    .limit(1);
  return identity ?? null;
}

export async function findIdentityByUserAndProvider(
  db: DatabaseExecutor,
  userId: string,
  provider: string,
): Promise<UserIdentity | null> {
  const [identity] = await db
    .select()
    .from(userIdentities)
    .where(and(eq(userIdentities.userId, userId), eq(userIdentities.provider, provider)))
    .limit(1);
  return identity ?? null;
}

export async function insertIdentity(db: DatabaseExecutor, values: NewUserIdentity): Promise<void> {
  await db.insert(userIdentities).values(values);
}

export async function insertSession(db: DatabaseExecutor, values: NewSession): Promise<void> {
  await db.insert(sessions).values(values);
}

export async function findSessionByTokenHash(
  db: DatabaseExecutor,
  tokenHash: string,
): Promise<Session | null> {
  const [session] = await db
    .select()
    .from(sessions)
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1);
  return session ?? null;
}

export async function findSessionWithUserByTokenHash(
  db: DatabaseExecutor,
  tokenHash: string,
): Promise<{ session: Session; user: User } | null> {
  const [row] = await db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1);
  return row ?? null;
}

export async function updateLastLogin(
  db: DatabaseExecutor,
  userId: string,
  now: Date,
): Promise<void> {
  await db.update(users).set({ lastLoginAt: now, updatedAt: now }).where(eq(users.id, userId));
}

export async function touchSession(
  db: DatabaseExecutor,
  sessionId: string,
  now: Date,
): Promise<void> {
  await db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, sessionId));
}

export async function revokeSession(
  db: DatabaseExecutor,
  sessionId: string,
  now: Date,
): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: now })
    .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
}

export async function updateUserFields(
  db: DatabaseExecutor,
  userId: string,
  values: { displayName?: string | undefined; systemRole?: SystemRole | undefined },
  now: Date,
): Promise<void> {
  await db
    .update(users)
    .set({ ...values, updatedAt: now })
    .where(eq(users.id, userId));
}

export async function findAccessRequestByEmail(
  db: DatabaseExecutor,
  email: string,
): Promise<AccessRequest | null> {
  const [row] = await db
    .select()
    .from(accessRequests)
    .where(eq(accessRequests.email, email))
    .limit(1);
  return row ?? null;
}

export async function findAccessRequestById(
  db: DatabaseExecutor,
  requestId: string,
): Promise<AccessRequest | null> {
  const [row] = await db
    .select()
    .from(accessRequests)
    .where(eq(accessRequests.id, requestId))
    .limit(1);
  return row ?? null;
}

export async function lockAccessRequest(
  db: DatabaseExecutor,
  requestId: string,
): Promise<AccessRequest | null> {
  const [row] = await db
    .select()
    .from(accessRequests)
    .where(eq(accessRequests.id, requestId))
    .for('update')
    .limit(1);
  return row ?? null;
}

export async function insertAccessRequest(
  db: DatabaseExecutor,
  values: NewAccessRequest,
): Promise<void> {
  await db.insert(accessRequests).values(values);
}

export async function updateAccessRequest(
  db: DatabaseExecutor,
  requestId: string,
  values: Partial<
    Pick<AccessRequest, 'displayName' | 'status' | 'requestCount' | 'decidedBy' | 'decidedAt'>
  > & { now: Date },
): Promise<void> {
  const { now, ...fields } = values;
  await db
    .update(accessRequests)
    .set({ ...fields, updatedAt: now })
    .where(eq(accessRequests.id, requestId));
}

export async function listAccessRequests(
  db: DatabaseExecutor,
  filter: { status?: AccessRequestStatus | undefined; page: number; pageSize: number },
): Promise<{ items: AccessRequest[]; total: number }> {
  const where = filter.status ? eq(accessRequests.status, filter.status) : undefined;
  const total = await db.$count(accessRequests, where);
  const items = await db
    .select()
    .from(accessRequests)
    .where(where)
    .orderBy(desc(accessRequests.updatedAt))
    .limit(filter.pageSize)
    .offset((filter.page - 1) * filter.pageSize);
  return { items, total };
}

export async function revokeAllSessionsForUser(
  db: DatabaseExecutor,
  userId: string,
  now: Date,
): Promise<number> {
  const result = await db
    .update(sessions)
    .set({ revokedAt: now })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  return result[0].affectedRows;
}
