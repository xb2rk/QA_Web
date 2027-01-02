import { randomUUID } from 'node:crypto';
import { can, canReadArchivedProject, type AccessActor, type Capability } from '@aether/access';
import type {
  AcceptRequest,
  CancelRequest,
  CompleteRequest,
  CreateRequest,
  ListRequestsQuery,
  ProjectListRequestsQuery,
  RequestDetail,
  RequestHistoryResponse,
  RequestListItem,
  RequestListResponse,
  UpdateRequest,
} from '@aether/contracts';
import type {
  Database,
  DatabaseExecutor,
  Project,
  Request as RequestRow,
  ServerQueueState,
} from '@aether/db';
import {
  canEditServerFields,
  canTransitionRequest,
  getServerDurationError,
  isRequestEditable,
} from '@aether/domain';
import { writeAuditEvent } from '../../lib/audit.js';
import { apiError, type AppError } from '../../lib/errors.js';
import { notifyUsers } from '../../lib/notifications.js';
import type { AuthUser } from '../identity/index.js';
import type { ServerQueueHooks } from '../server-queue/index.js';
import { loadAccessibleProjects } from '../projects/index.js';
import * as queries from './queries.js';
import type { RequestListFilter, RequestListScope } from './queries.js';

/**
 * Yêu cầu QA (Phase 3B): tạo, danh sách theo phạm vi, chi tiết, lịch sử.
 * Sửa/hủy/tiếp nhận/hoàn tất thuộc 3C trên cùng service này.
 */
export class RequestsService {
  constructor(
    private readonly db: Database,
    private readonly now: () => Date,
    // Điểm nối Phase 5: tạo/hủy lượt Server trong cùng transaction accept/cancel (D5-04).
    private readonly serverQueueHooks?: ServerQueueHooks,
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

  private toFilter(
    user: AuthUser,
    query: ListRequestsQuery | ProjectListRequestsQuery,
  ): RequestListFilter {
    return {
      q: query.q,
      kind: query.kind,
      status: query.status,
      priority: query.priority,
      mineUserId: query.mine ? user.id : null,
      openOnly: query.openOnly,
      sort: query.sort,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  private scopeForGlobal(actor: AccessActor): RequestListScope {
    const globalReader = can(actor, 'request:read', { scope: 'global' });
    return {
      projectIds: globalReader ? null : actor.memberships.map((item) => item.projectId),
      includeArchived: canReadArchivedProject(actor),
    };
  }

  async listGlobal(user: AuthUser, query: ListRequestsQuery): Promise<RequestListResponse> {
    const actor = await this.buildActor(user);
    if (!can(actor, 'request:read', { scope: 'global' })) {
      throw apiError('FORBIDDEN', 403);
    }
    const scope = this.scopeForGlobal(actor);
    const filter = this.toFilter(user, query);
    const [{ items, total }, facets] = await Promise.all([
      queries.listRequests(this.db, scope, filter),
      queries.countRequestFacets(this.db, scope, filter),
    ]);
    return {
      items: items.map((row) => this.toListItem(row)),
      total,
      page: query.page,
      pageSize: query.pageSize,
      facets,
    };
  }

  async listForProject(
    user: AuthUser,
    projectId: string,
    query: ProjectListRequestsQuery,
  ): Promise<RequestListResponse> {
    const actor = await this.buildActor(user);
    const project = await queries.findProjectById(this.db, projectId);
    if (!project) throw apiError('NOT_FOUND', 404);
    if (project.status === 'archived' && !canReadArchivedProject(actor)) {
      throw apiError('NOT_FOUND', 404);
    }
    if (!can(actor, 'request:read', { scope: 'project', projectId })) {
      throw apiError('NOT_FOUND', 404);
    }
    const globalReader = can(actor, 'request:read', { scope: 'global' });
    const scope: RequestListScope = {
      projectIds: globalReader ? null : actor.memberships.map((item) => item.projectId),
      includeArchived: canReadArchivedProject(actor),
      forcedProjectId: projectId,
    };
    const filter = this.toFilter(user, query);
    const [{ items, total }, facets] = await Promise.all([
      queries.listRequests(this.db, scope, filter),
      queries.countRequestFacets(this.db, scope, filter),
    ]);
    return {
      items: items.map((row) => this.toListItem(row)),
      total,
      page: query.page,
      pageSize: query.pageSize,
      facets,
    };
  }

  async createRequest(
    user: AuthUser,
    input: CreateRequest,
    requestId: string,
  ): Promise<RequestDetail> {
    const actor = await this.buildActor(user);
    const now = this.now();
    const id = randomUUID();

    await this.db.transaction(async (tx) => {
      const project = await queries.lockProjectRow(tx, input.projectId);
      if (!project) throw apiError('NOT_FOUND', 404);
      if (project.status === 'archived') {
        if (!canReadArchivedProject(actor)) throw apiError('NOT_FOUND', 404);
        throw apiError('PROJECT_ARCHIVED', 409);
      }
      if (!can(actor, 'request:create', { scope: 'project', projectId: input.projectId })) {
        const canRead = can(actor, 'request:read', {
          scope: 'project',
          projectId: input.projectId,
        });
        throw apiError(canRead ? 'FORBIDDEN' : 'NOT_FOUND', canRead ? 403 : 404);
      }

      await queries.insertRequest(tx, {
        id,
        projectId: input.projectId,
        kind: input.kind,
        title: input.title,
        description: input.description,
        priority: input.priority,
        requesterId: user.id,
        status: 'submitted',
        revision: 1,
        estimatedMinutes: input.kind === 'qa' ? (input.estimatedMinutes ?? null) : null,
        mode: input.kind === 'server' ? input.mode : null,
        durationMinutes: input.kind === 'server' ? input.durationMinutes : null,
        acceptedAt: null,
        acceptedBy: null,
        completedAt: null,
        completedBy: null,
        cancelledAt: null,
        cancelledBy: null,
        cancelReason: null,
        createdAt: now,
        updatedAt: now,
      });
      await queries.insertRequestEvent(tx, {
        id: randomUUID(),
        requestId: id,
        actorUserId: user.id,
        action: 'created',
        fromStatus: null,
        toStatus: 'submitted',
        changedFields: null,
        reason: null,
        createdAt: now,
      });
      await writeAuditEvent(
        tx,
        {
          actorUserId: user.id,
          action: 'request.created',
          targetType: 'request',
          targetId: id,
          metadata: { kind: input.kind, fromStatus: null, toStatus: 'submitted' },
          requestId,
        },
        now,
      );
      const acceptorIds = await queries.listAcceptorUserIds(tx);
      await notifyUsers(tx, {
        userIds: acceptorIds.filter((acceptorId) => acceptorId !== user.id),
        kind: 'request_created',
        title: 'Yêu cầu mới cần tiếp nhận',
        body: `${project.code} · ${input.title}`,
        targetType: 'request',
        targetId: id,
        now,
      });
    });

    const row = await queries.findRequestById(this.db, id);
    if (!row) throw apiError('INTERNAL_ERROR', 500);
    return this.toDetail(row);
  }

  private requireRevision(row: RequestRow, expectedRevision: number): void {
    if (row.revision !== expectedRevision) {
      throw apiError('REQUEST_REVISION_CONFLICT', 409, {
        currentRevision: row.revision,
        currentStatus: row.status,
      });
    }
  }

  private stateConflict(row: RequestRow): AppError {
    return apiError('REQUEST_STATE_CONFLICT', 409, { currentStatus: row.status });
  }

  /** Khóa dòng + kiểm tra hiển thị/quyền/archived dùng chung cho mọi mutation. */
  private async loadLockedForMutation(
    tx: DatabaseExecutor,
    actor: AccessActor,
    requestId: string,
    capability: Capability,
  ): Promise<{ row: RequestRow; project: Project }> {
    const row = await queries.lockRequestRow(tx, requestId);
    if (!row) throw apiError('NOT_FOUND', 404);
    const project = await queries.findProjectById(tx, row.projectId);
    if (!project) throw apiError('NOT_FOUND', 404);
    if (project.status === 'archived') {
      if (!canReadArchivedProject(actor)) throw apiError('NOT_FOUND', 404);
      throw apiError('PROJECT_ARCHIVED', 409);
    }
    const target = {
      scope: 'request' as const,
      projectId: row.projectId,
      ownerId: row.requesterId,
      status: row.status,
    };
    if (!can(actor, 'request:read', target)) throw apiError('NOT_FOUND', 404);
    if (!can(actor, capability, target)) throw apiError('FORBIDDEN', 403);
    return { row, project };
  }

  private async recordEventAndAudit(
    tx: DatabaseExecutor,
    user: AuthUser,
    httpRequestId: string,
    now: Date,
    row: RequestRow,
    action: 'updated' | 'accepted' | 'completed' | 'cancelled',
    changedFields?: string[],
    reason?: string,
  ): Promise<void> {
    await queries.insertRequestEvent(tx, {
      id: randomUUID(),
      requestId: row.id,
      actorUserId: user.id,
      action,
      fromStatus: row.status,
      toStatus: action === 'updated' ? row.status : action,
      changedFields: changedFields ?? null,
      reason: reason ?? null,
      createdAt: now,
    });
    await writeAuditEvent(
      tx,
      {
        actorUserId: user.id,
        action: `request.${action}`,
        targetType: 'request',
        targetId: row.id,
        metadata: {
          kind: row.kind,
          fromStatus: row.status,
          toStatus: action === 'updated' ? row.status : action,
          ...(changedFields ? { changedFields } : {}),
        },
        requestId: httpRequestId,
      },
      now,
    );
  }

  async updateRequest(
    user: AuthUser,
    requestId: string,
    input: UpdateRequest,
    httpRequestId: string,
  ): Promise<RequestDetail> {
    const actor = await this.buildActor(user);
    const now = this.now();

    await this.db.transaction(async (tx) => {
      const { row } = await this.loadLockedForMutation(tx, actor, requestId, 'request:update');
      this.requireRevision(row, input.expectedRevision);
      const serverRun =
        row.kind === 'server' ? await queries.findServerRunByRequestId(tx, row.id) : null;
      if (!isRequestEditable(row.kind, row.status, serverRun?.status === 'in_progress')) {
        throw this.stateConflict(row);
      }

      const fieldErrors: Record<string, string[]> = {};
      if (input.estimatedMinutes !== undefined && row.kind !== 'qa') {
        fieldErrors.estimatedMinutes = ['Ước lượng chỉ áp dụng cho yêu cầu QA.'];
      }
      let finalMode = row.mode;
      let finalDuration = row.durationMinutes;
      if (input.mode !== undefined || input.durationMinutes !== undefined) {
        if (row.kind !== 'server') {
          if (input.mode !== undefined)
            fieldErrors.mode = ['Trường này chỉ áp dụng cho yêu cầu Server.'];
          if (input.durationMinutes !== undefined) {
            fieldErrors.durationMinutes = ['Trường này chỉ áp dụng cho yêu cầu Server.'];
          }
        } else if (!canEditServerFields(row.status)) {
          const message = 'Chỉ sửa được khi yêu cầu Server còn chờ tiếp nhận.';
          if (input.mode !== undefined) fieldErrors.mode = [message];
          if (input.durationMinutes !== undefined) fieldErrors.durationMinutes = [message];
        } else {
          finalMode = input.mode ?? row.mode;
          finalDuration = input.durationMinutes ?? row.durationMinutes;
          if (
            finalMode === null ||
            finalDuration === null ||
            getServerDurationError(finalMode, finalDuration)
          ) {
            fieldErrors.durationMinutes = ['Thời lượng Server không hợp lệ với mode đã chọn.'];
          }
        }
      }
      if (Object.keys(fieldErrors).length > 0) {
        throw apiError('VALIDATION_ERROR', 400, { fieldErrors });
      }

      const finalEstimated =
        input.estimatedMinutes !== undefined ? input.estimatedMinutes : row.estimatedMinutes;
      const changedFields: string[] = [];
      if (input.title !== undefined && input.title !== row.title) changedFields.push('title');
      if (input.description !== undefined && input.description !== row.description) {
        changedFields.push('description');
      }
      if (input.priority !== undefined && input.priority !== row.priority) {
        changedFields.push('priority');
      }
      if (finalEstimated !== row.estimatedMinutes) changedFields.push('estimatedMinutes');
      if (finalMode !== row.mode) changedFields.push('mode');
      if (finalDuration !== row.durationMinutes) changedFields.push('durationMinutes');

      const applied = await queries.applyRequestMutation(tx, row.id, input.expectedRevision, now, {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(finalEstimated !== row.estimatedMinutes ? { estimatedMinutes: finalEstimated } : {}),
        ...(row.kind === 'server' &&
        (finalMode !== row.mode || finalDuration !== row.durationMinutes)
          ? { mode: finalMode, durationMinutes: finalDuration }
          : {}),
      });
      if (!applied) this.requireRevision(row, input.expectedRevision);
      await this.recordEventAndAudit(tx, user, httpRequestId, now, row, 'updated', changedFields);
    });

    const fresh = await queries.findRequestById(this.db, requestId);
    if (!fresh) throw apiError('NOT_FOUND', 404);
    return this.toDetail(fresh);
  }

  async acceptRequest(
    user: AuthUser,
    requestId: string,
    input: AcceptRequest,
    httpRequestId: string,
  ): Promise<RequestDetail> {
    const actor = await this.buildActor(user);
    const now = this.now();
    // Kind là bất biến nên đọc trước transaction để khóa hàng đợi trước dòng yêu cầu (D5-04).
    const preview = await queries.findRequestById(this.db, requestId);
    const isServer = preview?.kind === 'server';
    await this.db.transaction(async (tx) => {
      let queueState: ServerQueueState | null = null;
      if (isServer) {
        if (!this.serverQueueHooks) throw apiError('INTERNAL_ERROR', 500);
        queueState = await this.serverQueueHooks.lockQueueState(tx, now);
      }
      const { row } = await this.loadLockedForMutation(tx, actor, requestId, 'request:accept');
      this.requireRevision(row, input.expectedRevision);
      if (!canTransitionRequest(row.kind, row.status, 'accept')) throw this.stateConflict(row);
      const applied = await queries.applyRequestMutation(tx, row.id, input.expectedRevision, now, {
        status: 'accepted',
        acceptedAt: now,
        acceptedBy: user.id,
      });
      if (!applied) this.requireRevision(row, input.expectedRevision);
      await this.recordEventAndAudit(tx, user, httpRequestId, now, row, 'accepted');
      if (row.kind === 'qa' && row.requesterId !== user.id) {
        await notifyUsers(tx, {
          userIds: [row.requesterId],
          kind: 'request_accepted',
          title: 'Yêu cầu đã được tiếp nhận',
          body: row.title,
          targetType: 'request',
          targetId: row.id,
          now,
        });
      }
      if (isServer && queueState && this.serverQueueHooks) {
        await this.serverQueueHooks.acceptServerRun(tx, {
          queueState,
          request: row,
          actorUserId: user.id,
          now,
          httpRequestId,
        });
      }
    });
    const fresh = await queries.findRequestById(this.db, requestId);
    if (!fresh) throw apiError('NOT_FOUND', 404);
    return this.toDetail(fresh);
  }

  async completeRequest(
    user: AuthUser,
    requestId: string,
    input: CompleteRequest,
    httpRequestId: string,
  ): Promise<RequestDetail> {
    const actor = await this.buildActor(user);
    const now = this.now();
    await this.db.transaction(async (tx) => {
      const { row } = await this.loadLockedForMutation(tx, actor, requestId, 'request:accept');
      this.requireRevision(row, input.expectedRevision);
      if (!canTransitionRequest(row.kind, row.status, 'complete')) throw this.stateConflict(row);
      const counts = await queries.countQaSessionsByStatus(tx, row.id);
      if (counts.completed < 1 || counts.scheduled > 0) {
        throw apiError('REQUEST_COMPLETION_INCOMPLETE', 409, {
          completedSessionCount: counts.completed,
          scheduledSessionCount: counts.scheduled,
        });
      }
      const applied = await queries.applyRequestMutation(tx, row.id, input.expectedRevision, now, {
        status: 'completed',
        completedAt: now,
        completedBy: user.id,
      });
      if (!applied) this.requireRevision(row, input.expectedRevision);
      await this.recordEventAndAudit(tx, user, httpRequestId, now, row, 'completed');
      if (row.requesterId !== user.id) {
        await notifyUsers(tx, {
          userIds: [row.requesterId],
          kind: 'request_completed',
          title: 'Yêu cầu đã hoàn tất',
          body: row.title,
          targetType: 'request',
          targetId: row.id,
          now,
        });
      }
    });
    const fresh = await queries.findRequestById(this.db, requestId);
    if (!fresh) throw apiError('NOT_FOUND', 404);
    return this.toDetail(fresh);
  }

  async cancelRequest(
    user: AuthUser,
    requestId: string,
    input: CancelRequest,
    httpRequestId: string,
  ): Promise<RequestDetail> {
    const actor = await this.buildActor(user);
    const now = this.now();
    const preview = await queries.findRequestById(this.db, requestId);
    const isServer = preview?.kind === 'server';
    await this.db.transaction(async (tx) => {
      let queueState: ServerQueueState | null = null;
      if (isServer) {
        if (!this.serverQueueHooks) throw apiError('INTERNAL_ERROR', 500);
        queueState = await this.serverQueueHooks.lockQueueState(tx, now);
      }
      const { row } = await this.loadLockedForMutation(tx, actor, requestId, 'request:cancel');
      this.requireRevision(row, input.expectedRevision);
      if (!canTransitionRequest(row.kind, row.status, 'cancel')) throw this.stateConflict(row);
      const counts = await queries.countQaSessionsByStatus(tx, row.id);
      if (counts.completed > 0) {
        throw apiError('REQUEST_CANCEL_BLOCKED', 409, {
          currentStatus: row.status,
          completedSessionCount: counts.completed,
        });
      }
      if (isServer && queueState && this.serverQueueHooks) {
        await this.serverQueueHooks.cancelServerRun(tx, {
          queueState,
          request: row,
          actorUserId: user.id,
          reason: input.reason,
          now,
          httpRequestId,
        });
      }
      const applied = await queries.applyRequestMutation(tx, row.id, input.expectedRevision, now, {
        status: 'cancelled',
        cancelledAt: now,
        cancelledBy: user.id,
        cancelReason: input.reason,
      });
      if (!applied) this.requireRevision(row, input.expectedRevision);
      await this.recordEventAndAudit(
        tx,
        user,
        httpRequestId,
        now,
        row,
        'cancelled',
        undefined,
        input.reason,
      );
      if (row.kind === 'qa' && row.requesterId !== user.id) {
        await notifyUsers(tx, {
          userIds: [row.requesterId],
          kind: 'request_cancelled',
          title: 'Yêu cầu đã bị hủy',
          body: row.title,
          targetType: 'request',
          targetId: row.id,
          now,
        });
      }
      if (row.kind === 'qa') {
        const cascaded = await queries.cancelScheduledSessions(
          tx,
          row.id,
          now,
          user.id,
          input.reason,
        );
        for (const session of cascaded) {
          await writeAuditEvent(
            tx,
            {
              actorUserId: user.id,
              action: 'qa_session.cancelled',
              targetType: 'qa_session',
              targetId: session.id,
              metadata: {
                requestId: row.id,
                projectId: row.projectId,
                assigneeId: session.assigneeId,
                cascadeFrom: 'request.cancelled',
              },
              requestId: httpRequestId,
            },
            now,
          );
          if (session.assigneeId !== user.id) {
            await notifyUsers(tx, {
              userIds: [session.assigneeId],
              kind: 'session_cancelled',
              title: 'Phiên QA đã bị hủy theo yêu cầu',
              body: row.title,
              targetType: 'request',
              targetId: row.id,
              now,
            });
          }
        }
      }
    });
    const fresh = await queries.findRequestById(this.db, requestId);
    if (!fresh) throw apiError('NOT_FOUND', 404);
    return this.toDetail(fresh);
  }

  async getRequest(user: AuthUser, requestId: string): Promise<RequestDetail> {
    const { request } = await this.loadVisibleRequest(user, requestId);
    return this.toDetail(request);
  }

  async getHistory(
    user: AuthUser,
    requestId: string,
    page: number,
    pageSize: number,
  ): Promise<RequestHistoryResponse> {
    await this.loadVisibleRequest(user, requestId);
    const { items, total } = await queries.listRequestHistory(this.db, requestId, page, pageSize);
    return {
      items: items.map((row) => ({
        id: row.id,
        action: row.action as RequestHistoryResponse['items'][number]['action'],
        fromStatus: row.fromStatus as RequestHistoryResponse['items'][number]['fromStatus'],
        toStatus: row.toStatus as RequestHistoryResponse['items'][number]['toStatus'],
        actor: row.actorId
          ? {
              id: row.actorId,
              email: row.actorEmail ?? '',
              displayName: row.actorDisplayName ?? '',
            }
          : null,
        changedFields: Array.isArray(row.changedFields)
          ? row.changedFields.map((field) => String(field))
          : [],
        reason: row.reason,
        createdAt: row.createdAt.toISOString(),
      })),
      total,
      page,
      pageSize,
    };
  }

  private async loadVisibleRequest(
    user: AuthUser,
    requestId: string,
  ): Promise<{ request: RequestRow; project: Project }> {
    const row = await queries.findRequestById(this.db, requestId);
    if (!row) throw apiError('NOT_FOUND', 404);
    const project = await queries.findProjectById(this.db, row.projectId);
    if (!project) throw apiError('NOT_FOUND', 404);
    const actor = await this.buildActor(user);
    if (project.status === 'archived' && !canReadArchivedProject(actor)) {
      throw apiError('NOT_FOUND', 404);
    }
    const canRead = can(actor, 'request:read', {
      scope: 'request',
      projectId: row.projectId,
      ownerId: row.requesterId,
      status: row.status,
    });
    if (!canRead) throw apiError('NOT_FOUND', 404);
    return { request: row, project };
  }

  private toListItem(
    row: Awaited<ReturnType<typeof queries.listRequests>>['items'][number],
  ): RequestListItem {
    return {
      id: row.id,
      project: {
        id: row.projectId,
        code: row.projectCode,
        name: row.projectName,
        status: row.projectStatus,
      },
      kind: row.kind,
      title: row.title,
      priority: row.priority,
      status: row.status,
      requester: {
        id: row.requesterId,
        email: row.requesterEmail,
        displayName: row.requesterDisplayName,
      },
      estimatedMinutes: row.estimatedMinutes,
      mode: row.mode,
      durationMinutes: row.durationMinutes,
      revision: row.revision,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async toDetail(row: RequestRow): Promise<RequestDetail> {
    const project = await queries.findProjectById(this.db, row.projectId);
    const summaries = await queries.findUserSummariesByIds(this.db, [
      row.requesterId,
      row.acceptedBy ?? '',
      row.completedBy ?? '',
      row.cancelledBy ?? '',
    ]);
    const actorOf = (userId: string | null) => (userId ? (summaries.get(userId) ?? null) : null);
    return {
      id: row.id,
      project: {
        id: row.projectId,
        code: project?.code ?? '',
        name: project?.name ?? '',
        status: project?.status ?? 'active',
      },
      kind: row.kind,
      title: row.title,
      description: row.description,
      priority: row.priority,
      status: row.status,
      requester: actorOf(row.requesterId) ?? { id: row.requesterId, email: '', displayName: '' },
      estimatedMinutes: row.estimatedMinutes,
      mode: row.mode,
      durationMinutes: row.durationMinutes,
      revision: row.revision,
      acceptedAt: row.acceptedAt?.toISOString() ?? null,
      acceptedBy: actorOf(row.acceptedBy),
      completedAt: row.completedAt?.toISOString() ?? null,
      completedBy: actorOf(row.completedBy),
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      cancelledBy: actorOf(row.cancelledBy),
      cancelReason: row.cancelReason,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
