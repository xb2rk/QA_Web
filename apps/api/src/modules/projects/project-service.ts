import { randomUUID } from 'node:crypto';
import { can } from '@aether/access';
import type {
  CreateProjectRequest,
  PaginationQuery,
  ProjectDto,
  ProjectSummary,
  UpdateProjectRequest,
} from '@aether/contracts';
import { resolveUniqueProjectCode } from '@aether/domain';
import { writeAuditEvent } from '../../lib/audit.js';
import { apiError, isUniqueViolation } from '../../lib/errors.js';
import type { AuthUser } from '../identity/index.js';
import * as assignmentQueries from './assignment-queries.js';
import * as queries from './project-queries.js';
import type { ProjectServiceContext } from './service-context.js';

export interface ListProjectsQuery extends PaginationQuery {
  includeArchived: boolean;
}

/** Vòng đời dự án: tạo, đọc, sửa, lưu trữ/khôi phục và danh sách theo phạm vi. */
export class ProjectService {
  constructor(private readonly ctx: ProjectServiceContext) {}

  async listProjects(
    user: AuthUser,
    query: ListProjectsQuery,
  ): Promise<{ items: ProjectSummary[]; total: number; page: number; pageSize: number }> {
    const actor = await this.ctx.buildActor(user);
    const globalReader = can(actor, 'project:read', { scope: 'global' });
    const { items, total } = await queries.listScopedProjects(
      this.ctx.db,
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
      this.ctx.db,
      items.map((project) => project.id),
    );
    const picSummaries = await assignmentQueries.listPicSummariesForProjects(
      this.ctx.db,
      items.map((project) => project.id),
      items.flatMap((project) => (project.picUserId ? [project.picUserId] : [])),
    );
    const qaPositions = await assignmentQueries.listQaPositionsForProjects(
      this.ctx.db,
      items.map((project) => project.id),
    );
    return {
      items: items.map((project) =>
        this.ctx.toProjectSummary(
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
    const actor = await this.ctx.buildActor(user);
    this.ctx.requireGlobal(actor, 'project:create');

    const now = this.ctx.now();
    const projectId = randomUUID();
    let finalCode = input.code;

    await this.ctx.db.transaction(async (tx) => {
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

    const project = await queries.findProjectById(this.ctx.db, projectId);
    if (!project) throw apiError('INTERNAL_ERROR', 500);
    return this.ctx.toProjectDto(project);
  }

  async getProject(user: AuthUser, projectId: string): Promise<ProjectDto> {
    const actor = await this.ctx.buildActor(user);
    const project = await this.ctx.loadProjectOr404(projectId);
    this.ctx.requireProjectRead(actor, projectId);
    return this.ctx.toProjectDto(project);
  }

  async updateProject(
    user: AuthUser,
    projectId: string,
    input: UpdateProjectRequest,
    requestId: string,
  ): Promise<ProjectDto> {
    const actor = await this.ctx.buildActor(user);
    const project = await this.ctx.loadProjectOr404(projectId);
    this.ctx.requireProjectRead(actor, projectId);
    this.ctx.requireProjectCapability(actor, 'project:update', projectId);
    this.ctx.requireNotArchived(project);

    const now = this.ctx.now();
    const updated = await this.ctx.db.transaction(async (tx) => {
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
      const fresh = await queries.findProjectById(this.ctx.db, projectId);
      if (!fresh) throw apiError('NOT_FOUND', 404);
      if (fresh.status === 'archived') throw apiError('PROJECT_ARCHIVED', 409);
      throw apiError('PROJECT_REVISION_CONFLICT', 409);
    }

    const fresh = await queries.findProjectById(this.ctx.db, projectId);
    if (!fresh) throw apiError('NOT_FOUND', 404);
    return this.ctx.toProjectDto(fresh);
  }

  async archiveProject(user: AuthUser, projectId: string, requestId: string): Promise<ProjectDto> {
    return this.setArchived(user, projectId, true, requestId);
  }

  async restoreProject(user: AuthUser, projectId: string, requestId: string): Promise<ProjectDto> {
    return this.setArchived(user, projectId, false, requestId);
  }

  private async setArchived(
    user: AuthUser,
    projectId: string,
    archived: boolean,
    requestId: string,
  ): Promise<ProjectDto> {
    const actor = await this.ctx.buildActor(user);
    this.ctx.requireGlobal(actor, 'project:archive');

    const now = this.ctx.now();
    await this.ctx.db.transaction(async (tx) => {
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

    const project = await queries.findProjectById(this.ctx.db, projectId);
    if (!project) throw apiError('NOT_FOUND', 404);
    return this.ctx.toProjectDto(project);
  }
}
