import { and, eq, gt, isNull } from 'drizzle-orm';
import {
  authTransactions,
  sessions,
  userIdentities,
  users,
  type AuthTransaction,
  type Database,
  type Session,
  type User,
  type UserIdentity,
} from '@aether/db';

type NewAuthTransaction = typeof authTransactions.$inferInsert;
type NewSession = typeof sessions.$inferInsert;
type NewUserIdentity = typeof userIdentities.$inferInsert;

export async function insertAuthTransaction(
  db: Database,
  values: NewAuthTransaction,
): Promise<void> {
  await db.insert(authTransactions).values(values);
}

export async function consumeAuthTransaction(
  db: Database,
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

export async function findUserByEmail(db: Database, email: string): Promise<User | null> {
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return user ?? null;
}

export async function findUserById(db: Database, userId: string): Promise<User | null> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return user ?? null;
}

export async function findIdentity(
  db: Database,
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
  db: Database,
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

export async function insertIdentity(db: Database, values: NewUserIdentity): Promise<void> {
  await db.insert(userIdentities).values(values);
}

export async function insertSession(db: Database, values: NewSession): Promise<void> {
  await db.insert(sessions).values(values);
}

export async function findSessionByTokenHash(
  db: Database,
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
  db: Database,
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

export async function updateLastLogin(db: Database, userId: string, now: Date): Promise<void> {
  await db.update(users).set({ lastLoginAt: now, updatedAt: now }).where(eq(users.id, userId));
}

export async function touchSession(db: Database, sessionId: string, now: Date): Promise<void> {
  await db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, sessionId));
}

export async function revokeSession(db: Database, sessionId: string, now: Date): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: now })
    .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
}
