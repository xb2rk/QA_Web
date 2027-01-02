import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, like, notInArray, or, sql, type SQL } from 'drizzle-orm';
import {
  projectMembers,
  projects,
  qaSessionEvents,
  qaSessions,
  requestEvents,
  requests,
  serverRuns,
  users,
  type DatabaseExecutor,
  type NewRequest,
  type NewRequestEvent,
  type Project,
  type QaSession,
  type Request,
} from '@aether/db';

/**
 * Truy vấn của module requests. Route/service không chứa SQL; phạm vi quyền
 * (danh sách dự án được thấy + dự án đã lưu trữ) luôn áp trước lọc/đếm.
 */
export interface RequestListScope {
  /** null = mọi dự án hệ thống được thấy (QA/Admin toàn cục). */
  projectIds: readonly string[] | null;
  includeArchived: boolean;
  forcedProjectId?: string | undefined;
}

export interface RequestListFilter {
  q?: string | undefined;
  kind?: Request['kind'] | undefined;
  status?: Request['status'] | undefined;
  priority?: Request['priority'] | undefined;
  mineUserId: string | null;
  openOnly: boolean;
  sort: 'priority' | 'oldest' | 'newest' | 'updated';
  page: number;
  pageSize: number;
}

export interface UserSummary {
  id: string;
  email: string;
  displayName: string;
}

const TERMINAL_STATUSES = ['completed', 'cancelled'] as const;

function scopeConditions(scope: RequestListScope): SQL[] {
  const conditions: SQL[] = [];
  if (scope.projectIds !== null) {
    conditions.push(inArray(requests.projectId, [...scope.projectIds]));
  }
  if (!scope.includeArchived) {
    conditions.push(eq(projects.status, 'active'));
  }
  if (scope.forcedProjectId) {
    conditions.push(eq(requests.projectId, scope.forcedProjectId));
  }
  return conditions;
}

function searchCondition(q: string | undefined): SQL | undefined {
  if (!q) return undefined;
  const pattern = `%${q}%`;
  return or(
    like(requests.title, pattern),
    like(projects.name, pattern),
    like(projects.code, pattern),
    like(users.displayName, pattern),
    like(users.email, pattern),
  );
}

function facetConditions(scope: RequestListScope, filter: RequestListFilter): SQL[] {
  const conditions = scopeConditions(scope);
  const search = searchCondition(filter.q);
  if (search) conditions.push(search);
  if (filter.priority) conditions.push(eq(requests.priority, filter.priority));
  if (filter.mineUserId) conditions.push(eq(requests.requesterId, filter.mineUserId));
  // Facet tôn trọng openOnly để số ở tab khớp tập đang hiển thị; chỉ bỏ qua kind/status cụ thể.
  if (filter.openOnly) {
    conditions.push(notInArray(requests.status, [...TERMINAL_STATUSES]));
  }
  return conditions;
}

function fullConditions(scope: RequestListScope, filter: RequestListFilter): SQL[] {
  const conditions = facetConditions(scope, filter);
  if (filter.kind) conditions.push(eq(requests.kind, filter.kind));
  if (filter.status) {
    conditions.push(eq(requests.status, filter.status));
  } else if (filter.openOnly) {
    conditions.push(notInArray(requests.status, [...TERMINAL_STATUSES]));
  }
  return conditions;
}

function priorityRank(): SQL {
  return sql`field(${requests.priority}, 'urgent', 'high', 'normal', 'low')`;
}

function orderByFor(sort: RequestListFilter['sort']): SQL[] {
  switch (sort) {
    case 'oldest':
      return [asc(requests.createdAt), priorityRank(), asc(requests.id)];
    case 'newest':
      return [desc(requests.createdAt), desc(requests.id)];
    case 'updated':
      return [desc(requests.updatedAt), desc(requests.id)];
    default:
      return [priorityRank(), desc(requests.createdAt), desc(requests.id)];
  }
}

function listSelect() {
  return {
    id: requests.id,
    projectId: requests.projectId,
    kind: requests.kind,
    title: requests.title,
    priority: requests.priority,
    status: requests.status,
    requesterId: requests.requesterId,
    estimatedMinutes: requests.estimatedMinutes,
    mode: requests.mode,
    durationMinutes: requests.durationMinutes,
    revision: requests.revision,
    createdAt: requests.createdAt,
    updatedAt: requests.updatedAt,
    projectCode: projects.code,
    projectName: projects.name,
    projectStatus: projects.status,
    requesterEmail: users.email,
    requesterDisplayName: users.displayName,
  };
}

export async function listRequests(
  db: DatabaseExecutor,
  scope: RequestListScope,
  filter: RequestListFilter,
): Promise<{ items: Awaited<ReturnType<typeof runListQuery>>; total: number }> {
  if (scope.projectIds !== null && scope.projectIds.length === 0) {
    return { items: [], total: 0 };
  }
  const where = and(...fullConditions(scope, filter));
  const totalRows = await db
    .select({ c: sql<number>`count(*)` })
    .from(requests)
    .innerJoin(projects, eq(projects.id, requests.projectId))
    .innerJoin(users, eq(users.id, requests.requesterId))
    .where(where);
  const offset = (filter.page - 1) * filter.pageSize;
  const items = await runListQuery(db, where, filter, offset);
  return { items, total: Number(totalRows[0]?.c ?? 0) };
}

async function runListQuery(
  db: DatabaseExecutor,
  where: SQL | undefined,
  filter: RequestListFilter,
  offset: number,
) {
  return db
    .select(listSelect())
    .from(requests)
    .innerJoin(projects, eq(projects.id, requests.projectId))
    .innerJoin(users, eq(users.id, requests.requesterId))
    .where(where)
    .orderBy(...orderByFor(filter.sort))
    .limit(filter.pageSize)
    .offset(offset);
}

export async function countRequestFacets(
  db: DatabaseExecutor,
  scope: RequestListScope,
  filter: RequestListFilter,
): Promise<{
  byStatus: Record<Request['status'], number>;
  byKind: Record<Request['kind'], number>;
}> {
  const byStatus: Record<Request['status'], number> = {
    submitted: 0,
    accepted: 0,
    completed: 0,
    cancelled: 0,
  };
  const byKind: Record<Request['kind'], number> = { qa: 0, server: 0 };
  if (scope.projectIds !== null && scope.projectIds.length === 0) {
    return { byStatus, byKind };
  }
  const where = and(...facetConditions(scope, filter));
  const statusRows = await db
    .select({ status: requests.status, c: sql<number>`count(*)` })
    .from(requests)
    .innerJoin(projects, eq(projects.id, requests.projectId))
    .innerJoin(users, eq(users.id, requests.requesterId))
    .where(where)
    .groupBy(requests.status);
  for (const row of statusRows) byStatus[row.status] = Number(row.c);

  const kindRows = await db
    .select({ kind: requests.kind, c: sql<number>`count(*)` })
    .from(requests)
    .innerJoin(projects, eq(projects.id, requests.projectId))
    .innerJoin(users, eq(users.id, requests.requesterId))
    .where(where)
    .groupBy(requests.kind);
  for (const row of kindRows) byKind[row.kind] = Number(row.c);

  return { byStatus, byKind };
}

export async function findRequestById(
  db: DatabaseExecutor,
  requestId: string,
): Promise<Request | null> {
  const [row] = await db.select().from(requests).where(eq(requests.id, requestId)).limit(1);
  return row ?? null;
}

/** Lượt Server của yêu cầu (Phase 5): chỉ đọc trạng thái để chặn sửa khi đang chạy (D5-11). */
export async function findServerRunByRequestId(
  db: DatabaseExecutor,
  requestId: string,
): Promise<typeof serverRuns.$inferSelect | null> {
  const [row] = await db
    .select()
    .from(serverRuns)
    .where(eq(serverRuns.requestId, requestId))
    .limit(1);
  return row ?? null;
}

export async function findProjectById(
  db: DatabaseExecutor,
  projectId: string,
): Promise<Project | null> {
  const [row] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  return row ?? null;
}

/** Khóa dòng project trong transaction khi tạo yêu cầu để serialize với lưu trữ. */
export async function lockProjectRow(
  db: DatabaseExecutor,
  projectId: string,
): Promise<Project | null> {
  const [row] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .for('update')
    .limit(1);
  return row ?? null;
}

/** Người dùng đang hoạt động có quyền tiếp nhận toàn cục (QA/Admin) để báo yêu cầu mới. */
export async function listAcceptorUserIds(db: DatabaseExecutor): Promise<string[]> {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.status, 'active'), inArray(users.systemRole, ['qa', 'admin'])));
  return rows.map((row) => row.id);
}

export async function insertRequest(db: DatabaseExecutor, values: NewRequest): Promise<void> {
  await db.insert(requests).values(values);
}

/** Khóa dòng request trong transaction để kiểm tra revision/trạng thái nhất quán. */
export async function lockRequestRow(
  db: DatabaseExecutor,
  requestId: string,
): Promise<Request | null> {
  const [row] = await db
    .select()
    .from(requests)
    .where(eq(requests.id, requestId))
    .for('update')
    .limit(1);
  return row ?? null;
}

export interface RequestMutationFields {
  title?: string | undefined;
  description?: string | undefined;
  priority?: Request['priority'] | undefined;
  estimatedMinutes?: number | null | undefined;
  mode?: Request['mode'] | undefined;
  durationMinutes?: number | null | undefined;
  status?: Request['status'] | undefined;
  acceptedAt?: Date | null | undefined;
  acceptedBy?: string | null | undefined;
  completedAt?: Date | null | undefined;
  completedBy?: string | null | undefined;
  cancelledAt?: Date | null | undefined;
  cancelledBy?: string | null | undefined;
  cancelReason?: string | null | undefined;
}

/** Ghi một thay đổi kèm revision kỳ vọng; trả false khi revision đã lệch. */
export async function applyRequestMutation(
  db: DatabaseExecutor,
  requestId: string,
  expectedRevision: number,
  now: Date,
  fields: RequestMutationFields,
): Promise<boolean> {
  const result = await db
    .update(requests)
    .set({ ...fields, revision: expectedRevision + 1, updatedAt: now })
    .where(and(eq(requests.id, requestId), eq(requests.revision, expectedRevision)));
  return result[0].affectedRows === 1;
}

export async function countQaSessionsByStatus(
  db: DatabaseExecutor,
  requestId: string,
): Promise<Record<QaSession['status'], number>> {
  const counts: Record<QaSession['status'], number> = {
    scheduled: 0,
    completed: 0,
    cancelled: 0,
  };
  const rows = await db
    .select({ status: qaSessions.status, c: sql<number>`count(*)` })
    .from(qaSessions)
    .where(eq(qaSessions.requestId, requestId))
    .groupBy(qaSessions.status);
  for (const row of rows) counts[row.status] = Number(row.c);
  return counts;
}

export async function insertRequestEvent(
  db: DatabaseExecutor,
  values: NewRequestEvent,
): Promise<void> {
  await db.insert(requestEvents).values(values);
}

/**
 * Hủy mọi phiên `scheduled` của yêu cầu trong cùng transaction hủy yêu cầu (Phase 4):
 * ghi sự kiện `cancelled` cho từng phiên với lý do của yêu cầu. Trả các phiên đã hủy
 * để service ghi audit tương ứng.
 */
export async function cancelScheduledSessions(
  db: DatabaseExecutor,
  requestId: string,
  now: Date,
  actorUserId: string,
  reason: string,
): Promise<{ id: string; assigneeId: string }[]> {
  const rows = await db
    .select({ id: qaSessions.id, assigneeId: qaSessions.assigneeId })
    .from(qaSessions)
    .where(and(eq(qaSessions.requestId, requestId), eq(qaSessions.status, 'scheduled')))
    .for('update');
  const cancelled: { id: string; assigneeId: string }[] = [];
  for (const row of rows) {
    const result = await db
      .update(qaSessions)
      .set({
        status: 'cancelled',
        cancelledAt: now,
        cancelledBy: actorUserId,
        cancelReason: reason,
        revision: sql`${qaSessions.revision} + 1`,
        updatedAt: now,
      })
      .where(and(eq(qaSessions.id, row.id), eq(qaSessions.status, 'scheduled')));
    if (result[0].affectedRows !== 1) continue;
    cancelled.push(row);
    await db.insert(qaSessionEvents).values({
      id: randomUUID(),
      qaSessionId: row.id,
      actorUserId,
      action: 'cancelled',
      fromStatus: 'scheduled',
      toStatus: 'cancelled',
      changedFields: [],
      reason,
      createdAt: now,
    });
  }
  return cancelled;
}

export async function findUserSummariesByIds(
  db: DatabaseExecutor,
  userIds: readonly string[],
): Promise<Map<string, UserSummary>> {
  const summaries = new Map<string, UserSummary>();
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return summaries;
  const rows = await db
    .select({ id: users.id, email: users.email, displayName: users.displayName })
    .from(users)
    .where(inArray(users.id, unique));
  for (const row of rows) summaries.set(row.id, row);
  return summaries;
}

/** Dự án đang hoạt động (kể cả archived theo cờ) mà user là thành viên — phạm vi đọc của member. */
export async function listMemberProjectIds(
  db: DatabaseExecutor,
  userId: string,
): Promise<{ id: string; status: Project['status'] }[]> {
  return db
    .select({ id: projects.id, status: projects.status })
    .from(projectMembers)
    .innerJoin(projects, eq(projects.id, projectMembers.projectId))
    .where(and(eq(projectMembers.userId, userId), eq(projectMembers.status, 'active')));
}

export async function listRequestHistory(
  db: DatabaseExecutor,
  requestId: string,
  page: number,
  pageSize: number,
): Promise<{
  items: {
    id: string;
    action: string;
    fromStatus: string | null;
    toStatus: string;
    changedFields: unknown;
    reason: string | null;
    createdAt: Date;
    actorId: string | null;
    actorEmail: string | null;
    actorDisplayName: string | null;
  }[];
  total: number;
}> {
  const total = await db.$count(requestEvents, eq(requestEvents.requestId, requestId));
  const rows = await db
    .select({
      id: requestEvents.id,
      action: requestEvents.action,
      fromStatus: requestEvents.fromStatus,
      toStatus: requestEvents.toStatus,
      changedFields: requestEvents.changedFields,
      reason: requestEvents.reason,
      createdAt: requestEvents.createdAt,
      actorId: users.id,
      actorEmail: users.email,
      actorDisplayName: users.displayName,
    })
    .from(requestEvents)
    .leftJoin(users, eq(users.id, requestEvents.actorUserId))
    .where(eq(requestEvents.requestId, requestId))
    .orderBy(desc(requestEvents.createdAt), desc(requestEvents.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  return { items: rows, total };
}
