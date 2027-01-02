import { can, type AccessActor, type Capability } from '@aether/access';
import type {
  ProjectDto,
  ProjectManagerSummary,
  ProjectQaPosition,
  ProjectQaPositions,
  ProjectSummary,
} from '@aether/contracts';
import type { Database, Project } from '@aether/db';
import { toAccessActor } from '../../lib/actor.js';
import { apiError } from '../../lib/errors.js';
import type { AuthUser } from '../identity/index.js';
import * as assignmentQueries from './assignment-queries.js';
import * as projectQueries from './project-queries.js';

/**
 * Ngữ cảnh dùng chung cho các service con của module projects: kết nối DB,
 * đồng hồ và các helper kiểm quyền/đọc dự án mà mọi subdomain đều cần.
 */
export class ProjectServiceContext {
  constructor(
    readonly db: Database,
    readonly now: () => Date,
  ) {}

  async buildActor(user: AuthUser): Promise<AccessActor> {
    const accessible = await projectQueries.loadAccessibleProjects(this.db, user.id);
    return toAccessActor(
      user,
      accessible.map((project) => ({
        projectId: project.id,
        role: project.role,
        grants: project.grants,
      })),
    );
  }

  requireGlobal(actor: AccessActor, capability: Capability): void {
    if (!can(actor, capability, { scope: 'global' })) throw apiError('FORBIDDEN', 403);
  }

  requireProjectRead(actor: AccessActor, projectId: string): void {
    if (!can(actor, 'project:read', { scope: 'project', projectId })) {
      throw apiError('NOT_FOUND', 404);
    }
  }

  requireProjectCapability(actor: AccessActor, capability: Capability, projectId: string): void {
    if (!can(actor, capability, { scope: 'project', projectId })) {
      throw apiError('FORBIDDEN', 403);
    }
  }

  requireNotArchived(project: Project): void {
    if (project.status === 'archived') throw apiError('PROJECT_ARCHIVED', 409);
  }

  async loadProjectOr404(projectId: string): Promise<Project> {
    const project = await projectQueries.findProjectById(this.db, projectId);
    if (!project) throw apiError('NOT_FOUND', 404);
    return project;
  }

  async toProjectDto(project: Project): Promise<ProjectDto> {
    const [managers, counts, pic, qaPositions] = await Promise.all([
      projectQueries.listProjectManagers(this.db, project.id),
      projectQueries.countActiveMembers(this.db, [project.id]),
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

  toProjectSummary(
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

  private async getPicSummary(project: Project): Promise<ProjectManagerSummary | null> {
    if (!project.picUserId) return null;
    const summaries = await assignmentQueries.findProjectUserSummaries(this.db, project.id, [
      project.picUserId,
    ]);
    return summaries.get(project.picUserId) ?? null;
  }

  private async getQaPositions(projectId: string): Promise<ProjectQaPositions> {
    const rows = await assignmentQueries.listQaPositionSummaries(this.db, projectId);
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
}
