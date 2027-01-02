import { createHash, randomUUID } from 'node:crypto';
import { can, canReadArchivedProject, type AccessActor } from '@aether/access';
import type {
  CancelQaSession,
  CompleteQaSession,
  CreateQaSession,
  QaSession as QaSessionDto,
  QaSessionListResponse,
  ScheduleQuery,
  ScheduleResponse,
  UpdateQaSession,
} from '@aether/contracts';
import type { Database, Project, QaSession, User } from '@aether/db';
import {
  canEditQaSessionNote,
  canTransitionQaSession,
  getQaSessionTimeError,
} from '@aether/domain';
import { writeAuditEvent } from '../../lib/audit.js';
import { apiError, type AppError } from '../../lib/errors.js';
import { notifyUsers } from '../../lib/notifications.js';
import type { AuthUser } from '../identity/index.js';
import { loadAccessibleProjects } from '../projects/index.js';
import * as queries from './queries.js';
import type { UserSummary } from './queries.js';

/**
 * Phiên QA (Phase 4): tạo/đổi lịch/hoàn tất/hủy với khóa dòng người phụ trách
 * chống trùng lịch, idempotency-key chống gửi trùng và lịch tổng hợp theo phạm vi.
 */
export class SessionsService {
  constructor(
    private readonly db: Database,
    private readonly now: () => Date,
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

  private assertScheduleManage(actor: AccessActor): void {
    if (!can(actor, 'schedule:manage', { scope: 'global' })) {
      throw apiError('FORBIDDEN', 403);
    }
  }

  /** Chốt archived cho mutation: ngoài phạm vi thì 404, Admin cũng bị chặn ghi bằng 409. */
  private assertMutationAllowedOnProject(project: Project, actor: AccessActor): void {
    if (project.status !== 'archived') return;
    if (!canReadArchivedProject(actor)) throw apiError('NOT_FOUND', 404);
    throw apiError('PROJECT_ARCHIVED', 409);
  }

  private requireRevision(row: QaSession, expectedRevision: number): void {
    if (row.revision !== expectedRevision) {
      throw apiError('QA_SESSION_REVISION_CONFLICT', 409, {
        currentRevision: row.revision,
        currentStatus: row.status,
      });
    }
  }

  private stateConflict(row: QaSession): AppError {
    return apiError('QA_SESSION_STATE_CONFLICT', 409, { currentStatus: row.status });
  }

  private assertAssigneeEligible(user: User | null): void {
    if (
      !user ||
      user.status !== 'active' ||
      (user.systemRole !== 'qa' && user.systemRole !== 'admin')
    ) {
      throw apiError('QA_ASSIGNEE_INVALID', 400);
    }
  }

  /** Khóa dòng user theo thứ tự id tăng dần để tránh deadlock khi đổi người phụ trách. */
  private async lockUsers(
    tx: Parameters<typeof queries.lockUserRow>[0],
    userIds: readonly string[],
  ): Promise<Map<string, User | null>> {
    const locked = new Map<string, User | null>();
    for (const userId of [...new Set(userIds)].sort()) {
      locked.set(userId, await queries.lockUserRow(tx, userId));
    }
    return locked;
  }

  private async assertNoOverlap(
    tx: Parameters<typeof queries.findOverlappingSession>[0],
    assigneeId: string,
    startsAt: Date,
    endsAt: Date,
    excludeSessionId: string | null,
  ): Promise<void> {
    const conflicting = await queries.findOverlappingSession(
      tx,
      assigneeId,
      startsAt,
      endsAt,
      excludeSessionId,
    );
    if (conflicting) {
      throw apiError('QA_SESSION_OVERLAP', 409, {
        conflictingSessionId: conflicting.id,
        assigneeId,
      });
    }
  }

  private async recordEvent(
    tx: Parameters<typeof queries.insertSessionEvent>[0],
    input: {
      sessionId: string;
      actorUserId: string;
      action: 'created' | 'updated' | 'completed' | 'cancelled';
      fromStatus: QaSession['status'] | null;
      toStatus: QaSession['status'];
      changedFields?: string[];
      reason?: string | null;
      requestId: string;
      projectId: string;
      assigneeId: string;
      httpRequestId: string;
      now: Date;
    },
  ): Promise<void> {
    await queries.insertSessionEvent(tx, {
      id: randomUUID(),
      qaSessionId: input.sessionId,
      actorUserId: input.actorUserId,
      action: input.action,
      fromStatus: input.fromStatus,
      toStatus: input.toStatus,
      changedFields: input.changedFields ?? [],
      reason: input.reason ?? null,
      createdAt: input.now,
    });
    await writeAuditEvent(
      tx,
      {
        actorUserId: input.actorUserId,
        action: `qa_session.${input.action}`,
        targetType: 'qa_session',
        targetId: input.sessionId,
        metadata: {
          requestId: input.requestId,
          projectId: input.projectId,
          assigneeId: input.assigneeId,
          ...(input.changedFields ? { changedFields: input.changedFields } : {}),
        },
        requestId: input.httpRequestId,
      },
      input.now,
    );
  }

  private summaryFor(
    summaries: Map<string, UserSummary>,
    userId: string | null,
  ): UserSummary | null {
    if (!userId) return null;
    return summaries.get(userId) ?? { id: userId, email: '', displayName: '' };
  }

  private toSession(row: QaSession, summaries: Map<string, UserSummary>): QaSessionDto {
    return {
      id: row.id,
      requestId: row.requestId,
      projectId: row.projectId,
      assignee: this.summaryFor(summaries, row.assigneeId)!,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
      status: row.status,
      note: row.note,
      revision: row.revision,
      createdBy: this.summaryFor(summaries, row.createdBy)!,
      completedAt: row.completedAt?.toISOString() ?? null,
      completedBy: this.summaryFor(summaries, row.completedBy),
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      cancelledBy: this.summaryFor(summaries, row.cancelledBy),
      cancelReason: row.cancelReason,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async loadSummaries(rows: QaSession[]): Promise<Map<string, UserSummary>> {
    const ids = rows.flatMap((row) =>
      [row.assigneeId, row.createdBy, row.completedBy, row.cancelledBy].filter((id): id is string =>
        Boolean(id),
      ),
    );
    return queries.findUserSummariesByIds(this.db, ids);
  }

  private async getSessionDetail(sessionId: string): Promise<QaSessionDto> {
    const row = await queries.findSessionById(this.db, sessionId);
    if (!row) throw apiError('NOT_FOUND', 404);
    return this.toSession(row, await this.loadSummaries([row]));
  }

  async listAssignees(user: AuthUser) {
    const actor = await this.buildActor(user);
    this.assertScheduleManage(actor);
    return { items: await queries.listQaAssignees(this.db) };
  }

  async listSessions(user: AuthUser, requestId: string): Promise<QaSessionListResponse> {
    const actor = await this.buildActor(user);
    const request = await queries.findRequestById(this.db, requestId);
    if (!request) throw apiError('NOT_FOUND', 404);
    const project = await queries.findProjectById(this.db, request.projectId);
    if (!project) throw apiError('NOT_FOUND', 404);
    if (project.status === 'archived' && !canReadArchivedProject(actor)) {
      throw apiError('NOT_FOUND', 404);
    }
    if (
      !can(actor, 'request:read', {
        scope: 'request',
        projectId: request.projectId,
        ownerId: request.requesterId,
        status: request.status,
      })
    ) {
      throw apiError('NOT_FOUND', 404);
    }
    const rows = await queries.listSessionsForRequest(this.db, requestId);
    const summaries = await this.loadSummaries(rows);
    return { items: rows.map((row) => this.toSession(row, summaries)) };
  }

  async createSession(
    user: AuthUser,
    requestId: string,
    input: CreateQaSession,
    httpRequestId: string,
  ): Promise<QaSessionDto> {
    const actor = await this.buildActor(user);
    this.assertScheduleManage(actor);
    const now = this.now();
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    if (getQaSessionTimeError(startsAt, endsAt, now)) {
      throw apiError('QA_SESSION_INVALID_TIME', 400);
    }
    const payloadHash = createHash('sha256')
      .update(
        JSON.stringify({
          requestId,
          assigneeId: input.assigneeId,
          startsAt: startsAt.toISOString(),
          endsAt: endsAt.toISOString(),
          note: input.note ?? null,
        }),
      )
      .digest('hex');

    let sessionId = '';
    await this.db.transaction(async (tx) => {
      const lockedUsers = await this.lockUsers(tx, [user.id, input.assigneeId]);
      const existing = await queries.findSessionByIdempotencyKey(tx, user.id, input.idempotencyKey);
      if (existing) {
        if (existing.payloadHash !== payloadHash) {
          throw apiError('IDEMPOTENCY_KEY_REUSED', 409, {
            idempotencyKey: input.idempotencyKey,
          });
        }
        sessionId = existing.id;
        return;
      }

      const request = await queries.lockRequestRow(tx, requestId);
      if (!request) throw apiError('NOT_FOUND', 404);
      const project = await queries.findProjectById(tx, request.projectId);
      if (!project) throw apiError('NOT_FOUND', 404);
      this.assertMutationAllowedOnProject(project, actor);
      if (request.kind !== 'qa' || request.status !== 'accepted') {
        throw apiError('REQUEST_NOT_ACCEPTED', 409, {
          currentStatus: request.status,
          kind: request.kind,
        });
      }

      this.assertAssigneeEligible(lockedUsers.get(input.assigneeId) ?? null);
      await this.assertNoOverlap(tx, input.assigneeId, startsAt, endsAt, null);

      sessionId = randomUUID();
      await queries.insertSession(tx, {
        id: sessionId,
        requestId: request.id,
        projectId: request.projectId,
        assigneeId: input.assigneeId,
        startsAt,
        endsAt,
        status: 'scheduled',
        note: input.note ?? null,
        createdBy: user.id,
        completedAt: null,
        completedBy: null,
        cancelledAt: null,
        cancelledBy: null,
        cancelReason: null,
        idempotencyKey: input.idempotencyKey,
        payloadHash,
        revision: 1,
        createdAt: now,
        updatedAt: now,
      });
      await this.recordEvent(tx, {
        sessionId,
        actorUserId: user.id,
        action: 'created',
        fromStatus: null,
        toStatus: 'scheduled',
        requestId: request.id,
        projectId: request.projectId,
        assigneeId: input.assigneeId,
        httpRequestId,
        now,
      });
      if (input.assigneeId !== user.id) {
        await notifyUsers(tx, {
          userIds: [input.assigneeId],
          kind: 'session_assigned',
          title: 'Bạn được xếp một phiên QA',
          body: request.title,
          targetType: 'request',
          targetId: request.id,
          now,
        });
      }
    });

    return this.getSessionDetail(sessionId);
  }

  async updateSession(
    user: AuthUser,
    sessionId: string,
    input: UpdateQaSession,
    httpRequestId: string,
  ): Promise<QaSessionDto> {
    const actor = await this.buildActor(user);
    this.assertScheduleManage(actor);
    const now = this.now();

    await this.db.transaction(async (tx) => {
      const row = await queries.lockSessionRow(tx, sessionId);
      if (!row) throw apiError('NOT_FOUND', 404);
      const project = await queries.findProjectById(tx, row.projectId);
      if (!project) throw apiError('NOT_FOUND', 404);
      this.assertMutationAllowedOnProject(project, actor);
      this.requireRevision(row, input.expectedRevision);

      const hasScheduleFields =
        input.assigneeId !== undefined ||
        input.startsAt !== undefined ||
        input.endsAt !== undefined;
      if (hasScheduleFields && !canTransitionQaSession(row.status, 'reschedule')) {
        throw this.stateConflict(row);
      }
      if (!hasScheduleFields && input.note !== undefined && !canEditQaSessionNote(row.status)) {
        throw this.stateConflict(row);
      }

      const mergedStartsAt = input.startsAt !== undefined ? new Date(input.startsAt) : row.startsAt;
      const mergedEndsAt = input.endsAt !== undefined ? new Date(input.endsAt) : row.endsAt;
      if (
        (input.startsAt !== undefined || input.endsAt !== undefined) &&
        getQaSessionTimeError(mergedStartsAt, mergedEndsAt, now)
      ) {
        throw apiError('QA_SESSION_INVALID_TIME', 400);
      }

      const mergedAssigneeId = input.assigneeId ?? row.assigneeId;
      const lockedUsers = await this.lockUsers(tx, [row.assigneeId, mergedAssigneeId]);
      if (input.assigneeId !== undefined && input.assigneeId !== row.assigneeId) {
        this.assertAssigneeEligible(lockedUsers.get(input.assigneeId) ?? null);
      }
      await this.assertNoOverlap(tx, mergedAssigneeId, mergedStartsAt, mergedEndsAt, row.id);

      const fields: Partial<QaSession> = {};
      const changedFields: string[] = [];
      if (mergedAssigneeId !== row.assigneeId) {
        fields.assigneeId = mergedAssigneeId;
        changedFields.push('assigneeId');
      }
      if (mergedStartsAt.getTime() !== row.startsAt.getTime()) {
        fields.startsAt = mergedStartsAt;
        changedFields.push('startsAt');
      }
      if (mergedEndsAt.getTime() !== row.endsAt.getTime()) {
        fields.endsAt = mergedEndsAt;
        changedFields.push('endsAt');
      }
      if (input.note !== undefined && input.note !== row.note) {
        fields.note = input.note;
        changedFields.push('note');
      }
      if (changedFields.length === 0) return;

      const applied = await queries.applySessionMutation(
        tx,
        row.id,
        input.expectedRevision,
        fields,
        now,
      );
      if (!applied) this.requireRevision(row, input.expectedRevision);
      await this.recordEvent(tx, {
        sessionId: row.id,
        actorUserId: user.id,
        action: 'updated',
        fromStatus: row.status,
        toStatus: row.status,
        changedFields,
        requestId: row.requestId,
        projectId: row.projectId,
        assigneeId: mergedAssigneeId,
        httpRequestId,
        now,
      });
      const scheduleChanged = changedFields.some((field) =>
        ['assigneeId', 'startsAt', 'endsAt'].includes(field),
      );
      if (scheduleChanged) {
        const requestRow = await queries.findRequestById(tx, row.requestId);
        const notifyAssignee = async (assigneeId: string, body: string | null): Promise<void> => {
          if (assigneeId === user.id) return;
          await notifyUsers(tx, {
            userIds: [assigneeId],
            kind: 'session_rescheduled',
            title: 'Lịch phiên QA đã thay đổi',
            body,
            targetType: 'request',
            targetId: row.requestId,
            now,
          });
        };
        await notifyAssignee(mergedAssigneeId, requestRow?.title ?? null);
        if (mergedAssigneeId !== row.assigneeId) {
          await notifyAssignee(row.assigneeId, 'Bạn không còn phụ trách phiên này');
        }
      }
    });

    return this.getSessionDetail(sessionId);
  }

  async completeSession(
    user: AuthUser,
    sessionId: string,
    input: CompleteQaSession,
    httpRequestId: string,
  ): Promise<QaSessionDto> {
    const actor = await this.buildActor(user);
    this.assertScheduleManage(actor);
    const now = this.now();

    await this.db.transaction(async (tx) => {
      const row = await queries.lockSessionRow(tx, sessionId);
      if (!row) throw apiError('NOT_FOUND', 404);
      const project = await queries.findProjectById(tx, row.projectId);
      if (!project) throw apiError('NOT_FOUND', 404);
      this.assertMutationAllowedOnProject(project, actor);
      this.requireRevision(row, input.expectedRevision);
      if (!canTransitionQaSession(row.status, 'complete')) throw this.stateConflict(row);
      const applied = await queries.applySessionMutation(
        tx,
        row.id,
        input.expectedRevision,
        { status: 'completed', completedAt: now, completedBy: user.id },
        now,
      );
      if (!applied) this.requireRevision(row, input.expectedRevision);
      await this.recordEvent(tx, {
        sessionId: row.id,
        actorUserId: user.id,
        action: 'completed',
        fromStatus: row.status,
        toStatus: 'completed',
        requestId: row.requestId,
        projectId: row.projectId,
        assigneeId: row.assigneeId,
        httpRequestId,
        now,
      });
    });

    return this.getSessionDetail(sessionId);
  }

  async cancelSession(
    user: AuthUser,
    sessionId: string,
    input: CancelQaSession,
    httpRequestId: string,
  ): Promise<QaSessionDto> {
    const actor = await this.buildActor(user);
    this.assertScheduleManage(actor);
    const now = this.now();

    await this.db.transaction(async (tx) => {
      const row = await queries.lockSessionRow(tx, sessionId);
      if (!row) throw apiError('NOT_FOUND', 404);
      const project = await queries.findProjectById(tx, row.projectId);
      if (!project) throw apiError('NOT_FOUND', 404);
      this.assertMutationAllowedOnProject(project, actor);
      this.requireRevision(row, input.expectedRevision);
      if (!canTransitionQaSession(row.status, 'cancel')) throw this.stateConflict(row);
      const applied = await queries.applySessionMutation(
        tx,
        row.id,
        input.expectedRevision,
        {
          status: 'cancelled',
          cancelledAt: now,
          cancelledBy: user.id,
          cancelReason: input.reason,
        },
        now,
      );
      if (!applied) this.requireRevision(row, input.expectedRevision);
      await this.recordEvent(tx, {
        sessionId: row.id,
        actorUserId: user.id,
        action: 'cancelled',
        fromStatus: row.status,
        toStatus: 'cancelled',
        reason: input.reason,
        requestId: row.requestId,
        projectId: row.projectId,
        assigneeId: row.assigneeId,
        httpRequestId,
        now,
      });
      if (row.assigneeId !== user.id) {
        const requestRow = await queries.findRequestById(tx, row.requestId);
        await notifyUsers(tx, {
          userIds: [row.assigneeId],
          kind: 'session_cancelled',
          title: 'Phiên QA đã bị hủy',
          body: requestRow?.title ?? null,
          targetType: 'request',
          targetId: row.requestId,
          now,
        });
      }
    });

    return this.getSessionDetail(sessionId);
  }

  async getSchedule(user: AuthUser, query: ScheduleQuery): Promise<ScheduleResponse> {
    const actor = await this.buildActor(user);
    const globalReader = can(actor, 'schedule:read', { scope: 'global' });
    const readableProjectIds = actor.memberships
      .filter((membership) =>
        can(actor, 'schedule:read', { scope: 'project', projectId: membership.projectId }),
      )
      .map((membership) => membership.projectId);
    if (!globalReader && readableProjectIds.length === 0) {
      throw apiError('FORBIDDEN', 403);
    }
    if (query.projectId && !globalReader && !readableProjectIds.includes(query.projectId)) {
      throw apiError('NOT_FOUND', 404);
    }

    const rows = await queries.listScheduleSessions(this.db, {
      projectIds: globalReader ? null : readableProjectIds,
      includeArchived: canReadArchivedProject(actor),
      forcedProjectId: query.projectId,
      assigneeId: query.assigneeId,
      from: new Date(query.from),
      to: new Date(query.to),
    });
    const summaries = await queries.findUserSummariesByIds(
      this.db,
      rows.map((row) => row.assigneeId),
    );
    const serverRows = await queries.listScheduleServerRuns(this.db, {
      projectIds: globalReader ? null : readableProjectIds,
      includeArchived: canReadArchivedProject(actor),
      forcedProjectId: query.projectId,
      from: new Date(query.from),
      to: new Date(query.to),
    });
    const items: ScheduleResponse['items'] = [
      ...rows.map((row) => ({
        id: row.id,
        kind: 'qa' as const,
        requestId: row.requestId,
        requestTitle: row.requestTitle,
        project: { id: row.projectId, code: row.projectCode, name: row.projectName },
        assignee: this.summaryFor(summaries, row.assigneeId)!,
        startsAt: row.startsAt.toISOString(),
        endsAt: row.endsAt.toISOString(),
        status: row.status,
        note: row.note,
      })),
      ...serverRows.map((row) => ({
        id: row.id,
        kind: 'server' as const,
        runId: row.id,
        requestId: row.requestId,
        requestTitle: row.requestTitle,
        project: { id: row.projectId, code: row.projectCode, name: row.projectName },
        startsAt: row.startsAt.toISOString(),
        endsAt: row.endsAt.toISOString(),
        mode: row.mode,
        status: row.status,
      })),
    ].sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id));
    return {
      from: query.from,
      to: query.to,
      items,
    };
  }
}
