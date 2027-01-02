import { and, asc, desc, eq, gte, inArray, like, lte, or } from 'drizzle-orm';
import {
  auditEvents,
  users,
  type DatabaseExecutor,
  type SystemRole,
  type User,
  type UserStatus,
} from '@aether/db';

export type AuditEventRow = typeof auditEvents.$inferSelect;

export interface AuditListFilter {
  actorUserId?: string | undefined;
  action?: string | undefined;
  targetType?: string | undefined;
  targetId?: string | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
  page: number;
  pageSize: number;
}

export async function listAuditEntries(
  db: DatabaseExecutor,
  filter: AuditListFilter,
): Promise<{ items: AuditEventRow[]; total: number }> {
  const where = and(
    filter.actorUserId ? eq(auditEvents.actorUserId, filter.actorUserId) : undefined,
    filter.action ? eq(auditEvents.action, filter.action) : undefined,
    filter.targetType ? eq(auditEvents.targetType, filter.targetType) : undefined,
    filter.targetId ? eq(auditEvents.targetId, filter.targetId) : undefined,
    filter.from ? gte(auditEvents.createdAt, filter.from) : undefined,
    filter.to ? lte(auditEvents.createdAt, filter.to) : undefined,
  );

  const total = await db.$count(auditEvents, where);
  const items = await db
    .select()
    .from(auditEvents)
    .where(where)
    .orderBy(desc(auditEvents.createdAt))
    .limit(filter.pageSize)
    .offset((filter.page - 1) * filter.pageSize);

  return { items, total };
}

export async function findAuditActorSummaries(
  db: DatabaseExecutor,
  actorUserIds: readonly string[],
): Promise<Map<string, { id: string; email: string; displayName: string }>> {
  const summaries = new Map<string, { id: string; email: string; displayName: string }>();
  if (actorUserIds.length === 0) return summaries;
  const rows = await db
    .select({ id: users.id, email: users.email, displayName: users.displayName })
    .from(users)
    .where(inArray(users.id, [...actorUserIds]));
  for (const row of rows) {
    summaries.set(row.id, row);
  }
  return summaries;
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

export async function setUserStatus(
  db: DatabaseExecutor,
  userId: string,
  status: UserStatus,
  now: Date,
): Promise<void> {
  await db.update(users).set({ status, updatedAt: now }).where(eq(users.id, userId));
}
