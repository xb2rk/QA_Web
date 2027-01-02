import { createHash, randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import { can, canReadArchivedProject, type AccessActor } from '@aether/access';
import type {
  BlockServerRun,
  CancelServerRun,
  CompleteServerRun,
  EvidenceFile as EvidenceFileDto,
  EvidenceListResponse,
  NotificationKind,
  NotificationTargetType,
  QueueReorderChange,
  QueueReorderResult,
  ReorderConfirm,
  ReorderPreview,
  RequeueServerRun,
  ServerQueueQuery,
  ServerQueueResponse,
  ServerRunActionResponse,
  ServerRunDetail,
  ServerRunHistoryResponse,
  ServerRunPlacement,
  StartServerRun,
} from '@aether/contracts';
import type {
  Database,
  DatabaseExecutor,
  EvidenceFile,
  Request as RequestRow,
  ServerQueueState,
  ServerRun,
  ServerRunEventAction,
  ServerRunStatus,
} from '@aether/db';
import {
  canTransitionRequest,
  canTransitionServerRun,
  getServerRunStartBlock,
  scheduleServerQueue,
  type ActiveServerRun,
  type ServerRunPlacement as DomainPlacement,
} from '@aether/domain';
import { writeAuditEvent } from '../../lib/audit.js';
import { apiError, type AppError } from '../../lib/errors.js';
import { notifyUsers } from '../../lib/notifications.js';
import { LocalFileStorage, type FileStorage } from '../../lib/storage.js';
import type { AuthUser } from '../identity/index.js';
import { loadAccessibleProjects } from '../projects/index.js';
import * as queries from './queries.js';
import type { ServerRunWithTitle } from './queries.js';

export interface ServerQueueHookContext {
  queueState: ServerQueueState;
  request: {
    id: string;
    projectId: string;
    requesterId: string;
    title: string;
    mode: string | null;
    durationMinutes: number | null;
  };
  actorUserId: string;
  now: Date;
  httpRequestId: string;
}

/**
 * Điểm nối với module requests (D5-04): requests sở hữu transaction và trạng thái yêu cầu,
 * hàng đợi sở hữu lượt + khóa phiên bản hàng đợi. Mọi đường ghi hàng đợi khóa
 * `server_queue_state` trước mọi dòng khác để tuần tự hóa.
 */
export interface ServerQueueHooks {
  lockQueueState(tx: DatabaseExecutor, now: Date): Promise<ServerQueueState>;
  acceptServerRun(tx: DatabaseExecutor, ctx: ServerQueueHookContext): Promise<ServerRun>;
  cancelServerRun(
    tx: DatabaseExecutor,
    ctx: ServerQueueHookContext & { reason: string },
  ): Promise<ServerRun | null>;
}

type PlacementSnapshot = {
  lane: 1 | 2 | null;
  startsAt: string | null;
  endsAt: string | null;
};

function snapshotOf(row: ServerRun): PlacementSnapshot {
  return {
    lane: row.plannedLane as 1 | 2 | null,
    startsAt: row.plannedStartAt?.toISOString() ?? null,
    endsAt: row.plannedEndAt?.toISOString() ?? null,
  };
}

function snapshotOfPlacement(placement: DomainPlacement | null): PlacementSnapshot {
  if (!placement) return { lane: null, startsAt: null, endsAt: null };
  return {
    lane: placement.lane as 1 | 2,
    startsAt: placement.startsAt.toISOString(),
    endsAt: placement.endsAt.toISOString(),
  };
}

const QUEUE_SNAPSHOT_REDACTED_KEYS = new Set(['lane', 'plannedLane', 'queuePosition']);

/** Xóa đệ quy khóa hàng đợi khỏi snapshot sự kiện cho người không có `server_queue:read`. */
function redactQueueSnapshot(value: unknown): Record<string, unknown> | null {
  const stripped = stripQueueKeys(value);
  if (!stripped || typeof stripped !== 'object' || Array.isArray(stripped)) return null;
  if (Object.keys(stripped).length === 0) return null;
  return stripped as Record<string, unknown>;
}

function stripQueueKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripQueueKeys);
  if (!value || typeof value !== 'object') return value;
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (QUEUE_SNAPSHOT_REDACTED_KEYS.has(key)) continue;
    result[key] = stripQueueKeys(entry);
  }
  return result;
}

function toPlacementDto(placement: DomainPlacement): ServerRunPlacement {
  return {
    runId: placement.runId,
    lane: placement.lane as 1 | 2,
    startsAt: placement.startsAt.toISOString(),
    endsAt: placement.endsAt.toISOString(),
  };
}

export const EVIDENCE_MAX_BYTES = 15 * 1024 * 1024;
export const EVIDENCE_MAX_COUNT_PER_RUN = 20;

const EVIDENCE_UPLOAD_STATUSES: readonly ServerRunStatus[] = [
  'in_progress',
  'blocked',
  'completed',
];

function detectEvidenceMime(head: Buffer): string | null {
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.every((byte, index) => head[index] === byte)) return 'image/png';
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
  if (
    head.length >= 12 &&
    head.subarray(0, 4).toString('ascii') === 'RIFF' &&
    head.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (head.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
  return null;
}

function sanitizeEvidenceFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const cleaned = base.replace(/["\r\n]/g, '_').trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') return 'evidence';
  return cleaned.slice(0, 255);
}

export class ServerQueueService implements ServerQueueHooks {
  constructor(
    private readonly db: Database,
    private readonly now: () => Date,
    private readonly storage: FileStorage = new LocalFileStorage('.local/storage'),
  ) {}

  private async buildActor(user: AuthUser): Promise<AccessActor> {
    const accessible = await loadAccessibleProjects(this.db, user.id);
    return {
      userId: user.id,
      systemRole: user.systemRole,
      memberships: accessible.map((project) => ({
        projectId: project.id,
        role: project.role,
        grants: project.grants,
      })),
    };
  }

  private assertQueueRead(actor: AccessActor): void {
    if (!can(actor, 'server_queue:read', { scope: 'global' })) {
      throw apiError('FORBIDDEN', 403);
    }
  }

  private assertQueueManage(actor: AccessActor): void {
    if (!can(actor, 'server_queue:manage', { scope: 'global' })) {
      throw apiError('FORBIDDEN', 403);
    }
  }

  private requireRunRevision(row: ServerRun, expectedRevision: number): void {
    if (row.revision !== expectedRevision) {
      throw apiError('SERVER_RUN_REVISION_CONFLICT', 409, {
        currentRevision: row.revision,
        currentStatus: row.status,
      });
    }
  }

  private runStateConflict(row: ServerRun): AppError {
    return apiError('SERVER_RUN_STATE_CONFLICT', 409, { currentStatus: row.status });
  }

  private toRunDto(row: ServerRunWithTitle) {
    return {
      id: row.id,
      requestId: row.requestId,
      requestTitle: row.requestTitle,
      project: { id: row.projectId, code: row.projectCode, name: row.projectName },
      mode: row.mode,
      durationMinutes: row.durationMinutes,
      status: row.status,
      queuePosition: row.queuePosition,
      plannedLane: row.plannedLane as 1 | 2 | null,
      plannedStartAt: row.plannedStartAt?.toISOString() ?? null,
      plannedEndAt: row.plannedEndAt?.toISOString() ?? null,
      actualStartAt: row.actualStartAt?.toISOString() ?? null,
      actualEndAt: row.actualEndAt?.toISOString() ?? null,
      blockedAt: row.blockedAt?.toISOString() ?? null,
      blockedReason: row.blockedReason,
      revision: row.revision,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toRunPublicDto(row: ServerRunWithTitle) {
    const {
      queuePosition: _queuePosition,
      plannedLane: _plannedLane,
      ...rest
    } = this.toRunDto(row);
    void _queuePosition;
    void _plannedLane;
    return rest;
  }

  private async recordEvent(
    tx: DatabaseExecutor,
    input: {
      runId: string;
      requestId: string;
      actorUserId: string | null;
      action: ServerRunEventAction;
      fromStatus: ServerRunStatus | null;
      toStatus: ServerRunStatus;
      reason?: string | null;
      snapshot?: Record<string, unknown> | null;
      now: Date;
      httpRequestId: string;
    },
  ): Promise<void> {
    await queries.insertRunEvent(tx, {
      id: randomUUID(),
      runId: input.runId,
      requestId: input.requestId,
      actorUserId: input.actorUserId,
      action: input.action,
      fromStatus: input.fromStatus,
      toStatus: input.toStatus,
      reason: input.reason ?? null,
      snapshot: input.snapshot ?? null,
      createdAt: input.now,
    });
    await writeAuditEvent(
      tx,
      {
        actorUserId: input.actorUserId,
        action: `server_run.${input.action}`,
        targetType: 'server_run',
        targetId: input.runId,
        metadata: {
          requestId: input.requestId,
          fromStatus: input.fromStatus,
          toStatus: input.toStatus,
          ...(input.reason ? { reason: input.reason } : {}),
        },
        requestId: input.httpRequestId,
      },
      input.now,
    );
  }

  private async notifyRequester(
    tx: DatabaseExecutor,
    input: {
      requesterId: string;
      actorUserId: string;
      kind: NotificationKind;
      title: string;
      body?: string | null;
      targetType: NotificationTargetType;
      targetId: string;
      now: Date;
    },
  ): Promise<void> {
    if (input.requesterId === input.actorUserId) return;
    await notifyUsers(tx, {
      userIds: [input.requesterId],
      kind: input.kind,
      title: input.title,
      body: input.body ?? null,
      targetType: input.targetType,
      targetId: input.targetId,
      now: input.now,
    });
  }

  /**
   * Chạy scheduler trong transaction đã khóa hàng đợi: áp placement mới,
   * ghi event cho lượt đổi kế hoạch và tăng phiên bản hàng đợi khi có thay đổi
   * hoặc caller đánh dấu thao tác làm đổi hàng đợi. Lượt bị dời gián tiếp không tăng revision.
   */
  private async runScheduler(
    tx: DatabaseExecutor,
    input: {
      queueState: ServerQueueState;
      actorUserId: string;
      now: Date;
      httpRequestId: string;
      bumpVersion?: boolean;
      extraActive?: ActiveServerRun[];
    },
  ): Promise<{ placements: DomainPlacement[]; queueVersion: number }> {
    const pendingRows = await queries.listPendingRuns(tx);
    const activeRows = await queries.listActiveRuns(tx);
    const result = scheduleServerQueue({
      now: input.now,
      pending: pendingRows.map((row) => ({
        id: row.id,
        durationMinutes: row.durationMinutes,
        queuePosition: row.queuePosition!,
      })),
      active: [
        ...activeRows.map((row) => ({
          id: row.id,
          lane: row.plannedLane!,
          plannedEndAt: row.plannedEndAt!,
        })),
        ...(input.extraActive ?? []),
      ],
    });
    const placementById = new Map(result.placements.map((p) => [p.runId, p]));
    const requestCache = new Map<string, Awaited<ReturnType<typeof queries.findRequestById>>>();
    const loadRequest = async (requestId: string) => {
      if (!requestCache.has(requestId)) {
        requestCache.set(requestId, await queries.findRequestById(tx, requestId));
      }
      return requestCache.get(requestId) ?? null;
    };

    let changed = false;
    for (const row of pendingRows) {
      const placement = placementById.get(row.id) ?? null;
      const requestRow = await loadRequest(row.requestId);
      if (placement) {
        const after = snapshotOfPlacement(placement);
        if (row.status === 'queued') {
          await queries.updateRunPlacement(
            tx,
            row.id,
            {
              status: 'scheduled',
              plannedLane: placement.lane,
              plannedStartAt: placement.startsAt,
              plannedEndAt: placement.endsAt,
            },
            input.now,
          );
          await this.recordEvent(tx, {
            runId: row.id,
            requestId: row.requestId,
            actorUserId: input.actorUserId,
            action: 'placed',
            fromStatus: 'queued',
            toStatus: 'scheduled',
            snapshot: { after },
            now: input.now,
            httpRequestId: input.httpRequestId,
          });
          if (requestRow) {
            await this.notifyRequester(tx, {
              requesterId: requestRow.requesterId,
              actorUserId: input.actorUserId,
              kind: 'server_run_placed',
              title: 'Lượt Server đã được xếp lịch',
              body: `${requestRow.title} · ${placement.startsAt.toISOString()}`,
              targetType: 'server_run',
              targetId: row.id,
              now: input.now,
            });
          }
          changed = true;
        } else if (
          row.plannedLane !== placement.lane ||
          row.plannedStartAt?.getTime() !== placement.startsAt.getTime() ||
          row.plannedEndAt?.getTime() !== placement.endsAt.getTime()
        ) {
          const before = snapshotOf(row);
          await queries.updateRunPlacement(
            tx,
            row.id,
            {
              plannedLane: placement.lane,
              plannedStartAt: placement.startsAt,
              plannedEndAt: placement.endsAt,
            },
            input.now,
          );
          await this.recordEvent(tx, {
            runId: row.id,
            requestId: row.requestId,
            actorUserId: input.actorUserId,
            action: 'rescheduled',
            fromStatus: 'scheduled',
            toStatus: 'scheduled',
            snapshot: { before, after },
            now: input.now,
            httpRequestId: input.httpRequestId,
          });
          if (requestRow) {
            await this.notifyRequester(tx, {
              requesterId: requestRow.requesterId,
              actorUserId: input.actorUserId,
              kind: 'server_run_moved',
              title: 'Lịch lượt Server đã thay đổi',
              body: requestRow.title,
              targetType: 'server_run',
              targetId: row.id,
              now: input.now,
            });
          }
          changed = true;
        }
      } else if (row.status === 'scheduled') {
        const before = snapshotOf(row);
        await queries.updateRunPlacement(
          tx,
          row.id,
          { status: 'queued', plannedLane: null, plannedStartAt: null, plannedEndAt: null },
          input.now,
        );
        await this.recordEvent(tx, {
          runId: row.id,
          requestId: row.requestId,
          actorUserId: input.actorUserId,
          action: 'unplaced',
          fromStatus: 'scheduled',
          toStatus: 'queued',
          snapshot: { before },
          now: input.now,
          httpRequestId: input.httpRequestId,
        });
        if (requestRow) {
          await this.notifyRequester(tx, {
            requesterId: requestRow.requesterId,
            actorUserId: input.actorUserId,
            kind: 'server_run_unplaced',
            title: 'Lượt Server chưa có chỗ trong lịch',
            body: requestRow.title,
            targetType: 'server_run',
            targetId: row.id,
            now: input.now,
          });
        }
        changed = true;
      }
    }

    let queueVersion = input.queueState.version;
    if (changed || input.bumpVersion) {
      queueVersion = await queries.bumpQueueVersion(tx, input.queueState, input.now);
    }
    return { placements: result.placements, queueVersion };
  }

  async lockQueueState(tx: DatabaseExecutor, now: Date): Promise<ServerQueueState> {
    return queries.lockQueueState(tx, now);
  }

  async acceptServerRun(tx: DatabaseExecutor, ctx: ServerQueueHookContext): Promise<ServerRun> {
    const existing = await queries.findRunByRequestId(tx, ctx.request.id);
    if (existing) {
      throw apiError('SERVER_RUN_STATE_CONFLICT', 409, { currentStatus: existing.status });
    }
    const position = (await queries.maxQueuePosition(tx)) + 1;
    const runId = randomUUID();
    await queries.insertRun(tx, {
      id: runId,
      requestId: ctx.request.id,
      projectId: ctx.request.projectId,
      mode: ctx.request.mode as ServerRun['mode'],
      durationMinutes: ctx.request.durationMinutes!,
      status: 'queued',
      queuePosition: position,
      plannedLane: null,
      plannedStartAt: null,
      plannedEndAt: null,
      actualStartAt: null,
      actualEndAt: null,
      blockedAt: null,
      blockedReason: null,
      revision: 1,
      createdAt: ctx.now,
      updatedAt: ctx.now,
    });
    await this.recordEvent(tx, {
      runId,
      requestId: ctx.request.id,
      actorUserId: ctx.actorUserId,
      action: 'created',
      fromStatus: null,
      toStatus: 'queued',
      now: ctx.now,
      httpRequestId: ctx.httpRequestId,
    });
    await this.runScheduler(tx, {
      queueState: ctx.queueState,
      actorUserId: ctx.actorUserId,
      now: ctx.now,
      httpRequestId: ctx.httpRequestId,
      bumpVersion: true,
    });
    await this.notifyRequester(tx, {
      requesterId: ctx.request.requesterId,
      actorUserId: ctx.actorUserId,
      kind: 'request_accepted',
      title: 'Yêu cầu đã được tiếp nhận',
      body: ctx.request.title,
      targetType: 'request',
      targetId: ctx.request.id,
      now: ctx.now,
    });
    const fresh = await queries.findRunById(tx, runId);
    return fresh!;
  }

  private async cancelRunLocked(
    tx: DatabaseExecutor,
    input: {
      queueState: ServerQueueState;
      run: ServerRun;
      request: { id: string; requesterId: string; title: string };
      actorUserId: string;
      reason: string;
      now: Date;
      httpRequestId: string;
    },
  ): Promise<{ run: ServerRunWithTitle; queueVersion: number; placements: DomainPlacement[] }> {
    const run = input.run;
    if (run.status === 'in_progress') {
      throw apiError('REQUEST_CANCEL_BLOCKED', 409, {
        currentStatus: 'accepted',
        serverRunStatus: run.status,
      });
    }
    const before = snapshotOf(run);
    const applied = await queries.applyRunMutation(
      tx,
      run.id,
      run.revision,
      {
        status: 'cancelled',
        queuePosition: null,
        plannedLane: null,
        plannedStartAt: null,
        plannedEndAt: null,
        blockedAt: null,
        blockedReason: null,
      },
      input.now,
    );
    if (!applied) this.requireRunRevision(run, run.revision);
    await this.recordEvent(tx, {
      runId: run.id,
      requestId: run.requestId,
      actorUserId: input.actorUserId,
      action: 'cancelled',
      fromStatus: run.status,
      toStatus: 'cancelled',
      reason: input.reason,
      snapshot: { before },
      now: input.now,
      httpRequestId: input.httpRequestId,
    });
    await this.notifyRequester(tx, {
      requesterId: input.request.requesterId,
      actorUserId: input.actorUserId,
      kind: 'server_run_cancelled',
      title: 'Lượt Server đã bị hủy',
      body: input.request.title,
      targetType: 'server_run',
      targetId: run.id,
      now: input.now,
    });
    const remaining = await queries.listPendingRuns(tx);
    for (let i = 0; i < remaining.length; i += 1) {
      if (remaining[i]!.queuePosition !== i + 1) {
        await queries.updateRunPlacement(tx, remaining[i]!.id, { queuePosition: i + 1 }, input.now);
      }
    }
    const scheduled = await this.runScheduler(tx, {
      queueState: input.queueState,
      actorUserId: input.actorUserId,
      now: input.now,
      httpRequestId: input.httpRequestId,
      bumpVersion: true,
    });
    const fresh = await queries.findRunById(tx, run.id);
    return { run: fresh!, queueVersion: scheduled.queueVersion, placements: scheduled.placements };
  }

  async cancelServerRun(
    tx: DatabaseExecutor,
    ctx: ServerQueueHookContext & { reason: string },
  ): Promise<ServerRun | null> {
    const run = await queries.lockRunByRequestId(tx, ctx.request.id);
    if (!run) return null;
    if (run.status === 'completed' || run.status === 'cancelled') return run;
    const result = await this.cancelRunLocked(tx, {
      queueState: ctx.queueState,
      run,
      request: ctx.request,
      actorUserId: ctx.actorUserId,
      reason: ctx.reason,
      now: ctx.now,
      httpRequestId: ctx.httpRequestId,
    });
    return result.run;
  }

  async getQueue(user: AuthUser, query: ServerQueueQuery): Promise<ServerQueueResponse> {
    const actor = await this.buildActor(user);
    this.assertQueueRead(actor);
    const now = this.now();
    const from = new Date(query.from);
    const to = new Date(query.to);
    const [pendingRows, activeRows, rows, queueVersion] = await Promise.all([
      queries.listPendingRuns(this.db),
      queries.listActiveRuns(this.db),
      queries.listRunsInRange(this.db, { from, to }),
      queries.getQueueVersion(this.db, now),
    ]);
    // Kế hoạch hiển thị tươi theo `now` nhưng không ghi (đặc tả §5.7).
    const virtual = scheduleServerQueue({
      now,
      pending: pendingRows.map((row) => ({
        id: row.id,
        durationMinutes: row.durationMinutes,
        queuePosition: row.queuePosition!,
      })),
      active: activeRows.map((row) => ({
        id: row.id,
        lane: row.plannedLane!,
        plannedEndAt: row.plannedEndAt!,
      })),
    });
    const placementById = new Map(virtual.placements.map((p) => [p.runId, p]));
    const runs = rows.map((row) => {
      if (row.status === 'queued' || row.status === 'scheduled') {
        const placement = placementById.get(row.id);
        if (placement) {
          return this.toRunDto({
            ...row,
            status: 'scheduled',
            plannedLane: placement.lane,
            plannedStartAt: placement.startsAt,
            plannedEndAt: placement.endsAt,
          });
        }
        return this.toRunDto({
          ...row,
          status: 'queued',
          plannedLane: null,
          plannedStartAt: null,
          plannedEndAt: null,
        });
      }
      return this.toRunDto(row);
    });
    return {
      queueVersion,
      from: query.from,
      to: query.to,
      computedAt: now.toISOString(),
      runs,
    };
  }

  private validatePermutation(orderedRunIds: string[], pendingIds: string[]): void {
    const orderedSet = new Set(orderedRunIds);
    const valid =
      orderedRunIds.length === pendingIds.length &&
      orderedSet.size === orderedRunIds.length &&
      pendingIds.every((id) => orderedSet.has(id));
    if (!valid) throw apiError('QUEUE_ORDER_INVALID', 400);
  }

  private buildChanges(
    orderedRunIds: string[],
    beforeById: Map<string, PlacementSnapshot>,
    placements: DomainPlacement[],
  ): QueueReorderChange[] {
    const afterById = new Map(placements.map((p) => [p.runId, snapshotOfPlacement(p)]));
    return orderedRunIds.map((runId) => {
      const before = beforeById.get(runId) ?? { lane: null, startsAt: null, endsAt: null };
      const after = afterById.get(runId) ?? { lane: null, startsAt: null, endsAt: null };
      let kind: QueueReorderChange['kind'] = 'unchanged';
      if (before.lane === null && after.lane !== null) kind = 'placed';
      else if (before.lane !== null && after.lane === null) kind = 'unplaced';
      else if (
        before.lane !== after.lane ||
        before.startsAt !== after.startsAt ||
        before.endsAt !== after.endsAt
      ) {
        kind = 'moved';
      }
      return { runId, kind, before, after };
    });
  }

  async reorderPreview(user: AuthUser, input: ReorderPreview): Promise<QueueReorderResult> {
    const actor = await this.buildActor(user);
    this.assertQueueManage(actor);
    const now = this.now();
    const pendingRows = await queries.listPendingRuns(this.db);
    this.validatePermutation(
      input.orderedRunIds,
      pendingRows.map((row) => row.id),
    );
    const pendingById = new Map(pendingRows.map((row) => [row.id, row]));
    const beforeById = new Map(pendingRows.map((row) => [row.id, snapshotOf(row)]));
    const activeRows = await queries.listActiveRuns(this.db);
    const baseVersion = await queries.getQueueVersion(this.db, now);
    const virtual = scheduleServerQueue({
      now,
      pending: input.orderedRunIds.map((id, index) => {
        const row = pendingById.get(id)!;
        return { id: row.id, durationMinutes: row.durationMinutes, queuePosition: index + 1 };
      }),
      active: activeRows.map((row) => ({
        id: row.id,
        lane: row.plannedLane!,
        plannedEndAt: row.plannedEndAt!,
      })),
    });
    return {
      baseVersion,
      resultVersion: baseVersion + 1,
      computedAt: now.toISOString(),
      placements: virtual.placements.map(toPlacementDto),
      changes: this.buildChanges(input.orderedRunIds, beforeById, virtual.placements),
      unplacedRunIds: virtual.unplacedRunIds,
    };
  }

  async reorder(
    user: AuthUser,
    input: ReorderConfirm,
    httpRequestId: string,
  ): Promise<QueueReorderResult> {
    const actor = await this.buildActor(user);
    this.assertQueueManage(actor);
    const now = this.now();
    return this.db.transaction(async (tx) => {
      const state = await queries.lockQueueState(tx, now);
      const pendingRows = await queries.listPendingRuns(tx);
      this.validatePermutation(
        input.orderedRunIds,
        pendingRows.map((row) => row.id),
      );
      if (state.version !== input.expectedQueueVersion) {
        throw apiError('SERVER_QUEUE_VERSION_CHANGED', 409, {
          currentQueueVersion: state.version,
        });
      }
      const beforeById = new Map(pendingRows.map((row) => [row.id, snapshotOf(row)]));
      const pendingById = new Map(pendingRows.map((row) => [row.id, row]));
      for (let index = 0; index < input.orderedRunIds.length; index += 1) {
        const row = pendingById.get(input.orderedRunIds[index]!)!;
        if (row.queuePosition !== index + 1) {
          await queries.updateRunPlacement(tx, row.id, { queuePosition: index + 1 }, now);
          await this.recordEvent(tx, {
            runId: row.id,
            requestId: row.requestId,
            actorUserId: user.id,
            action: 'reordered',
            fromStatus: row.status,
            toStatus: row.status,
            reason: input.reason,
            snapshot: {
              before: { queuePosition: row.queuePosition },
              after: { queuePosition: index + 1 },
            },
            now,
            httpRequestId,
          });
        }
      }
      const scheduled = await this.runScheduler(tx, {
        queueState: state,
        actorUserId: user.id,
        now,
        httpRequestId,
        bumpVersion: true,
      });
      const placedIds = new Set(scheduled.placements.map((p) => p.runId));
      return {
        baseVersion: state.version,
        resultVersion: scheduled.queueVersion,
        computedAt: now.toISOString(),
        placements: scheduled.placements.map(toPlacementDto),
        changes: this.buildChanges(input.orderedRunIds, beforeById, scheduled.placements),
        unplacedRunIds: input.orderedRunIds.filter((id) => !placedIds.has(id)),
      } satisfies QueueReorderResult;
    });
  }

  private async lockRunForAction(
    tx: DatabaseExecutor,
    user: AuthUser,
    runId: string,
    expectedRevision: number,
    action: 'start' | 'block' | 'requeue' | 'complete',
  ): Promise<{ queueState: ServerQueueState; run: ServerRunWithTitle }> {
    const actor = await this.buildActor(user);
    this.assertQueueManage(actor);
    void actor;
    const queueState = await queries.lockQueueState(tx, this.now());
    const run = await queries.lockRunById(tx, runId);
    if (!run) throw apiError('SERVER_RUN_NOT_FOUND', 404);
    this.requireRunRevision(run, expectedRevision);
    if (!canTransitionServerRun(run.status, action)) throw this.runStateConflict(run);
    return { queueState, run };
  }

  private actionResponse(
    run: ServerRunWithTitle,
    queueVersion: number,
    placements: DomainPlacement[],
  ): ServerRunActionResponse {
    return { run: this.toRunDto(run), queueVersion, placements: placements.map(toPlacementDto) };
  }

  async startRun(
    user: AuthUser,
    runId: string,
    input: StartServerRun,
    httpRequestId: string,
  ): Promise<ServerRunActionResponse> {
    const now = this.now();
    return this.db.transaction(async (tx) => {
      const { queueState, run } = await this.lockRunForAction(
        tx,
        user,
        runId,
        input.expectedRevision,
        'start',
      );
      const lane = run.plannedLane!;
      const [laneBusyCount, scheduledInLane] = await Promise.all([
        queries.countActiveInLane(tx, lane, run.id),
        queries.listScheduledInLane(tx, lane),
      ]);
      const block = getServerRunStartBlock(
        {
          status: run.status,
          plannedStartAt: run.plannedStartAt,
          laneBusy: laneBusyCount > 0,
          isHeadOfLane: scheduledInLane[0]?.id === run.id,
        },
        now,
      );
      if (block === 'NOT_DUE')
        throw apiError('SERVER_RUN_NOT_DUE', 409, { currentStatus: run.status });
      if (block === 'LANE_BUSY')
        throw apiError('SERVER_LANE_BUSY', 409, { currentStatus: run.status });
      if (block === 'NOT_HEAD')
        throw apiError('SERVER_RUN_NOT_HEAD', 409, { currentStatus: run.status });
      if (block === 'NOT_SCHEDULED') throw this.runStateConflict(run);

      const plannedEndAt = new Date(now.getTime() + run.durationMinutes * 60_000);
      const applied = await queries.applyRunMutation(
        tx,
        run.id,
        run.revision,
        {
          status: 'in_progress',
          actualStartAt: now,
          plannedStartAt: now,
          plannedEndAt,
          queuePosition: null,
          blockedAt: null,
          blockedReason: null,
        },
        now,
      );
      if (!applied) this.requireRunRevision(run, input.expectedRevision);
      await this.recordEvent(tx, {
        runId: run.id,
        requestId: run.requestId,
        actorUserId: user.id,
        action: 'started',
        fromStatus: 'scheduled',
        toStatus: 'in_progress',
        snapshot: {
          after: { lane, startsAt: now.toISOString(), endsAt: plannedEndAt.toISOString() },
        },
        now,
        httpRequestId,
      });
      const requestRow = await queries.findRequestById(tx, run.requestId);
      if (requestRow) {
        await this.notifyRequester(tx, {
          requesterId: requestRow.requesterId,
          actorUserId: user.id,
          kind: 'server_run_started',
          title: 'Lượt Server đã bắt đầu',
          body: requestRow.title,
          targetType: 'server_run',
          targetId: run.id,
          now,
        });
      }
      const scheduled = await this.runScheduler(tx, {
        queueState,
        actorUserId: user.id,
        now,
        httpRequestId,
        bumpVersion: true,
      });
      const fresh = await queries.findRunById(tx, run.id);
      return this.actionResponse(fresh!, scheduled.queueVersion, scheduled.placements);
    });
  }

  async blockRun(
    user: AuthUser,
    runId: string,
    input: BlockServerRun,
    httpRequestId: string,
  ): Promise<ServerRunActionResponse> {
    const now = this.now();
    return this.db.transaction(async (tx) => {
      const { queueState, run } = await this.lockRunForAction(
        tx,
        user,
        runId,
        input.expectedRevision,
        'block',
      );
      const before = snapshotOf(run);
      const applied = await queries.applyRunMutation(
        tx,
        run.id,
        run.revision,
        {
          status: 'blocked',
          blockedAt: now,
          blockedReason: input.reason,
          queuePosition: null,
          plannedLane: null,
          plannedStartAt: null,
          plannedEndAt: null,
        },
        now,
      );
      if (!applied) this.requireRunRevision(run, input.expectedRevision);
      await this.recordEvent(tx, {
        runId: run.id,
        requestId: run.requestId,
        actorUserId: user.id,
        action: 'blocked',
        fromStatus: 'in_progress',
        toStatus: 'blocked',
        reason: input.reason,
        snapshot: { before },
        now,
        httpRequestId,
      });
      const requestRow = await queries.findRequestById(tx, run.requestId);
      if (requestRow) {
        await this.notifyRequester(tx, {
          requesterId: requestRow.requesterId,
          actorUserId: user.id,
          kind: 'server_run_blocked',
          title: 'Lượt Server tạm dừng',
          body: requestRow.title,
          targetType: 'server_run',
          targetId: run.id,
          now,
        });
      }
      const scheduled = await this.runScheduler(tx, {
        queueState,
        actorUserId: user.id,
        now,
        httpRequestId,
        bumpVersion: true,
      });
      const fresh = await queries.findRunById(tx, run.id);
      return this.actionResponse(fresh!, scheduled.queueVersion, scheduled.placements);
    });
  }

  async requeueRun(
    user: AuthUser,
    runId: string,
    input: RequeueServerRun,
    httpRequestId: string,
  ): Promise<ServerRunActionResponse> {
    const now = this.now();
    return this.db.transaction(async (tx) => {
      const { queueState, run } = await this.lockRunForAction(
        tx,
        user,
        runId,
        input.expectedRevision,
        'requeue',
      );
      const position = (await queries.maxQueuePosition(tx)) + 1;
      const applied = await queries.applyRunMutation(
        tx,
        run.id,
        run.revision,
        { status: 'queued', queuePosition: position, blockedAt: null, blockedReason: null },
        now,
      );
      if (!applied) this.requireRunRevision(run, input.expectedRevision);
      await this.recordEvent(tx, {
        runId: run.id,
        requestId: run.requestId,
        actorUserId: user.id,
        action: 'requeued',
        fromStatus: 'blocked',
        toStatus: 'queued',
        now,
        httpRequestId,
      });
      const scheduled = await this.runScheduler(tx, {
        queueState,
        actorUserId: user.id,
        now,
        httpRequestId,
        bumpVersion: true,
      });
      const fresh = await queries.findRunById(tx, run.id);
      return this.actionResponse(fresh!, scheduled.queueVersion, scheduled.placements);
    });
  }

  async completeRun(
    user: AuthUser,
    runId: string,
    input: CompleteServerRun,
    httpRequestId: string,
  ): Promise<ServerRunActionResponse> {
    const now = this.now();
    return this.db.transaction(async (tx) => {
      const { queueState, run } = await this.lockRunForAction(
        tx,
        user,
        runId,
        input.expectedRevision,
        'complete',
      );
      const before = snapshotOf(run);
      const oldLane = run.plannedLane!;
      const applied = await queries.applyRunMutation(
        tx,
        run.id,
        run.revision,
        {
          status: 'completed',
          actualEndAt: now,
          queuePosition: null,
          plannedLane: null,
          plannedStartAt: null,
          plannedEndAt: null,
          blockedAt: null,
          blockedReason: null,
        },
        now,
      );
      if (!applied) this.requireRunRevision(run, input.expectedRevision);
      await this.recordEvent(tx, {
        runId: run.id,
        requestId: run.requestId,
        actorUserId: user.id,
        action: 'completed',
        fromStatus: 'in_progress',
        toStatus: 'completed',
        snapshot: { before },
        now,
        httpRequestId,
      });

      const requestRow = await queries.lockRequestById(tx, run.requestId);
      if (requestRow) {
        await this.recordRequestTransition(tx, {
          requestRow,
          actorUserId: user.id,
          now,
          httpRequestId,
          toStatus: 'completed',
        });
        await this.notifyRequester(tx, {
          requesterId: requestRow.requesterId,
          actorUserId: user.id,
          kind: 'server_run_completed',
          title: 'Lượt Server đã hoàn tất',
          body: requestRow.title,
          targetType: 'server_run',
          targetId: run.id,
          now,
        });
      }

      const scheduled = await this.runScheduler(tx, {
        queueState,
        actorUserId: user.id,
        now,
        httpRequestId,
        bumpVersion: true,
        // Giữ khoảng nghỉ 15 phút sau giờ hoàn tất thực tế trước khi xếp lượt sau cùng làn.
        extraActive: [{ id: run.id, lane: oldLane, plannedEndAt: now }],
      });
      const fresh = await queries.findRunById(tx, run.id);
      return this.actionResponse(fresh!, scheduled.queueVersion, scheduled.placements);
    });
  }

  async cancelRun(
    user: AuthUser,
    runId: string,
    input: CancelServerRun,
    httpRequestId: string,
  ): Promise<ServerRunActionResponse> {
    const actor = await this.buildActor(user);
    const now = this.now();
    return this.db.transaction(async (tx) => {
      const queueState = await queries.lockQueueState(tx, now);
      const run = await queries.lockRunById(tx, runId);
      if (!run) throw apiError('SERVER_RUN_NOT_FOUND', 404);
      const requestRow = await queries.lockRequestById(tx, run.requestId);
      if (!requestRow) throw apiError('SERVER_RUN_NOT_FOUND', 404);
      const target = {
        scope: 'request' as const,
        projectId: requestRow.projectId,
        ownerId: requestRow.requesterId,
        status: requestRow.status,
      };
      if (!can(actor, 'request:read', target)) throw apiError('SERVER_RUN_NOT_FOUND', 404);
      if (!can(actor, 'request:cancel', target)) throw apiError('FORBIDDEN', 403);
      this.requireRunRevision(run, input.expectedRevision);
      if (!canTransitionRequest(requestRow.kind, requestRow.status, 'cancel')) {
        throw apiError('REQUEST_STATE_CONFLICT', 409, { currentStatus: requestRow.status });
      }
      const result = await this.cancelRunLocked(tx, {
        queueState,
        run,
        request: requestRow,
        actorUserId: user.id,
        reason: input.reason,
        now,
        httpRequestId,
      });
      await this.recordRequestTransition(tx, {
        requestRow,
        actorUserId: user.id,
        now,
        httpRequestId,
        toStatus: 'cancelled',
        reason: input.reason,
      });
      await this.notifyRequester(tx, {
        requesterId: requestRow.requesterId,
        actorUserId: user.id,
        kind: 'request_cancelled',
        title: 'Yêu cầu đã bị hủy',
        body: requestRow.title,
        targetType: 'request',
        targetId: requestRow.id,
        now,
      });
      return this.actionResponse(result.run, result.queueVersion, result.placements);
    });
  }

  /** Chuyển trạng thái yêu cầu kèm sự kiện + audit trong tx của lượt (hoàn tất/hủy từ bảng Hàng đợi). */
  private async recordRequestTransition(
    tx: DatabaseExecutor,
    input: {
      requestRow: RequestRow;
      actorUserId: string;
      now: Date;
      httpRequestId: string;
      toStatus: 'completed' | 'cancelled';
      reason?: string;
    },
  ): Promise<void> {
    const { requestRow } = input;
    await queries.updateRequestById(
      tx,
      requestRow.id,
      {
        status: input.toStatus,
        revision: requestRow.revision + 1,
        ...(input.toStatus === 'completed'
          ? { completedAt: input.now, completedBy: input.actorUserId }
          : {
              cancelledAt: input.now,
              cancelledBy: input.actorUserId,
              cancelReason: input.reason ?? null,
            }),
      },
      input.now,
    );
    await queries.insertRequestEvent(tx, {
      id: randomUUID(),
      requestId: requestRow.id,
      actorUserId: input.actorUserId,
      action: input.toStatus,
      fromStatus: requestRow.status,
      toStatus: input.toStatus,
      changedFields: null,
      reason: input.reason ?? null,
      createdAt: input.now,
    });
    await writeAuditEvent(
      tx,
      {
        actorUserId: input.actorUserId,
        action: `request.${input.toStatus}`,
        targetType: 'request',
        targetId: requestRow.id,
        metadata: {
          kind: requestRow.kind,
          fromStatus: requestRow.status,
          toStatus: input.toStatus,
        },
        requestId: input.httpRequestId,
      },
      input.now,
    );
  }

  private async visibleRun(
    actor: AccessActor,
    run: ServerRunWithTitle,
  ): Promise<{ full: boolean }> {
    const project = await queries.findProjectById(this.db, run.projectId);
    if (!project) throw apiError('SERVER_RUN_NOT_FOUND', 404);
    if (project.status === 'archived' && !canReadArchivedProject(actor)) {
      throw apiError('SERVER_RUN_NOT_FOUND', 404);
    }
    if (can(actor, 'server_queue:read', { scope: 'global' })) return { full: true };
    const requestRow = await queries.findRequestById(this.db, run.requestId);
    if (!requestRow) throw apiError('SERVER_RUN_NOT_FOUND', 404);
    const readable = can(actor, 'request:read', {
      scope: 'request',
      projectId: requestRow.projectId,
      ownerId: requestRow.requesterId,
      status: requestRow.status,
    });
    if (!readable) throw apiError('SERVER_RUN_NOT_FOUND', 404);
    return { full: false };
  }

  async getRun(user: AuthUser, runId: string): Promise<ServerRunDetail> {
    const actor = await this.buildActor(user);
    const run = await queries.findRunById(this.db, runId);
    if (!run) throw apiError('SERVER_RUN_NOT_FOUND', 404);
    const { full } = await this.visibleRun(actor, run);
    return full ? this.toRunDto(run) : this.toRunPublicDto(run);
  }

  /** Lượt của một yêu cầu cho khối chi tiết: đầy đủ với `server_queue:read`, lược bỏ trường hàng đợi nếu chỉ có `request:read`. */
  async getRunByRequest(user: AuthUser, requestId: string): Promise<ServerRunDetail> {
    const actor = await this.buildActor(user);
    const requestRow = await queries.findRequestById(this.db, requestId);
    if (!requestRow) throw apiError('NOT_FOUND', 404);
    const project = await queries.findProjectById(this.db, requestRow.projectId);
    if (!project) throw apiError('NOT_FOUND', 404);
    if (project.status === 'archived' && !canReadArchivedProject(actor)) {
      throw apiError('NOT_FOUND', 404);
    }
    const full = can(actor, 'server_queue:read', { scope: 'global' });
    if (!full) {
      const readable = can(actor, 'request:read', {
        scope: 'request',
        projectId: requestRow.projectId,
        ownerId: requestRow.requesterId,
        status: requestRow.status,
      });
      if (!readable) throw apiError('NOT_FOUND', 404);
    }
    const run = await queries.findRunByRequestId(this.db, requestId);
    if (!run) throw apiError('SERVER_RUN_NOT_FOUND', 404);
    const runWithTitle = await queries.findRunById(this.db, run.id);
    return full ? this.toRunDto(runWithTitle!) : this.toRunPublicDto(runWithTitle!);
  }

  async getRunHistory(
    user: AuthUser,
    runId: string,
    query: { page: number; pageSize: number },
  ): Promise<ServerRunHistoryResponse> {
    const actor = await this.buildActor(user);
    const run = await queries.findRunById(this.db, runId);
    if (!run) throw apiError('SERVER_RUN_NOT_FOUND', 404);
    const { full } = await this.visibleRun(actor, run);
    const { items, total } = await queries.listRunEvents(
      this.db,
      runId,
      query.page,
      query.pageSize,
    );
    const summaries = await queries.findUserSummariesByIds(
      this.db,
      items.map((item) => item.actorUserId).filter((id): id is string => Boolean(id)),
    );
    return {
      items: items.map((item) => ({
        id: item.id,
        action: item.action as ServerRunHistoryResponse['items'][number]['action'],
        fromStatus: item.fromStatus as ServerRunHistoryResponse['items'][number]['fromStatus'],
        toStatus: item.toStatus as ServerRunHistoryResponse['items'][number]['toStatus'],
        actor: item.actorUserId ? (summaries.get(item.actorUserId) ?? null) : null,
        reason: item.reason,
        // Snapshot chứa làn/vị trí: chỉ người có server_queue:read mới thấy (I11).
        snapshot: full ? item.snapshot : redactQueueSnapshot(item.snapshot),
        createdAt: item.createdAt.toISOString(),
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  private toEvidenceDto(
    row: EvidenceFile,
    uploadedBy: { id: string; email: string; displayName: string },
  ): EvidenceFileDto {
    return {
      id: row.id,
      runId: row.runId,
      requestId: row.requestId,
      projectId: row.projectId,
      filename: row.filename,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      sha256: row.sha256,
      uploadedBy,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listEvidence(user: AuthUser, runId: string): Promise<EvidenceListResponse> {
    const actor = await this.buildActor(user);
    const run = await queries.findRunById(this.db, runId);
    if (!run) throw apiError('SERVER_RUN_NOT_FOUND', 404);
    await this.visibleRun(actor, run);
    const rows = await queries.listEvidenceByRun(this.db, runId);
    const summaries = await queries.findUserSummariesByIds(
      this.db,
      rows.map((row) => row.uploadedBy),
    );
    return {
      items: rows.map((row) =>
        this.toEvidenceDto(
          row,
          summaries.get(row.uploadedBy) ?? { id: row.uploadedBy, email: '', displayName: '' },
        ),
      ),
    };
  }

  async uploadEvidence(
    user: AuthUser,
    runId: string,
    file: { filename: string; stream: Readable },
    httpRequestId: string,
  ): Promise<EvidenceFileDto> {
    const actor = await this.buildActor(user);
    this.assertQueueManage(actor);
    const now = this.now();
    const existingRun = await queries.findRunById(this.db, runId);
    if (!existingRun) throw apiError('SERVER_RUN_NOT_FOUND', 404);
    if (!EVIDENCE_UPLOAD_STATUSES.includes(existingRun.status)) {
      throw this.runStateConflict(existingRun);
    }

    const evidenceId = randomUUID();
    const storageKey = `${runId}/${evidenceId}`;
    const hash = createHash('sha256');
    let size = 0;
    let head = Buffer.alloc(0);
    // Tap dạng async generator: pipeline hủy mọi tầng sạch sẽ khi vượt giới hạn
    // hoặc stream nguồn lỗi (không dùng pipe() thủ công vì không chuyển tiếp lỗi).
    const tapped = async function* tappedChunks(): AsyncGenerator<Buffer> {
      for await (const chunk of file.stream) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
        size += buffer.length;
        if (size > EVIDENCE_MAX_BYTES) {
          throw apiError('EVIDENCE_TOO_LARGE', 400);
        }
        hash.update(buffer);
        if (head.length < 12) {
          head = Buffer.concat([head, buffer.subarray(0, 12 - head.length)]);
        }
        yield buffer;
      }
    };

    try {
      await this.storage.save(storageKey, tapped());
    } catch (error) {
      await this.storage.delete(storageKey);
      if ((error as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') {
        throw apiError('EVIDENCE_TOO_LARGE', 400);
      }
      throw error;
    }

    const mimeType = detectEvidenceMime(head);
    if (!mimeType) {
      await this.storage.delete(storageKey);
      throw apiError('EVIDENCE_TYPE_NOT_ALLOWED', 400);
    }

    const filename = sanitizeEvidenceFilename(file.filename);
    const sha256 = hash.digest('hex');
    try {
      return await this.db.transaction(async (tx) => {
        const run = await queries.lockRunById(tx, runId);
        if (!run) throw apiError('SERVER_RUN_NOT_FOUND', 404);
        if (!EVIDENCE_UPLOAD_STATUSES.includes(run.status)) {
          throw this.runStateConflict(run);
        }
        const currentCount = await queries.countEvidenceByRun(tx, runId);
        if (currentCount >= EVIDENCE_MAX_COUNT_PER_RUN) {
          throw apiError('EVIDENCE_LIMIT_REACHED', 409, { currentCount });
        }
        await queries.insertEvidence(tx, {
          id: evidenceId,
          runId,
          requestId: run.requestId,
          projectId: run.projectId,
          storageKey,
          filename,
          mimeType,
          sizeBytes: size,
          sha256,
          uploadedBy: user.id,
          createdAt: now,
        });
        await writeAuditEvent(
          tx,
          {
            actorUserId: user.id,
            action: 'evidence.uploaded',
            targetType: 'evidence_file',
            targetId: evidenceId,
            metadata: { runId, requestId: run.requestId, mimeType, sizeBytes: size },
            requestId: httpRequestId,
          },
          now,
        );
        return this.toEvidenceDto(
          {
            id: evidenceId,
            runId,
            requestId: run.requestId,
            projectId: run.projectId,
            storageKey,
            filename,
            mimeType,
            sizeBytes: size,
            sha256,
            uploadedBy: user.id,
            createdAt: now,
          },
          { id: user.id, email: user.email, displayName: user.displayName },
        );
      });
    } catch (error) {
      await this.storage.delete(storageKey);
      throw error;
    }
  }

  async downloadEvidence(
    user: AuthUser,
    evidenceId: string,
  ): Promise<{ stream: Readable; filename: string; mimeType: string; sizeBytes: number }> {
    const actor = await this.buildActor(user);
    const evidence = await queries.findEvidenceById(this.db, evidenceId);
    if (!evidence) throw apiError('NOT_FOUND', 404);
    const run = await queries.findRunById(this.db, evidence.runId);
    if (!run) throw apiError('SERVER_RUN_NOT_FOUND', 404);
    await this.visibleRun(actor, run);
    return {
      stream: this.storage.createReadStream(evidence.storageKey),
      filename: evidence.filename,
      mimeType: evidence.mimeType,
      sizeBytes: evidence.sizeBytes,
    };
  }
}
