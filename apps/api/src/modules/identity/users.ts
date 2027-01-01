import { can, type AccessActor, type Capability } from '@aether/access';
import type { ApiEnv } from '@aether/config';
import {
  apiErrorMessages,
  type AdminUserDto,
  type ApiErrorCode,
  type MemberDirectoryDetail,
  type MemberDirectoryEntry,
  type PaginationQuery,
  type ProvisionUserRequest,
  type SystemRole,
  type UpdateAdminUserRequest,
  type UserStatus,
} from '@aether/contracts';
import type { Database, User } from '@aether/db';
import { writeAuditEvent } from '../../lib/audit.js';
import { AppError, isUniqueViolation } from '../../lib/errors.js';
import {
  findAssignmentConflicts,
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
    query: PaginationQuery,
  ): Promise<{ items: MemberDirectoryEntry[]; total: number; page: number; pageSize: number }> {
    this.requireGlobal(actorUser, 'member:read');
    const { items, total } = await repository.listUsers(this.db, {
      search: query.search,
      status: 'active',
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
