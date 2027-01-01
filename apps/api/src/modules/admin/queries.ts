import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import { auditEvents, users, type DatabaseExecutor } from '@aether/db';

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
