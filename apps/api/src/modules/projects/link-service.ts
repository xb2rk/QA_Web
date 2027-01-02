import { randomUUID } from 'node:crypto';
import type {
  CreateProjectLinkRequest,
  PaginationQuery,
  ProjectLinkDto,
  UpdateProjectLinkRequest,
} from '@aether/contracts';
import type { ProjectLink } from '@aether/db';
import { writeAuditEvent } from '../../lib/audit.js';
import { apiError } from '../../lib/errors.js';
import type { AuthUser } from '../identity/index.js';
import * as queries from './link-queries.js';
import type { ProjectServiceContext } from './service-context.js';

/** Liên kết dự án: liệt kê, thêm, sửa, xóa mềm. */
export class ProjectLinkService {
  constructor(private readonly ctx: ProjectServiceContext) {}

  async listLinks(
    user: AuthUser,
    projectId: string,
    query: PaginationQuery,
  ): Promise<{ items: ProjectLinkDto[]; total: number; page: number; pageSize: number }> {
    const actor = await this.ctx.buildActor(user);
    await this.ctx.loadProjectOr404(projectId);
    this.ctx.requireProjectRead(actor, projectId);
    const { items, total } = await queries.listLinks(this.ctx.db, projectId, {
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
    const actor = await this.ctx.buildActor(user);
    const project = await this.ctx.loadProjectOr404(projectId);
    this.ctx.requireProjectRead(actor, projectId);
    this.ctx.requireProjectCapability(actor, 'project:link:manage', projectId);
    this.ctx.requireNotArchived(project);

    const now = this.ctx.now();
    const linkId = randomUUID();
    const sortOrder = input.sortOrder ?? 0;
    await this.ctx.db.transaction(async (tx) => {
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

    const link = await queries.findLink(this.ctx.db, projectId, linkId);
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
    const actor = await this.ctx.buildActor(user);
    const project = await this.ctx.loadProjectOr404(projectId);
    this.ctx.requireProjectRead(actor, projectId);
    this.ctx.requireProjectCapability(actor, 'project:link:manage', projectId);
    this.ctx.requireNotArchived(project);

    const existing = await queries.findLink(this.ctx.db, projectId, linkId);
    if (!existing) throw apiError('NOT_FOUND', 404);

    const now = this.ctx.now();
    await this.ctx.db.transaction(async (tx) => {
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

    const link = await queries.findLink(this.ctx.db, projectId, linkId);
    if (!link) throw apiError('NOT_FOUND', 404);
    return this.toLinkDto(link);
  }

  async deleteLink(
    user: AuthUser,
    projectId: string,
    linkId: string,
    requestId: string,
  ): Promise<void> {
    const actor = await this.ctx.buildActor(user);
    const project = await this.ctx.loadProjectOr404(projectId);
    this.ctx.requireProjectRead(actor, projectId);
    this.ctx.requireProjectCapability(actor, 'project:link:manage', projectId);
    this.ctx.requireNotArchived(project);

    const existing = await queries.findLink(this.ctx.db, projectId, linkId);
    if (!existing) throw apiError('NOT_FOUND', 404);

    const now = this.ctx.now();
    await this.ctx.db.transaction(async (tx) => {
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
}
