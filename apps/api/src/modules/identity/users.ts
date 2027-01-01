import { can, type AccessActor, type Capability } from '@aether/access';
import type { ApiEnv } from '@aether/config';
import {
  apiErrorMessages,
  type AccessRequestDto,
  type AccessRequestListQuery,
  type AccessRequestStatus,
  type AdminUserDto,
  type ApiErrorCode,
  type ApproveAccessRequestRequest,
  type MemberDirectoryDetail,
  type MemberDirectoryEntry,
  type PaginationQuery,
  type ProvisionUserRequest,
  type RejectAccessRequestRequest,
  type SystemRole,
  type UpdateAdminUserRequest,
  type UserStatus,
} from '@aether/contracts';
import type { AccessRequest, Database, User } from '@aether/db';
import { writeAuditEvent } from '../../lib/audit.js';
import { AppError, isUniqueViolation } from '../../lib/errors.js';
import {
  findAssignmentConflicts,
  findUserSummariesByIds,
  listVisibleProjectsForMember,
  loadAccessibleProjects,
} from '../projects/index.js';
import { createProvisionedUser } from './provisioning.js';
import * as repository from './repository.js';
import type { AuthUser } from './service.js';

function apiError(code: ApiErrorCode, status: number): AppError {
  return new AppError(code, apiErrorMessages[code], status);
}

export interface AdminUserListQuery extends PaginationQuery {
  status?: UserStatus | undefined;
  systemRole?: SystemRole | undefined;
}

export class UserAdminService {
  constructor(
    private readonly db: Database,
    private readonly env: ApiEnv,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async listUsers(
    actorUser: AuthUser,
    query: AdminUserListQuery,
  ): Promise<{ items: AdminUserDto[]; total: number; page: number; pageSize: number }> {
    this.requireGlobal(actorUser, 'user:manage');
    const { items, total } = await repository.listUsers(this.db, {
      search: query.search,
      status: query.status,
      systemRole: query.systemRole,
      page: query.page,
      pageSize: query.pageSize,
    });
    return {
      items: items.map((user) => this.toAdminDto(user)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async provisionUser(
    actorUser: AuthUser,
    input: ProvisionUserRequest,
    requestId: string,
  ): Promise<AdminUserDto> {
    this.requireGlobal(actorUser, 'user:manage');

    const now = this.now();
    let created: User | undefined;
    await this.db.transaction(async (tx) => {
      try {
        created = await createProvisionedUser(tx, {
          email: input.email,
          displayName: input.displayName,
          role: input.systemRole ?? 'member',
          allowedDomain: this.env.ALLOWED_EMAIL_DOMAIN,
          now,
        });
      } catch (error) {
        if (isUniqueViolation(error)) throw apiError('USER_EMAIL_EXISTS', 409);
        throw error;
      }
      await writeAuditEvent(
        tx,
        {
          actorUserId: actorUser.id,
          action: 'user.provisioned',
          targetType: 'user',
          targetId: created.id,
          metadata: { systemRole: created.systemRole },
          requestId,
        },
        now,
      );
    });

    if (!created) throw apiError('INTERNAL_ERROR', 500);
    return this.toAdminDto(created);
  }

  async updateUser(
    actorUser: AuthUser,
    targetUserId: string,
    input: UpdateAdminUserRequest,
    requestId: string,
  ): Promise<AdminUserDto> {
    this.requireGlobal(actorUser, 'user:manage');

    const now = this.now();
    let result: User | undefined;
    await this.db.transaction(async (tx) => {
      const activeAdmins = await repository.lockActiveAdmins(tx);
      const target = await repository.lockUserRow(tx, targetUserId);
      if (!target) throw apiError('NOT_FOUND', 404);

      const roleChanged = input.systemRole !== undefined && input.systemRole !== target.systemRole;
      const nameChanged =
        input.displayName !== undefined && input.displayName !== target.displayName;

      if (
        roleChanged &&
        target.systemRole === 'admin' &&
        target.status === 'active' &&
        activeAdmins.length <= 1
      ) {
        throw apiError('LAST_ADMIN_REQUIRED', 409);
      }

      if (!roleChanged && !nameChanged) {
        result = target;
        return;
      }

      await repository.updateUserFields(
        tx,
        targetUserId,
        {
          displayName: nameChanged ? input.displayName : undefined,
          systemRole: roleChanged ? input.systemRole : undefined,
        },
        now,
      );
      await writeAuditEvent(
        tx,
        {
          actorUserId: actorUser.id,
          action: roleChanged ? 'user.system_role_changed' : 'user.updated',
          targetType: 'user',
          targetId: targetUserId,
          metadata: roleChanged
            ? { fromRole: target.systemRole, toRole: input.systemRole }
            : { fields: ['displayName'] },
          requestId,
        },
        now,
      );
      result = (await repository.findUserById(tx, targetUserId)) ?? undefined;
    });

    if (!result) throw apiError('NOT_FOUND', 404);
    return this.toAdminDto(result);
  }

  async lockUser(
    actorUser: AuthUser,
    targetUserId: string,
    requestId: string,
  ): Promise<AdminUserDto> {
    this.requireGlobal(actorUser, 'user:manage');

    const now = this.now();
    let result: User | undefined;
    await this.db.transaction(async (tx) => {
      const activeAdmins = await repository.lockActiveAdmins(tx);
      const target = await repository.lockUserRow(tx, targetUserId);
      if (!target) throw apiError('NOT_FOUND', 404);
      if (target.status === 'locked') {
        result = target;
        return;
      }

      if (target.systemRole === 'admin' && activeAdmins.length <= 1) {
        throw apiError('LAST_ADMIN_REQUIRED', 409);
      }

      const conflicts = await findAssignmentConflicts(tx, targetUserId);
      if (conflicts.picProjectIds.length > 0 || conflicts.qaProjectIds.length > 0) {
        throw apiError('PROJECT_ASSIGNMENT_LOCKED', 409);
      }

      await repository.setUserStatus(tx, targetUserId, 'locked', now);
      await repository.revokeAllSessionsForUser(tx, targetUserId, now);
      await writeAuditEvent(
        tx,
        {
          actorUserId: actorUser.id,
          action: 'user.locked',
          targetType: 'user',
          targetId: targetUserId,
          requestId,
        },
        now,
      );
      result = (await repository.findUserById(tx, targetUserId)) ?? undefined;
    });

    if (!result) throw apiError('NOT_FOUND', 404);
    return this.toAdminDto(result);
  }

  async unlockUser(
    actorUser: AuthUser,
    targetUserId: string,
    requestId: string,
  ): Promise<AdminUserDto> {
    this.requireGlobal(actorUser, 'user:manage');

    const now = this.now();
    let result: User | undefined;
    await this.db.transaction(async (tx) => {
      const target = await repository.lockUserRow(tx, targetUserId);
      if (!target) throw apiError('NOT_FOUND', 404);
      if (target.status === 'active') {
        result = target;
        return;
      }

      await repository.setUserStatus(tx, targetUserId, 'active', now);
      await writeAuditEvent(
        tx,
        {
          actorUserId: actorUser.id,
          action: 'user.unlocked',
          targetType: 'user',
          targetId: targetUserId,
          requestId,
        },
        now,
      );
      result = (await repository.findUserById(tx, targetUserId)) ?? undefined;
    });

    if (!result) throw apiError('NOT_FOUND', 404);
    return this.toAdminDto(result);
  }

  async listDirectory(
    actorUser: AuthUser,
    query: PaginationQuery & { systemRole?: SystemRole | undefined },
  ): Promise<{ items: MemberDirectoryEntry[]; total: number; page: number; pageSize: number }> {
    this.requireGlobal(actorUser, 'member:read');
    const { items, total } = await repository.listUsers(this.db, {
      search: query.search,
      status: 'active',
      systemRole: query.systemRole,
      page: query.page,
      pageSize: query.pageSize,
    });
    return {
      items: items.map((user) => ({
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        systemRole: user.systemRole,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async getMemberDetail(actorUser: AuthUser, targetUserId: string): Promise<MemberDirectoryDetail> {
    this.requireGlobal(actorUser, 'member:read');

    const target = await repository.findUserById(this.db, targetUserId);
    if (!target) throw apiError('NOT_FOUND', 404);
    if (target.status !== 'active' && actorUser.systemRole !== 'admin') {
      throw apiError('NOT_FOUND', 404);
    }

    const actor: AccessActor = {
      userId: actorUser.id,
      systemRole: actorUser.systemRole,
      memberships: [],
    };
    const globalReader = can(actor, 'project:read', { scope: 'global' });
    const viewerProjectIds = globalReader
      ? null
      : (await loadAccessibleProjects(this.db, actorUser.id)).map((project) => project.id);

    const projects = await listVisibleProjectsForMember(this.db, targetUserId, viewerProjectIds);

    return {
      id: target.id,
      email: target.email,
      displayName: target.displayName,
      systemRole: target.systemRole,
      status: target.status,
      projects,
    };
  }

  async listAccessRequests(
    actorUser: AuthUser,
    query: AccessRequestListQuery,
  ): Promise<{ items: AccessRequestDto[]; total: number; page: number; pageSize: number }> {
    this.requireGlobal(actorUser, 'user:manage');
    const { items, total } = await repository.listAccessRequests(this.db, {
      status: query.status as AccessRequestStatus | undefined,
      page: query.page,
      pageSize: query.pageSize,
    });
    const decidedBySummaries = await findUserSummariesByIds(
      this.db,
      items.flatMap((row) => (row.decidedBy ? [row.decidedBy] : [])),
    );
    return {
      items: items.map((row) => {
        const summary = row.decidedBy ? decidedBySummaries.get(row.decidedBy) : undefined;
        return this.toAccessRequestDto(
          row,
          summary
            ? { id: summary.userId, email: summary.email, displayName: summary.displayName }
            : null,
        );
      }),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async approveAccessRequest(
    actorUser: AuthUser,
    requestId: string,
    input: ApproveAccessRequestRequest,
    auditRequestId: string,
  ): Promise<AccessRequestDto> {
    this.requireGlobal(actorUser, 'user:manage');

    const now = this.now();
    let decidedRow: AccessRequest | undefined;
    await this.db.transaction(async (tx) => {
      const locked = await repository.lockAccessRequest(tx, requestId);
      if (!locked) throw apiError('NOT_FOUND', 404);
      if (locked.status !== 'pending') throw apiError('ACCESS_REQUEST_NOT_PENDING', 409);

      const systemRole = input.systemRole ?? 'member';
      const existingUser = await repository.findUserByEmail(tx, locked.email);
      let effectiveRole: SystemRole;
      if (!existingUser) {
        const created = await createProvisionedUser(tx, {
          email: locked.email,
          displayName: locked.displayName,
          role: systemRole,
          allowedDomain: this.env.ALLOWED_EMAIL_DOMAIN,
          now,
        });
        effectiveRole = created.systemRole;
      } else {
        effectiveRole = existingUser.systemRole;
      }

      await repository.updateAccessRequest(tx, requestId, {
        status: 'approved',
        decidedBy: actorUser.id,
        decidedAt: now,
        now,
      });
      await writeAuditEvent(
        tx,
        {
          actorUserId: actorUser.id,
          action: 'user.access_request_approved',
          targetType: 'access_request',
          targetId: requestId,
          metadata: { systemRole: effectiveRole, existingUser: existingUser !== null },
          requestId: auditRequestId,
        },
        now,
      );
      decidedRow = (await repository.findAccessRequestById(tx, requestId)) ?? undefined;
    });

    if (!decidedRow) throw apiError('NOT_FOUND', 404);
    return this.toAccessRequestDto(decidedRow, {
      id: actorUser.id,
      email: actorUser.email,
      displayName: actorUser.displayName,
    });
  }

  async rejectAccessRequest(
    actorUser: AuthUser,
    requestId: string,
    input: RejectAccessRequestRequest,
    auditRequestId: string,
  ): Promise<AccessRequestDto> {
    this.requireGlobal(actorUser, 'user:manage');

    const now = this.now();
    const reason = input.reason?.trim() ? input.reason.trim() : null;
    let decidedRow: AccessRequest | undefined;
    await this.db.transaction(async (tx) => {
      const locked = await repository.lockAccessRequest(tx, requestId);
      if (!locked) throw apiError('NOT_FOUND', 404);
      if (locked.status !== 'pending') throw apiError('ACCESS_REQUEST_NOT_PENDING', 409);

      await repository.updateAccessRequest(tx, requestId, {
        status: 'rejected',
        decidedBy: actorUser.id,
        decidedAt: now,
        now,
      });
      await writeAuditEvent(
        tx,
        {
          actorUserId: actorUser.id,
          action: 'user.access_request_rejected',
          targetType: 'access_request',
          targetId: requestId,
          metadata: { reason },
          requestId: auditRequestId,
        },
        now,
      );
      decidedRow = (await repository.findAccessRequestById(tx, requestId)) ?? undefined;
    });

    if (!decidedRow) throw apiError('NOT_FOUND', 404);
    return this.toAccessRequestDto(decidedRow, {
      id: actorUser.id,
      email: actorUser.email,
      displayName: actorUser.displayName,
    });
  }

  private toAccessRequestDto(
    row: AccessRequest,
    decidedBy: { id: string; email: string; displayName: string } | null,
  ): AccessRequestDto {
    return {
      id: row.id,
      email: row.email,
      displayName: row.displayName,
      status: row.status,
      requestCount: row.requestCount,
      decidedBy,
      decidedAt: row.decidedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private requireGlobal(actorUser: AuthUser, capability: Capability): void {
    const actor: AccessActor = {
      userId: actorUser.id,
      systemRole: actorUser.systemRole,
      memberships: [],
    };
    if (!can(actor, capability, { scope: 'global' })) {
      throw apiError('FORBIDDEN', 403);
    }
  }

  private toAdminDto(user: User): AdminUserDto {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      systemRole: user.systemRole,
      status: user.status,
      createdAt: user.createdAt.toISOString(),
      lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    };
  }
}
