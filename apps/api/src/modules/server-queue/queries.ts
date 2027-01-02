import { and, asc, count, desc, eq, gt, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import {
  evidenceFiles,
  projects,
  requestEvents,
  requests,
  serverQueueState,
  serverRunEvents,
  serverRuns,
  users,
  type DatabaseExecutor,
  type EvidenceFile,
  type NewEvidenceFile,
  type NewServerRun,
  type NewServerRunEvent,
  type ServerQueueState,
  type ServerRun,
} from '@aether/db';

/**
 * Truy vấn của module hàng đợi Server (Phase 5). Route/service không chứa SQL;
 * mọi thao tác ghi đều mở đầu bằng khóa dòng `server_queue_state` trong queries này.
 */
export const QUEUE_STATE_ID = '00000000-0000-4000-8000-000000000001';

export interface ServerRunWithTitle extends ServerRun {
  requestTitle: string;
  projectCode: string;
  projectName: string;
}

const runColumns = {
  id: serverRuns.id,
  requestId: serverRuns.requestId,
  projectId: serverRuns.projectId,
  mode: serverRuns.mode,
  durationMinutes: serverRuns.durationMinutes,
  status: serverRuns.status,
  queuePosition: serverRuns.queuePosition,
  plannedLane: serverRuns.plannedLane,
  plannedStartAt: serverRuns.plannedStartAt,
  plannedEndAt: serverRuns.plannedEndAt,
  actualStartAt: serverRuns.actualStartAt,
  actualEndAt: serverRuns.actualEndAt,
  blockedAt: serverRuns.blockedAt,
  blockedReason: serverRuns.blockedReason,
  revision: serverRuns.revision,
  createdAt: serverRuns.createdAt,
  updatedAt: serverRuns.updatedAt,
  requestTitle: requests.title,
  projectCode: projects.code,
  projectName: projects.name,
} as const;

function runQuery(db: DatabaseExecutor) {
  return db
    .select(runColumns)
    .from(serverRuns)
    .innerJoin(requests, eq(requests.id, serverRuns.requestId))
    .innerJoin(projects, eq(projects.id, serverRuns.projectId));
}

/** Đảm bảo dòng singleton tồn tại rồi khóa để tuần tự hóa ghi hàng đợi. */
export async function lockQueueState(tx: DatabaseExecutor, now: Date): Promise<ServerQueueState> {
  await tx
    .insert(serverQueueState)
    .values({ id: QUEUE_STATE_ID, version: 1, updatedAt: now })
    .onDuplicateKeyUpdate({ set: { id: QUEUE_STATE_ID } });
  const [row] = await tx
    .select()
    .from(serverQueueState)
    .where(eq(serverQueueState.id, QUEUE_STATE_ID))
    .for('update');
  return row!;
}

/** Phiên bản hiện tại không khóa (đọc); tự tạo dòng singleton nếu DB chưa có. */
export async function getQueueVersion(db: DatabaseExecutor, now: Date): Promise<number> {
  await db
    .insert(serverQueueState)
    .values({ id: QUEUE_STATE_ID, version: 1, updatedAt: now })
    .onDuplicateKeyUpdate({ set: { id: QUEUE_STATE_ID } });
  const [row] = await db
    .select({ version: serverQueueState.version })
    .from(serverQueueState)
    .where(eq(serverQueueState.id, QUEUE_STATE_ID));
  return row?.version ?? 1;
}

export async function bumpQueueVersion(
  tx: DatabaseExecutor,
  state: ServerQueueState,
  now: Date,
): Promise<number> {
  const nextVersion = state.version + 1;
  await tx
    .update(serverQueueState)
    .set({ version: nextVersion, updatedAt: now })
    .where(and(eq(serverQueueState.id, state.id), eq(serverQueueState.version, state.version)));
  return nextVersion;
}

export async function findRunById(
  db: DatabaseExecutor,
  runId: string,
): Promise<ServerRunWithTitle | null> {
  const [row] = await runQuery(db).where(eq(serverRuns.id, runId)).limit(1);
  return row ?? null;
}

export async function lockRunById(
  tx: DatabaseExecutor,
  runId: string,
): Promise<ServerRunWithTitle | null> {
  const [row] = await runQuery(tx).where(eq(serverRuns.id, runId)).limit(1).for('update');
  return row ?? null;
}

export async function findRunByRequestId(
  db: DatabaseExecutor,
  requestId: string,
): Promise<ServerRun | null> {
  const [row] = await db
    .select()
    .from(serverRuns)
    .where(eq(serverRuns.requestId, requestId))
    .limit(1);
  return row ?? null;
}

export async function lockRunByRequestId(
  tx: DatabaseExecutor,
  requestId: string,
): Promise<ServerRunWithTitle | null> {
  const [row] = await runQuery(tx)
    .where(eq(serverRuns.requestId, requestId))
    .limit(1)
    .for('update');
  return row ?? null;
}

export async function findRequestById(
  db: DatabaseExecutor,
  requestId: string,
): Promise<typeof requests.$inferSelect | null> {
  const [row] = await db.select().from(requests).where(eq(requests.id, requestId)).limit(1);
  return row ?? null;
}

export async function lockRequestById(
  tx: DatabaseExecutor,
  requestId: string,
): Promise<typeof requests.$inferSelect | null> {
  const [row] = await tx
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
): Promise<typeof projects.$inferSelect | null> {
  const [row] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  return row ?? null;
}

export async function listPendingRuns(db: DatabaseExecutor): Promise<ServerRun[]> {
  return db
    .select()
    .from(serverRuns)
    .where(inArray(serverRuns.status, ['queued', 'scheduled']))
    .orderBy(asc(serverRuns.queuePosition), asc(serverRuns.id));
}

export async function listActiveRuns(db: DatabaseExecutor): Promise<ServerRun[]> {
  return db.select().from(serverRuns).where(eq(serverRuns.status, 'in_progress'));
}

export async function maxQueuePosition(db: DatabaseExecutor): Promise<number> {
  const [row] = await db
    .select({ max: sql<number>`coalesce(max(${serverRuns.queuePosition}), 0)` })
    .from(serverRuns)
    .where(inArray(serverRuns.status, ['queued', 'scheduled']));
  return Number(row?.max ?? 0);
}

export async function countActiveInLane(
  db: DatabaseExecutor,
  lane: number,
  excludeRunId: string,
): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(serverRuns)
    .where(
      and(
        eq(serverRuns.status, 'in_progress'),
        eq(serverRuns.plannedLane, lane),
        sql`${serverRuns.id} <> ${excludeRunId}`,
      ),
    );
  return row?.total ?? 0;
}

/** Lượt `scheduled` của một làn (gồm cả lượt đang xét) theo giờ dự kiến rồi vị trí hàng đợi. */
export async function listScheduledInLane(
  db: DatabaseExecutor,
  lane: number,
): Promise<ServerRun[]> {
  return db
    .select()
    .from(serverRuns)
    .where(and(eq(serverRuns.status, 'scheduled'), eq(serverRuns.plannedLane, lane)))
    .orderBy(asc(serverRuns.plannedStartAt), asc(serverRuns.queuePosition), asc(serverRuns.id));
}

/**
 * Lượt thuộc khoảng xem của bảng hàng đợi: chồng khoảng theo giờ dự kiến/thực tế,
 * cộng toàn bộ lượt chưa xếp và bị chặn, cộng lượt đã kết thúc trong khoảng.
 */
export async function listRunsInRange(
  db: DatabaseExecutor,
  range: { from: Date; to: Date },
): Promise<ServerRunWithTitle[]> {
  return runQuery(db)
    .where(
      or(
        and(lt(serverRuns.plannedStartAt, range.to), gt(serverRuns.plannedEndAt, range.from)),
        eq(serverRuns.status, 'queued'),
        eq(serverRuns.status, 'blocked'),
        and(
          lt(serverRuns.actualStartAt, range.to),
          or(isNull(serverRuns.actualEndAt), gt(serverRuns.actualEndAt, range.from)),
        ),
        and(
          inArray(serverRuns.status, ['completed', 'cancelled']),
          gt(serverRuns.updatedAt, range.from),
          lt(serverRuns.updatedAt, range.to),
        ),
      ),
    )
    .orderBy(
      sql`${serverRuns.queuePosition} IS NULL`,
      asc(serverRuns.queuePosition),
      asc(serverRuns.plannedStartAt),
      asc(serverRuns.createdAt),
    );
}

export async function insertRun(tx: DatabaseExecutor, values: NewServerRun): Promise<void> {
  await tx.insert(serverRuns).values(values);
}

/** Cập nhật có điều kiện revision cho hành động trực tiếp lên lượt (tăng revision). */
export async function applyRunMutation(
  tx: DatabaseExecutor,
  runId: string,
  expectedRevision: number,
  fields: Partial<ServerRun>,
  now: Date,
): Promise<boolean> {
  const result = await tx
    .update(serverRuns)
    .set({ ...fields, revision: expectedRevision + 1, updatedAt: now })
    .where(and(eq(serverRuns.id, runId), eq(serverRuns.revision, expectedRevision)));
  return result[0].affectedRows === 1;
}

/** Cập nhật kế hoạch do scheduler tính: không tăng revision của lượt bị tác động gián tiếp. */
export async function updateRunPlacement(
  tx: DatabaseExecutor,
  runId: string,
  fields: Partial<ServerRun>,
  now: Date,
): Promise<void> {
  await tx
    .update(serverRuns)
    .set({ ...fields, updatedAt: now })
    .where(eq(serverRuns.id, runId));
}

export async function updateRequestById(
  tx: DatabaseExecutor,
  requestId: string,
  fields: Partial<typeof requests.$inferSelect>,
  now: Date,
): Promise<void> {
  await tx
    .update(requests)
    .set({ ...fields, updatedAt: now })
    .where(eq(requests.id, requestId));
}

export async function insertRequestEvent(
  tx: DatabaseExecutor,
  values: typeof requestEvents.$inferInsert,
): Promise<void> {
  // Bảng request_events do module requests sở hữu; ghi trực tiếp trong tx hàng đợi khi
  // vòng đời lượt tự hoàn tất/hủy yêu cầu (cùng khuôn cascade của module requests).
  await tx.insert(requestEvents).values(values);
}

export async function insertRunEvent(
  tx: DatabaseExecutor,
  values: NewServerRunEvent,
): Promise<void> {
  await tx.insert(serverRunEvents).values(values);
}

export interface RunEventRow {
  id: string;
  action: string;
  fromStatus: string | null;
  toStatus: string;
  actorUserId: string | null;
  reason: string | null;
  snapshot: Record<string, unknown> | null;
  createdAt: Date;
}

export async function listRunEvents(
  db: DatabaseExecutor,
  runId: string,
  page: number,
  pageSize: number,
): Promise<{ items: RunEventRow[]; total: number }> {
  const [{ total }, items] = await Promise.all([
    db
      .select({ total: count() })
      .from(serverRunEvents)
      .where(eq(serverRunEvents.runId, runId))
      .then((rows) => rows[0] ?? { total: 0 }),
    db
      .select({
        id: serverRunEvents.id,
        action: serverRunEvents.action,
        fromStatus: serverRunEvents.fromStatus,
        toStatus: serverRunEvents.toStatus,
        actorUserId: serverRunEvents.actorUserId,
        reason: serverRunEvents.reason,
        snapshot: serverRunEvents.snapshot,
        createdAt: serverRunEvents.createdAt,
      })
      .from(serverRunEvents)
      .where(eq(serverRunEvents.runId, runId))
      .orderBy(desc(serverRunEvents.createdAt), desc(serverRunEvents.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
  ]);
  return { items, total: Number(total) };
}

export interface UserSummaryRef {
  id: string;
  email: string;
  displayName: string;
}

export async function insertEvidence(tx: DatabaseExecutor, values: NewEvidenceFile): Promise<void> {
  await tx.insert(evidenceFiles).values(values);
}

export async function listEvidenceByRun(
  db: DatabaseExecutor,
  runId: string,
): Promise<EvidenceFile[]> {
  return db
    .select()
    .from(evidenceFiles)
    .where(eq(evidenceFiles.runId, runId))
    .orderBy(desc(evidenceFiles.createdAt), desc(evidenceFiles.id));
}

export async function countEvidenceByRun(db: DatabaseExecutor, runId: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(evidenceFiles)
    .where(eq(evidenceFiles.runId, runId));
  return row?.total ?? 0;
}

export async function findEvidenceById(
  db: DatabaseExecutor,
  evidenceId: string,
): Promise<EvidenceFile | null> {
  const [row] = await db
    .select()
    .from(evidenceFiles)
    .where(eq(evidenceFiles.id, evidenceId))
    .limit(1);
  return row ?? null;
}

export async function findUserSummariesByIds(
  db: DatabaseExecutor,
  userIds: readonly string[],
): Promise<Map<string, UserSummaryRef>> {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const rows = await db
    .select({ id: users.id, email: users.email, displayName: users.displayName })
    .from(users)
    .where(inArray(users.id, unique));
  return new Map(rows.map((row) => [row.id, row]));
}
