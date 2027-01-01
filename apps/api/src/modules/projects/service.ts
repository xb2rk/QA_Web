import { randomUUID } from 'node:crypto';
import { can, type AccessActor, type Capability } from '@aether/access';
import {
  apiErrorMessages,
  type AddProjectMemberRequest,
  type ApiErrorCode,
  type CreateProjectLinkRequest,
  type CreateProjectRequest,
  type GrantCapability,
  type PaginationQuery,
  type ProjectDto,
  type ProjectLinkDto,
  type ProjectManagerSummary,
  type ProjectMemberDto,
  type ProjectQaPosition,
  type ProjectQaPositions,
  type ProjectSummary,
  type SetProjectGrantRequest,
  type SetProjectPicRequest,
  type SetProjectQaPositionsRequest,
  type UpdateProjectLinkRequest,
  type UpdateProjectMemberRequest,
  type UpdateProjectRequest,
} from '@aether/contracts';
import { resolveUniqueProjectCode } from '@aether/domain';
import type {
  Database,
  DatabaseTransaction,
  Project,
  ProjectLink,
  ProjectMember,
} from '@aether/db';
import { writeAuditEvent } from '../../lib/audit.js';
import { AppError, isUniqueViolation } from '../../lib/errors.js';
import type { AuthUser } from '../identity/index.js';
import * as queries from './queries.js';
import type { MemberWithUser } from './queries.js';

function apiError(code: ApiErrorCode, status: number): AppError {
  return new AppError(code, apiErrorMessages[code], status);
}

export interface ListProjectsQuery extends PaginationQuery {
  includeArchived: boolean;
}

export class ProjectsService {
  constructor(
    private readonly db: Database,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async listProjects(
    user: AuthUser,
    query: ListProjectsQuery,
  ): Promise<{ items: ProjectSummary[]; total: number; page: number; pageSize: number }> {
    const actor = await this.buildActor(user);
    const globalReader = can(actor, 'project:read', { scope: 'global' });
    const { items, total } = await queries.listScopedProjects(
      this.db,
      globalReader ? null : user.id,
      {
        search: query.search,
        // Toggle theo phạm vi: thành viên xem được dự án đã lưu trữ của chính mình,
        // Admin/QA xem toàn bộ — phạm vi đã lọc ở tầng truy vấn.
        includeArchived: query.includeArchived,
        page: query.page,
        pageSize: query.pageSize,
      },
    );
    const counts = await queries.countActiveMembers(
      this.db,
      items.map((project) => project.id),
    );
    const picSummaries = await queries.listPicSummariesForProjects(
      this.db,
      items.map((project) => project.id),
      items.flatMap((project) => (project.picUserId ? [project.picUserId] : [])),
    );
    const qaPositions = await queries.listQaPositionsForProjects(
      this.db,
      items.map((project) => project.id),
    );
    return {
      items: items.map((project) =>
        this.toProjectSummary(
          project,
          counts.get(project.id) ?? 0,
          picSummaries.get(project.id) ?? null,
          qaPositions.get(project.id)?.primary ?? null,
          qaPositions.get(project.id)?.secondary ?? null,
        ),
      ),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async createProject(
    user: AuthUser,
    input: CreateProjectRequest,
    requestId: string,
  ): Promise<ProjectDto> {
    const actor = await this.buildActor(user);
    this.requireGlobal(actor, 'project:create');

    const now = this.now();
    const projectId = randomUUID();
    let finalCode = input.code;

    await this.db.transaction(async (tx) => {
      const buildRow = (code: string) =>
        ({
          id: projectId,
          code,
          name: input.name,
          description: input.description ?? null,
          status: 'active' as const,
          revision: 1,
          picUserId: null,
          createdBy: user.id,
          archivedAt: null,
          createdAt: now,
          updatedAt: now,
        }) satisfies Parameters<typeof queries.insertProject>[1];

      if (input.code) {
        try {
          await queries.insertProject(tx, buildRow(input.code));
        } catch (error) {
          if (isUniqueViolation(error)) throw apiError('PROJECT_CODE_EXISTS', 409);
          throw error;
        }
      } else {
        let inserted = false;
        for (let attempt = 0; attempt < 5 && !inserted; attempt += 1) {
          const candidate = await resolveUniqueProjectCode(
            input.name,
            async (code) => (await queries.findProjectByCode(tx, code)) !== null,
          );
          try {
            await queries.insertProject(tx, buildRow(candidate));
            finalCode = candidate;
            inserted = true;
          } catch (error) {
            if (!isUniqueViolation(error)) throw error;
          }
        }
        if (!inserted) throw apiError('PROJECT_CODE_EXISTS', 409);
      }

      await writeAuditEvent(
        tx,
        {
          actorUserId: user.id,
          action: 'project.created',
          targetType: 'project',
          targetId: projectId,
          metadata: { code: finalCode },
          requestId,
        },
        now,
      );
    });

    const project = await queries.findProjectById(this.db, projectId);
    if (!project) throw apiError('INTERNAL_ERROR', 500);
    return this.toProjectDto(project);
  }

  async getProject(user: AuthUser, projectId: string): Promise<ProjectDto> {
    const actor = await this.buildActor(user);
    const project = await this.loadProjectOr404(projectId);
    this.requireProjectRead(actor, projectId);
    return this.toProjectDto(project);
  }

  async updateProject(
    user: AuthUser,
    projectId: string,
    input: UpdateProjectRequest,
    requestId: string,
  ): Promise<ProjectDto> {
    const actor = await this.buildActor(user);
    const project = await this.loadProjectOr404(projectId);
    this.requireProjectRead(actor, projectId);
    this.requireProjectCapability(actor, 'project:update', projectId);
    this.requireNotArchived(project);

    const now = this.now();
    const updated = await this.db.transaction(async (tx) => {
      const applied = await queries.updateProjectFields(tx, projectId, {
        name: input.name ?? project.name,
        description: input.description !== undefined ? input.description : project.description,
        expectedRevision: input.expectedRevision,
        now,
      });
      if (!applied) return false;
      await writeAuditEvent(
        tx,
        {
          actorUserId: user.id,
          action: 'project.updated',
          targetType: 'project',
          targetId: projectId,
          metadata: { revision: input.expectedRevision + 1 },
          requestId,
        },
        now,
      );
      return true;
    });

    if (!updated) {
      const fresh = await queries.findProjectById(this.db, projectId);
      if (!fresh) throw apiError('NOT_FOUND', 404);
      if (fresh.status === 'archived') throw apiError('PROJECT_ARCHIVED', 409);
      throw apiError('PROJECT_REVISION_CONFLICT', 409);
    }

    const fresh = await queries.findProjectById(this.db, projectId);
    if (!fresh) throw apiError('NOT_FOUND', 404);
    return this.toProjectDto(fresh);
  }

  async archiveProject(user: AuthUser, projectId: string, requestId: string): Promise<ProjectDto> {
    return this.setArchived(user, projectId, true, requestId);
  }

  async restoreProject(user: AuthUser, projectId: string, requestId: string): Promise<ProjectDto> {
    return this.setArchived(user, projectId, false, requestId);
  }

  async listLinks(
    user: AuthUser,
    projectId: string,
    query: PaginationQuery,
  ): Promise<{ items: ProjectLinkDto[]; total: number; page: number; pageSize: number }> {
    const actor = await this.buildActor(user);
    await this.loadProjectOr404(projectId);
    this.requireProjectRead(actor, projectId);
    const { items, total } = await queries.listLinks(this.db, projectId, {
      page: query.page,
      pageSize: query.pageSize,
    });
    return {
      items: items.map((link) => this.toLinkDto(link)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async createLink(
    user: AuthUser,
    projectId: string,
    input: CreateProjectLinkRequest,
    requestId: string,
  ): Promise<ProjectLinkDto> {
    const actor = await this.buildActor(user);
    const project = await this.loadProjectOr404(projectId);
    this.requireProjectRead(actor, projectId);
    this.requireProjectCapability(actor, 'project:link:manage', projectId);
    this.requireNotArchived(project);

    const now = this.now();
    const linkId = randomUUID();
    const sortOrder = input.sortOrder ?? 0;
    await this.db.transaction(async (tx) => {
      await queries.insertLink(tx, {
        id: linkId,
        projectId,
        title: input.title,
        url: input.url,
        kind: input.kind ?? 'other',
        sortOrder,
        createdBy: user.id,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      });
      await writeAuditEvent(
        tx,
        {
          actorUserId: user.id,
          action: 'project_link.created',
          targetType: 'project_link',
          targetId: linkId,
          metadata: { projectId, sortOrder },
          requestId,
        },
        now,
      );
    });

    const link = await queries.findLink(this.db, projectId, linkId);
    if (!link) throw apiError('INTERNAL_ERROR', 500);
    return this.toLinkDto(link);
  }

  async updateLink(
    user: AuthUser,
    projectId: string,
    linkId: string,
    input: UpdateProjectLinkRequest,
    requestId: string,
  ): Promise<ProjectLinkDto> {
    const actor = await this.buildActor(user);
    const project = await this.loadProjectOr404(projectId);
    this.requireProjectRead(actor, projectId);
    this.requireProjectCapability(actor, 'project:link:manage', projectId);
    this.requireNotArchived(project);

    const existing = await queries.findLink(this.db, projectId, linkId);
    if (!existing) throw apiError('NOT_FOUND', 404);

    const now = this.now();
    await this.db.transaction(async (tx) => {
      await queries.updateLink(tx, linkId, {
        title: input.title,
        url: input.url,
        kind: input.kind,
        sortOrder: input.sortOrder,
        now,
      });
      await writeAuditEvent(
        tx,
        {
          actorUserId: user.id,
          action: 'project_link.updated',
          targetType: 'project_link',
          targetId: linkId,
          metadata: { projectId, fields: Object.keys(input) },
          requestId,
        },
        now,
      );
    });

    const link = await queries.findLink(this.db, projectId, linkId);
    if (!link) throw apiError('NOT_FOUND', 404);
    return this.toLinkDto(link);
  }

  async deleteLink(
    user: AuthUser,
    projectId: string,
    linkId: string,
    requestId: string,
  ): Promise<void> {
    const actor = await this.buildActor(user);
    const project = await this.loadProjectOr404(projectId);
    this.requireProjectRead(actor, projectId);
    this.requireProjectCapability(actor, 'project:link:manage', projectId);
    this.requireNotArchived(project);

    const existing = await queries.findLink(this.db, projectId, linkId);
    if (!existing) throw apiError('NOT_FOUND', 404);

    const now = this.now();
    await this.db.transaction(async (tx) => {
      await queries.softDeleteLink(tx, linkId, now);
      await writeAuditEvent(
        tx,
        {
          actorUserId: user.id,
          action: 'project_link.deleted',
          targetType: 'project_link',
          targetId: linkId,
          metadata: { projectId },
          requestId,
        },
        now,
      );
    });
  }

  async listMembers(
    user: AuthUser,
    projectId: string,
    query: PaginationQuery,
  ): Promise<{ items: ProjectMemberDto[]; total: number; page: number; pageSize: number }> {
    const actor = await this.buildActor(user);
    const project = await this.loadProjectOr404(projectId);
    this.requireProjectRead(actor, projectId);

    const { items, total } = await queries.listMembers(this.db, projectId, {
      search: query.search,
      page: query.page,
      pageSize: query.pageSize,
    });
    const grants = await queries.listGrantsForMembers(
      this.db,
      items.map((row) => row.member.id),
    );
    const qaPositions = await queries.listQaPositionSummaries(this.db, projectId);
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
    const actor = await this.buildActor(user);
    const project = await this.loadProjectOr404(projectId);
    this.requireProjectRead(actor, projectId);
    this.requireProjectCapability(actor, 'project:member:manage', projectId);
    this.requireNotArchived(project);

    const now = this.now();
    await this.db.transaction(async (tx) => {
      const locked = await queries.lockProjectRow(tx, projectId);
      if (!locked) throw apiError('NOT_FOUND', 404);
      this.requireNotArchived(locked);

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
    const actor = await this.buildActor(user);
    const project = await this.loadProjectOr404(projectId);
    this.requireProjectRead(actor, projectId);
    this.requireProjectCapability(actor, 'project:member:manage', projectId);
    this.requireNotArchived(project);

    const now = this.now();
    await this.db.transaction(async (tx) => {
      const locked = await queries.lockProjectRow(tx, projectId);
      if (!locked) throw apiError('NOT_FOUND', 404);
      this.requireNotArchived(locked);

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
        const qaPosition = await queries.findQaPositionByUser(tx, projectId, targetUserId);
        if (locked.picUserId === targetUserId || qaPosition !== null) {
          throw apiError('PROJECT_ASSIGNMENT_LOCKED', 409);
        }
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
    const actor = await this.buildActor(user);
    const project = await this.loadProjectOr404(projectId);
    this.requireProjectRead(actor, projectId);
    this.requireProjectCapability(actor, 'project:member:manage', projectId);
    this.requireNotArchived(project);

    const now = this.now();
    await this.db.transaction(async (tx) => {
      const locked = await queries.lockProjectRow(tx, projectId);
      if (!locked) throw apiError('NOT_FOUND', 404);
      this.requireNotArchived(locked);

      const member = await queries.findMembership(tx, projectId, targetUserId);
      if (!member || member.status !== 'active') throw apiError('NOT_FOUND', 404);

      const qaPosition = await queries.findQaPositionByUser(tx, projectId, targetUserId);
      if (locked.picUserId === targetUserId || qaPosition !== null) {
        throw apiError('PROJECT_ASSIGNMENT_LOCKED', 409);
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
          metadata: { projectId, previousRole: member.role },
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
    const actor = await this.buildActor(user);
    const project = await this.loadProjectOr404(projectId);
    this.requireProjectRead(actor, projectId);
    this.requireProjectCapability(actor, 'project:member:manage', projectId);
    this.requireNotArchived(project);

    const now = this.now();
    await this.db.transaction(async (tx) => {
      const locked = await queries.lockProjectRow(tx, projectId);
      if (!locked) throw apiError('NOT_FOUND', 404);
      this.requireNotArchived(locked);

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

  async setPic(
    user: AuthUser,
    projectId: string,
    input: SetProjectPicRequest,
    requestId: string,
  ): Promise<ProjectDto> {
    const actor = await this.buildActor(user);
    const project = await this.loadProjectOr404(projectId);
    this.requireProjectRead(actor, projectId);
    this.requireProjectCapability(actor, 'project:update', projectId);
    this.requireNotArchived(project);

    const now = this.now();
    await this.db.transaction(async (tx) => {
      const locked = await queries.lockProjectRow(tx, projectId);
      if (!locked) throw apiError('NOT_FOUND', 404);
      this.requireNotArchived(locked);
      if (locked.picUserId === input.userId) return;

      if (input.userId !== null) {
        const member = await queries.findMembership(tx, projectId, input.userId);
        if (!member || member.status !== 'active') throw apiError('NOT_FOUND', 404);
        if (member.role === 'viewer') throw apiError('PROJECT_ASSIGNEE_NOT_ELIGIBLE', 409);
      }

      await queries.setProjectPic(tx, projectId, input.userId, now);
      await writeAuditEvent(
        tx,
        {
          actorUserId: user.id,
          action: 'project.pic_changed',
          targetType: 'project',
          targetId: projectId,
          metadata: { projectId, picUserId: input.userId },
          requestId,
        },
        now,
      );
    });

    const fresh = await queries.findProjectById(this.db, projectId);
    if (!fresh) throw apiError('NOT_FOUND', 404);
    return this.toProjectDto(fresh);
  }

  async setQaPositions(
    user: AuthUser,
    projectId: string,
    input: SetProjectQaPositionsRequest,
    requestId: string,
  ): Promise<ProjectDto> {
    const actor = await this.buildActor(user);
    const project = await this.loadProjectOr404(projectId);
    this.requireProjectRead(actor, projectId);
    this.requireProjectCapability(actor, 'project:update', projectId);
    this.requireNotArchived(project);

    const now = this.now();
    await this.db.transaction(async (tx) => {
      const locked = await queries.lockProjectRow(tx, projectId);
      if (!locked) throw apiError('NOT_FOUND', 404);
      this.requireNotArchived(locked);

      const assignedUserIds = [input.primaryUserId, input.secondaryUserId].filter(
        (userId): userId is string => userId !== null,
      );
      for (const assignedUserId of assignedUserIds) {
        const member = await queries.findMembership(tx, projectId, assignedUserId);
        if (!member || member.status !== 'active') throw apiError('NOT_FOUND', 404);
        if (member.role === 'viewer') throw apiError('PROJECT_ASSIGNEE_NOT_ELIGIBLE', 409);
      }

      await queries.replaceQaPositions(tx, projectId, [
        ...(input.primaryUserId
          ? [
              {
                id: randomUUID(),
                projectId,
                userId: input.primaryUserId,
                position: 'primary' as const,
                assignedBy: user.id,
                createdAt: now,
                updatedAt: now,
              },
            ]
          : []),
        ...(input.secondaryUserId
          ? [
              {
                id: randomUUID(),
                projectId,
                userId: input.secondaryUserId,
                position: 'secondary' as const,
                assignedBy: user.id,
                createdAt: now,
                updatedAt: now,
              },
            ]
          : []),
      ]);
      await writeAuditEvent(
        tx,
        {
          actorUserId: user.id,
          action: 'project.qa_positions_changed',
          targetType: 'project',
          targetId: projectId,
          metadata: {
            projectId,
            primaryUserId: input.primaryUserId,
            secondaryUserId: input.secondaryUserId,
          },
          requestId,
        },
        now,
      );
    });

    const fresh = await queries.findProjectById(this.db, projectId);
    if (!fresh) throw apiError('NOT_FOUND', 404);
    return this.toProjectDto(fresh);
  }

  private async setArchived(
    user: AuthUser,
    projectId: string,
    archived: boolean,
    requestId: string,
  ): Promise<ProjectDto> {
    const actor = await this.buildActor(user);
    this.requireGlobal(actor, 'project:archive');

    const now = this.now();
    await this.db.transaction(async (tx) => {
      const locked = await queries.lockProjectRow(tx, projectId);
      if (!locked) throw apiError('NOT_FOUND', 404);
      if (archived && locked.status === 'archived') throw apiError('PROJECT_ARCHIVED', 409);
      if (!archived && locked.status !== 'archived') {
        throw apiError('PROJECT_NOT_ARCHIVED', 409);
      }
      await queries.updateProjectStatus(tx, projectId, {
        status: archived ? 'archived' : 'active',
        archivedAt: archived ? now : null,
        revision: locked.revision + 1,
        now,
      });
      await writeAuditEvent(
        tx,
        {
          actorUserId: user.id,
          action: archived ? 'project.archived' : 'project.restored',
          targetType: 'project',
          targetId: projectId,
          metadata: { code: locked.code },
          requestId,
        },
        now,
      );
    });

    const project = await queries.findProjectById(this.db, projectId);
    if (!project) throw apiError('NOT_FOUND', 404);
    return this.toProjectDto(project);
  }

  private async buildActor(user: AuthUser): Promise<AccessActor> {
    const accessible = await queries.loadAccessibleProjects(this.db, user.id);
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

  private requireGlobal(actor: AccessActor, capability: Capability): void {
    if (!can(actor, capability, { scope: 'global' })) throw apiError('FORBIDDEN', 403);
  }

  private requireProjectRead(actor: AccessActor, projectId: string): void {
    if (!can(actor, 'project:read', { scope: 'project', projectId })) {
      throw apiError('NOT_FOUND', 404);
    }
  }

  private requireProjectCapability(
    actor: AccessActor,
    capability: Capability,
    projectId: string,
  ): void {
    if (!can(actor, capability, { scope: 'project', projectId })) {
      throw apiError('FORBIDDEN', 403);
    }
  }

  private requireNotArchived(project: Project): void {
    if (project.status === 'archived') throw apiError('PROJECT_ARCHIVED', 409);
  }

  private async loadProjectOr404(projectId: string): Promise<Project> {
    const project = await queries.findProjectById(this.db, projectId);
    if (!project) throw apiError('NOT_FOUND', 404);
    return project;
  }

  private async assertNotRemovingLastManager(
    tx: DatabaseTransaction,
    actor: AccessActor,
    projectId: string,
    member: ProjectMember,
  ): Promise<void> {
    if (actor.systemRole === 'admin') return;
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
      ? await queries.findMemberWithUser(this.db, projectId, userIdOrEmail)
      : await this.findMemberDtoByEmail(projectId, userIdOrEmail);
    if (!row) throw apiError('INTERNAL_ERROR', 500);
    const grants = await queries.listGrantsForMembers(this.db, [row.member.id]);
    const project = await queries.findProjectById(this.db, projectId);
    const qaPosition = await queries.findQaPositionByUser(this.db, projectId, row.userId);
    return this.toMemberDto(row, grants.get(row.member.id) ?? [], {
      isPic: project?.picUserId === row.userId,
      qaPosition,
    });
  }

  private async findMemberDtoByEmail(
    projectId: string,
    email: string,
  ): Promise<MemberWithUser | null> {
    const target = await queries.findUserByEmail(this.db, email);
    if (!target) return null;
    return queries.findMemberWithUser(this.db, projectId, target.id);
  }

  private async toProjectDto(project: Project): Promise<ProjectDto> {
    const [managers, counts, pic, qaPositions] = await Promise.all([
      queries.listProjectManagers(this.db, project.id),
      queries.countActiveMembers(this.db, [project.id]),
      this.getPicSummary(project),
      this.getQaPositions(project.id),
    ]);
    return {
      id: project.id,
      code: project.code,
      name: project.name,
      description: project.description,
      status: project.status,
      revision: project.revision,
      memberCount: counts.get(project.id) ?? 0,
      managers,
      pic,
      qaPositions,
      archivedAt: project.archivedAt?.toISOString() ?? null,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
    };
  }

  private async getPicSummary(project: Project): Promise<ProjectManagerSummary | null> {
    if (!project.picUserId) return null;
    const summaries = await queries.findProjectUserSummaries(this.db, project.id, [
      project.picUserId,
    ]);
    return summaries.get(project.picUserId) ?? null;
  }

  private async getQaPositions(projectId: string): Promise<ProjectQaPositions> {
    const rows = await queries.listQaPositionSummaries(this.db, projectId);
    const toSummary = (position: ProjectQaPosition) => {
      const row = rows.find((item) => item.position === position);
      return row
        ? {
            userId: row.userId,
            email: row.email,
            displayName: row.displayName,
            title: row.title,
          }
        : null;
    };
    return { primary: toSummary('primary'), secondary: toSummary('secondary') };
  }

  private toProjectSummary(
    project: Project,
    memberCount: number,
    pic: ProjectManagerSummary | null,
    qaPrimary: ProjectManagerSummary | null,
    qaSecondary: ProjectManagerSummary | null,
  ): ProjectSummary {
    return {
      id: project.id,
      code: project.code,
      name: project.name,
      status: project.status,
      memberCount,
      pic,
      qaPrimary,
      qaSecondary,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
    };
  }

  private toLinkDto(link: ProjectLink): ProjectLinkDto {
    return {
      id: link.id,
      projectId: link.projectId,
      title: link.title,
      url: link.url,
      kind: link.kind,
      sortOrder: link.sortOrder,
      createdAt: link.createdAt.toISOString(),
      updatedAt: link.updatedAt.toISOString(),
    };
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
