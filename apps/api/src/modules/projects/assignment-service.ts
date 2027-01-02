import { randomUUID } from 'node:crypto';
import type {
  ProjectDto,
  SetProjectPicRequest,
  SetProjectQaPositionsRequest,
} from '@aether/contracts';
import { writeAuditEvent } from '../../lib/audit.js';
import { apiError } from '../../lib/errors.js';
import type { AuthUser } from '../identity/index.js';
import * as assignmentQueries from './assignment-queries.js';
import * as memberQueries from './member-queries.js';
import * as projectQueries from './project-queries.js';
import type { ProjectServiceContext } from './service-context.js';

/** Phân công dự án: PIC và QA chính/phụ. */
export class ProjectAssignmentService {
  constructor(private readonly ctx: ProjectServiceContext) {}

  async setPic(
    user: AuthUser,
    projectId: string,
    input: SetProjectPicRequest,
    requestId: string,
  ): Promise<ProjectDto> {
    const actor = await this.ctx.buildActor(user);
    const project = await this.ctx.loadProjectOr404(projectId);
    this.ctx.requireProjectRead(actor, projectId);
    this.ctx.requireProjectCapability(actor, 'project:update', projectId);
    this.ctx.requireNotArchived(project);

    const now = this.ctx.now();
    await this.ctx.db.transaction(async (tx) => {
      const locked = await projectQueries.lockProjectRow(tx, projectId);
      if (!locked) throw apiError('NOT_FOUND', 404);
      this.ctx.requireNotArchived(locked);
      if (locked.picUserId === input.userId) return;

      if (input.userId !== null) {
        const member = await memberQueries.findMembership(tx, projectId, input.userId);
        if (!member || member.status !== 'active') throw apiError('NOT_FOUND', 404);
        if (member.role === 'viewer') throw apiError('PROJECT_ASSIGNEE_NOT_ELIGIBLE', 409);
      }

      await assignmentQueries.setProjectPic(tx, projectId, input.userId, now);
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

    const fresh = await projectQueries.findProjectById(this.ctx.db, projectId);
    if (!fresh) throw apiError('NOT_FOUND', 404);
    return this.ctx.toProjectDto(fresh);
  }

  async setQaPositions(
    user: AuthUser,
    projectId: string,
    input: SetProjectQaPositionsRequest,
    requestId: string,
  ): Promise<ProjectDto> {
    const actor = await this.ctx.buildActor(user);
    const project = await this.ctx.loadProjectOr404(projectId);
    this.ctx.requireProjectRead(actor, projectId);
    this.ctx.requireProjectCapability(actor, 'project:update', projectId);
    this.ctx.requireNotArchived(project);

    const now = this.ctx.now();
    await this.ctx.db.transaction(async (tx) => {
      const locked = await projectQueries.lockProjectRow(tx, projectId);
      if (!locked) throw apiError('NOT_FOUND', 404);
      this.ctx.requireNotArchived(locked);

      const assignedUserIds = [input.primaryUserId, input.secondaryUserId].filter(
        (userId): userId is string => userId !== null,
      );
      for (const assignedUserId of assignedUserIds) {
        const member = await memberQueries.findMembership(tx, projectId, assignedUserId);
        if (!member || member.status !== 'active') throw apiError('NOT_FOUND', 404);
        if (member.role === 'viewer') throw apiError('PROJECT_ASSIGNEE_NOT_ELIGIBLE', 409);
      }

      await assignmentQueries.replaceQaPositions(tx, projectId, [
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

    const fresh = await projectQueries.findProjectById(this.ctx.db, projectId);
    if (!fresh) throw apiError('NOT_FOUND', 404);
    return this.ctx.toProjectDto(fresh);
  }
}
