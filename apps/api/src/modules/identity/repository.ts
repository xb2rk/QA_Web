import { and, asc, eq, gt, isNull, like, or } from 'drizzle-orm';
import {
  authTransactions,
  sessions,
  userIdentities,
  users,
  type AuthTransaction,
  type DatabaseExecutor,
  type Session,
  type SystemRole,
  type User,
  type UserIdentity,
  type UserStatus,
} from '@aether/db';

type NewAuthTransaction = typeof authTransactions.$inferInsert;
type NewSession = typeof sessions.$inferInsert;
type NewUserIdentity = typeof userIdentities.$inferInsert;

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

export interface UserListFilter {
  search?: string | undefined;
  status?: UserStatus | undefined;
  systemRole?: SystemRole | undefined;
  page: number;
  pageSize: number;
}

export async function listUsers(
  db: DatabaseExecutor,
  filter: UserListFilter,
): Promise<{ items: User[]; total: number }> {
  const searchCondition = filter.search
    ? or(like(users.displayName, `%${filter.search}%`), like(users.email, `%${filter.search}%`))
    : undefined;
  const where = and(
    filter.status ? eq(users.status, filter.status) : undefined,
    filter.systemRole ? eq(users.systemRole, filter.systemRole) : undefined,
    searchCondition,
  );

  const totalRows = await db.select({ id: users.id }).from(users).where(where);
  const items = await db
    .select()
    .from(users)
    .where(where)
    .orderBy(asc(users.displayName), asc(users.email))
    .limit(filter.pageSize)
    .offset((filter.page - 1) * filter.pageSize);

  return { items, total: totalRows.length };
}

/** Khóa toàn bộ Admin đang hoạt động (theo thứ tự id) để serialize quyết định hạ Admin cuối. */
export async function lockActiveAdmins(db: DatabaseExecutor): Promise<{ id: string }[]> {
  return db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.systemRole, 'admin'), eq(users.status, 'active')))
    .orderBy(asc(users.id))
    .for('update');
}

export async function lockUserRow(db: DatabaseExecutor, userId: string): Promise<User | null> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).for('update').limit(1);
  return user ?? null;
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

export async function setUserStatus(
  db: DatabaseExecutor,
  userId: string,
  status: UserStatus,
  now: Date,
): Promise<void> {
  await db.update(users).set({ status, updatedAt: now }).where(eq(users.id, userId));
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
