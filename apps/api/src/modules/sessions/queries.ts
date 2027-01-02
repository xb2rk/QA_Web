import { and, asc, eq, inArray, lt, ne, sql } from 'drizzle-orm';
import {
  projects,
  qaSessionEvents,
  qaSessions,
  requests,
  users,
  type DatabaseExecutor,
  type NewQaSession,
  type NewQaSessionEvent,
  type Project,
  type QaSession,
  type Request,
  type User,
} from '@aether/db';

/**
 * Truy vấn của module sessions (Phase 4). Route/service không chứa SQL;
 * mọi kiểm tra trùng lịch đều chạy trong transaction sau khi khóa dòng người phụ trách.
 */
export interface UserSummary {
  id: string;
  email: string;
  displayName: string;
}

export async function findUserById(db: DatabaseExecutor, userId: string): Promise<User | null> {
  const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return row ?? null;
}

/** Khóa dòng user trong transaction để tuần tự hoá kiểm tra trùng lịch theo người phụ trách. */
export async function lockUserRow(db: DatabaseExecutor, userId: string): Promise<User | null> {
  const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1).for('update');
  return row ?? null;
}

export async function listQaAssignees(
  db: DatabaseExecutor,
): Promise<{ id: string; email: string; displayName: string; systemRole: User['systemRole'] }[]> {
  return db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      systemRole: users.systemRole,
    })
    .from(users)
    .where(and(eq(users.status, 'active'), inArray(users.systemRole, ['qa', 'admin'])))
    .orderBy(asc(users.displayName), asc(users.email));
}

export async function findRequestById(
  db: DatabaseExecutor,
  requestId: string,
): Promise<Request | null> {
  const [row] = await db.select().from(requests).where(eq(requests.id, requestId)).limit(1);
  return row ?? null;
}

export async function lockRequestRow(
  db: DatabaseExecutor,
  requestId: string,
): Promise<Request | null> {
  const [row] = await db
    .select()
    .from(requests)
    .where(eq(requests.id, requestId))
    .limit(1)
    .for('update');
  return row ?? null;
}

export async function findProjectById(
  db: DatabaseExecutor,
  projectId: string,
): Promise<Project | null> {
  const [row] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  return row ?? null;
}

export async function findSessionById(
  db: DatabaseExecutor,
  sessionId: string,
): Promise<QaSession | null> {
  const [row] = await db.select().from(qaSessions).where(eq(qaSessions.id, sessionId)).limit(1);
  return row ?? null;
}

export async function lockSessionRow(
  db: DatabaseExecutor,
  sessionId: string,
): Promise<QaSession | null> {
  const [row] = await db
    .select()
    .from(qaSessions)
    .where(eq(qaSessions.id, sessionId))
    .limit(1)
    .for('update');
  return row ?? null;
}

/** Chỉ gọi sau khi đã khóa dòng người tạo trong cùng transaction để chống đua idempotency. */
export async function findSessionByIdempotencyKey(
  db: DatabaseExecutor,
  createdBy: string,
  idempotencyKey: string,
): Promise<QaSession | null> {
  const [row] = await db
    .select()
    .from(qaSessions)
    .where(and(eq(qaSessions.createdBy, createdBy), eq(qaSessions.idempotencyKey, idempotencyKey)))
    .limit(1);
  return row ?? null;
}

export async function insertSession(db: DatabaseExecutor, values: NewQaSession): Promise<void> {
  await db.insert(qaSessions).values(values);
}

export async function applySessionMutation(
  db: DatabaseExecutor,
  sessionId: string,
  expectedRevision: number,
  fields: Partial<QaSession>,
  now: Date,
): Promise<boolean> {
  const result = await db
    .update(qaSessions)
    .set({ ...fields, revision: expectedRevision + 1, updatedAt: now })
    .where(and(eq(qaSessions.id, sessionId), eq(qaSessions.revision, expectedRevision)));
  return result[0].affectedRows === 1;
}

export async function insertSessionEvent(
  db: DatabaseExecutor,
  values: NewQaSessionEvent,
): Promise<void> {
  await db.insert(qaSessionEvents).values(values);
}

/**
 * Phiên chưa hủy của người phụ trách chồng lên khoảng [startsAt, endsAt).
 * Phải gọi trong transaction đã khóa dòng user của assignee.
 */
export async function findOverlappingSession(
  db: DatabaseExecutor,
  assigneeId: string,
  startsAt: Date,
  endsAt: Date,
  excludeSessionId: string | null,
): Promise<QaSession | null> {
  const conditions = [
    eq(qaSessions.assigneeId, assigneeId),
    ne(qaSessions.status, 'cancelled'),
    lt(qaSessions.startsAt, endsAt),
    sql`${qaSessions.endsAt} > ${startsAt}`,
  ];
  if (excludeSessionId) conditions.push(ne(qaSessions.id, excludeSessionId));
  const [row] = await db
    .select()
    .from(qaSessions)
    .where(and(...conditions))
    .orderBy(asc(qaSessions.startsAt), asc(qaSessions.id))
    .limit(1);
  return row ?? null;
}

export async function listSessionsForRequest(
  db: DatabaseExecutor,
  requestId: string,
): Promise<QaSession[]> {
  return db
    .select()
    .from(qaSessions)
    .where(eq(qaSessions.requestId, requestId))
    .orderBy(asc(qaSessions.startsAt), asc(qaSessions.id));
}

export interface ScheduleSessionRow extends QaSession {
  requestTitle: string;
  projectCode: string;
  projectName: string;
  projectStatus: Project['status'];
}

export interface ScheduleScope {
  /** null = mọi dự án người dùng được xem lịch toàn cục. */
  projectIds: readonly string[] | null;
  includeArchived: boolean;
  forcedProjectId?: string | undefined;
  assigneeId?: string | undefined;
  from: Date;
  to: Date;
}

/** Phiên chồng lên [from, to) trong phạm vi dự án đã áp trước mọi bộ lọc khác. */
export async function listScheduleSessions(
  db: DatabaseExecutor,
  scope: ScheduleScope,
): Promise<ScheduleSessionRow[]> {
  const conditions = [lt(qaSessions.startsAt, scope.to), sql`${qaSessions.endsAt} > ${scope.from}`];
  const effectiveProjectId = scope.forcedProjectId;
  if (effectiveProjectId) {
    conditions.push(eq(qaSessions.projectId, effectiveProjectId));
  } else if (scope.projectIds) {
    conditions.push(inArray(qaSessions.projectId, [...scope.projectIds]));
  }
  if (!scope.includeArchived) {
    conditions.push(eq(projects.status, 'active'));
  }
  if (scope.assigneeId) {
    conditions.push(eq(qaSessions.assigneeId, scope.assigneeId));
  }
  const rows = await db
    .select({
      id: qaSessions.id,
      requestId: qaSessions.requestId,
      projectId: qaSessions.projectId,
      assigneeId: qaSessions.assigneeId,
      startsAt: qaSessions.startsAt,
      endsAt: qaSessions.endsAt,
      status: qaSessions.status,
      note: qaSessions.note,
      createdBy: qaSessions.createdBy,
      completedAt: qaSessions.completedAt,
      completedBy: qaSessions.completedBy,
      cancelledAt: qaSessions.cancelledAt,
      cancelledBy: qaSessions.cancelledBy,
      cancelReason: qaSessions.cancelReason,
      idempotencyKey: qaSessions.idempotencyKey,
      payloadHash: qaSessions.payloadHash,
      revision: qaSessions.revision,
      createdAt: qaSessions.createdAt,
      updatedAt: qaSessions.updatedAt,
      requestTitle: requests.title,
      projectCode: projects.code,
      projectName: projects.name,
      projectStatus: projects.status,
    })
    .from(qaSessions)
    .innerJoin(requests, eq(requests.id, qaSessions.requestId))
    .innerJoin(projects, eq(projects.id, qaSessions.projectId))
    .where(and(...conditions))
    .orderBy(asc(qaSessions.startsAt), asc(qaSessions.id));
  return rows;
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
