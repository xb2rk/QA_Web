import { randomUUID } from 'node:crypto';
import { isSystemAdmin, type AccessActor } from '@aether/access';
import type {
  AddProjectMemberRequest,
  GrantCapability,
  PaginationQuery,
  ProjectMemberDto,
  ProjectQaPosition,
  SetProjectGrantRequest,
  UpdateProjectMemberRequest,
} from '@aether/contracts';
import type { DatabaseTransaction, ProjectMember } from '@aether/db';
import { writeAuditEvent } from '../../lib/audit.js';
import { apiError } from '../../lib/errors.js';
import type { AuthUser } from '../identity/index.js';
import * as assignmentQueries from './assignment-queries.js';
import * as queries from './member-queries.js';
import type { MemberWithUser } from './member-queries.js';
import * as projectQueries from './project-queries.js';
import type { ProjectServiceContext } from './service-context.js';

/** Thành viên dự án: thêm/gỡ, đổi vai trò/chức danh và grant theo dự án. */
export class ProjectMemberService {
  constructor(private readonly ctx: ProjectServiceContext) {}

  async listMembers(
    user: AuthUser,
    projectId: string,
    query: PaginationQuery,
  ): Promise<{ items: ProjectMemberDto[]; total: number; page: number; pageSize: number }> {
    const actor = await this.ctx.buildActor(user);
    const project = await this.ctx.loadProjectOr404(projectId);
    this.ctx.requireProjectRead(actor, projectId);

    const { items, total } = await queries.listMembers(this.ctx.db, projectId, {
      search: query.search,
      page: query.page,
      pageSize: query.pageSize,
    });
    const grants = await queries.listGrantsForMembers(
      this.ctx.db,
      items.map((row) => row.member.id),
    );
    const qaPositions = await assignmentQueries.listQaPositionSummaries(this.ctx.db, projectId);
    const qaPositionByUser = new Map(qaPositions.map((row) => [row.userId, row.position]));
    return {
      items: items.map((row) =>
        this.toMemberDto(row, grants.get(row.member.id) ?? [], {
          isPic: project.picUserId === row.userId,
          qaPosition: qaPositionByUser.get(row.userId) ?? null,
        }),
      ),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async addMember(
    user: AuthUser,
    projectId: string,
    input: AddProjectMemberRequest,
    requestId: string,
  ): Promise<ProjectMemberDto> {
    const actor = await this.ctx.buildActor(user);
    const project = await this.ctx.loadProjectOr404(projectId);
    this.ctx.requireProjectRead(actor, projectId);
    this.ctx.requireProjectCapability(actor, 'project:member:manage', projectId);
    this.ctx.requireNotArchived(project);

    const now = this.ctx.now();
    await this.ctx.db.transaction(async (tx) => {
      const locked = await projectQueries.lockProjectRow(tx, projectId);
      if (!locked) throw apiError('NOT_FOUND', 404);
      this.ctx.requireNotArchived(locked);

      const target = await queries.findUserByEmail(tx, input.email);
      if (!target) throw apiError('MEMBER_USER_NOT_FOUND', 404);
      if (target.status !== 'active') throw apiError('USER_NOT_ACTIVE', 409);

      const existing = await queries.findMembership(tx, projectId, target.id);
      if (existing?.status === 'active') throw apiError('MEMBER_ALREADY_EXISTS', 409);

      const title = input.title?.trim() ? input.title.trim() : null;
      if (existing) {
        await queries.reactivateMember(tx, existing.id, input.role, title, now);
      } else {
        await queries.insertMember(tx, {
          id: randomUUID(),
          projectId,
          userId: target.id,
          title,
          role: input.role,
          status: 'active',
          createdBy: user.id,
          createdAt: now,
          updatedAt: now,
        });
      }

      await writeAuditEvent(
        tx,
        {
          actorUserId: user.id,
          action: 'project_member.added',
          targetType: 'project_member',
          targetId: target.id,
          metadata: { projectId, role: input.role, reactivated: existing !== null },
          requestId,
        },
        now,
      );
    });

    return this.getMemberDto(projectId, input.email);
  }

  async updateMemberRole(
    user: AuthUser,
    projectId: string,
    targetUserId: string,
    input: UpdateProjectMemberRequest,
    requestId: string,
  ): Promise<ProjectMemberDto> {
    const actor = await this.ctx.buildActor(user);
    const project = await this.ctx.loadProjectOr404(projectId);
    this.ctx.requireProjectRead(actor, projectId);
    this.ctx.requireProjectCapability(actor, 'project:member:manage', projectId);
    this.ctx.requireNotArchived(project);

    const now = this.ctx.now();
    await this.ctx.db.transaction(async (tx) => {
      const locked = await projectQueries.lockProjectRow(tx, projectId);
      if (!locked) throw apiError('NOT_FOUND', 404);
      this.ctx.requireNotArchived(locked);

      const member = await queries.findMembership(tx, projectId, targetUserId);
      if (!member || member.status !== 'active') throw apiError('NOT_FOUND', 404);

      const nextRole = input.role ?? member.role;
      const nextTitle =
        input.title !== undefined
          ? input.title?.trim()
            ? input.title.trim()
            : null
          : member.title;
      const roleChanged = nextRole !== member.role;
      const titleChanged = nextTitle !== (member.title ?? null);
      if (!roleChanged && !titleChanged) return;

      if (roleChanged && nextRole === 'viewer') {
        if (locked.picUserId === targetUserId) {
          await assignmentQueries.setProjectPic(tx, projectId, null, now);
        }
        await assignmentQueries.deleteQaAssignment(tx, projectId, targetUserId);
      }

      if (roleChanged) {
        await this.assertNotRemovingLastManager(tx, actor, projectId, member);
      }
      await queries.updateMemberRole(tx, member.id, { role: nextRole, title: nextTitle }, now);
      await writeAuditEvent(
        tx,
        {
          actorUserId: user.id,
          action: 'project_member.role_changed',
          targetType: 'project_member',
          targetId: targetUserId,
          metadata: { projectId, fromRole: member.role, toRole: nextRole, titleChanged },
          requestId,
        },
        now,
      );
    });

    return this.getMemberDto(projectId, targetUserId, true);
  }

  async removeMember(
    user: AuthUser,
    projectId: string,
    targetUserId: string,
    requestId: string,
  ): Promise<void> {
    const actor = await this.ctx.buildActor(user);
    const project = await this.ctx.loadProjectOr404(projectId);
    this.ctx.requireProjectRead(actor, projectId);
    this.ctx.requireProjectCapability(actor, 'project:member:manage', projectId);
    this.ctx.requireNotArchived(project);

    const now = this.ctx.now();
    await this.ctx.db.transaction(async (tx) => {
      const locked = await projectQueries.lockProjectRow(tx, projectId);
      if (!locked) throw apiError('NOT_FOUND', 404);
      this.ctx.requireNotArchived(locked);

      const member = await queries.findMembership(tx, projectId, targetUserId);
      if (!member || member.status !== 'active') throw apiError('NOT_FOUND', 404);

      const hadPic = locked.picUserId === targetUserId;
      const qaPosition = await assignmentQueries.findQaPositionByUser(tx, projectId, targetUserId);
      if (hadPic) {
        await assignmentQueries.setProjectPic(tx, projectId, null, now);
      }
      if (qaPosition !== null) {
        await assignmentQueries.deleteQaAssignment(tx, projectId, targetUserId);
      }

      await this.assertNotRemovingLastManager(tx, actor, projectId, member);
      await queries.deactivateMember(tx, member.id, now);
      await queries.deleteGrantsForMember(tx, member.id);
      await writeAuditEvent(
        tx,
        {
          actorUserId: user.id,
          action: 'project_member.removed',
          targetType: 'project_member',
          targetId: targetUserId,
          metadata: {
            projectId,
            previousRole: member.role,
            clearedAssignments: [
              ...(hadPic ? ['pic'] : []),
              ...(qaPosition ? [`qa:${qaPosition}`] : []),
            ],
          },
          requestId,
        },
        now,
      );
    });
  }

  async setMemberGrant(
    user: AuthUser,
    projectId: string,
    targetUserId: string,
    input: SetProjectGrantRequest,
    requestId: string,
  ): Promise<ProjectMemberDto> {
    const actor = await this.ctx.buildActor(user);
    const project = await this.ctx.loadProjectOr404(projectId);
    this.ctx.requireProjectRead(actor, projectId);
    this.ctx.requireProjectCapability(actor, 'project:member:manage', projectId);
    this.ctx.requireNotArchived(project);

    const now = this.ctx.now();
    await this.ctx.db.transaction(async (tx) => {
      const locked = await projectQueries.lockProjectRow(tx, projectId);
      if (!locked) throw apiError('NOT_FOUND', 404);
      this.ctx.requireNotArchived(locked);

      const member = await queries.findMembership(tx, projectId, targetUserId);
      if (!member || member.status !== 'active') throw apiError('NOT_FOUND', 404);

      const hasGrant = await queries.findGrant(tx, member.id, input.capability);
      if (input.enabled && !hasGrant) {
        await queries.insertGrant(tx, {
          id: randomUUID(),
          memberId: member.id,
          capability: input.capability,
          grantedBy: user.id,
          createdAt: now,
        });
        await writeAuditEvent(
          tx,
          {
            actorUserId: user.id,
            action: 'project_member_grant.granted',
            targetType: 'project_member',
            targetId: targetUserId,
            metadata: { projectId, capability: input.capability },
            requestId,
          },
          now,
        );
      } else if (!input.enabled && hasGrant) {
        await queries.deleteGrant(tx, member.id, input.capability);
        await writeAuditEvent(
          tx,
          {
            actorUserId: user.id,
            action: 'project_member_grant.revoked',
            targetType: 'project_member',
            targetId: targetUserId,
            metadata: { projectId, capability: input.capability },
            requestId,
          },
          now,
        );
      }
    });

    return this.getMemberDto(projectId, targetUserId, true);
  }

  private async assertNotRemovingLastManager(
    tx: DatabaseTransaction,
    actor: AccessActor,
    projectId: string,
    member: ProjectMember,
  ): Promise<void> {
    if (isSystemAdmin(actor)) return;
    if (member.role !== 'manager') return;
    const count = await queries.countActiveManagers(tx, projectId);
    if (count <= 1) throw apiError('LAST_MANAGER_REQUIRED', 409);
  }

  private async getMemberDto(
    projectId: string,
    userIdOrEmail: string,
    byUserId = false,
  ): Promise<ProjectMemberDto> {
    const row = byUserId
      ? await queries.findMemberWithUser(this.ctx.db, projectId, userIdOrEmail)
      : await this.findMemberDtoByEmail(projectId, userIdOrEmail);
    if (!row) throw apiError('INTERNAL_ERROR', 500);
    const grants = await queries.listGrantsForMembers(this.ctx.db, [row.member.id]);
    const project = await projectQueries.findProjectById(this.ctx.db, projectId);
    const qaPosition = await assignmentQueries.findQaPositionByUser(
      this.ctx.db,
      projectId,
      row.userId,
    );
    return this.toMemberDto(row, grants.get(row.member.id) ?? [], {
      isPic: project?.picUserId === row.userId,
      qaPosition,
    });
  }

  private async findMemberDtoByEmail(
    projectId: string,
    email: string,
  ): Promise<MemberWithUser | null> {
    const target = await queries.findUserByEmail(this.ctx.db, email);
    if (!target) return null;
    return queries.findMemberWithUser(this.ctx.db, projectId, target.id);
  }

  private toMemberDto(
    row: MemberWithUser,
    grants: readonly GrantCapability[],
    flags: { isPic: boolean; qaPosition: ProjectQaPosition | null },
  ): ProjectMemberDto {
    return {
      userId: row.userId,
      email: row.email,
      displayName: row.displayName,
      systemRole: row.systemRole,
      userStatus: row.userStatus,
      title: row.member.title,
      role: row.member.role,
      grants: [...grants],
      isPic: flags.isPic,
      qaPosition: flags.qaPosition,
      joinedAt: row.member.createdAt.toISOString(),
    };
  }
}
