import type {
  AddProjectMemberRequest,
  CreateProjectLinkRequest,
  CreateProjectRequest,
  PaginationQuery,
  ProjectDto,
  ProjectLinkDto,
  ProjectMemberDto,
  ProjectSummary,
  SetProjectGrantRequest,
  SetProjectPicRequest,
  SetProjectQaPositionsRequest,
  UpdateProjectLinkRequest,
  UpdateProjectMemberRequest,
  UpdateProjectRequest,
} from '@aether/contracts';
import type { Database } from '@aether/db';
import type { AuthUser } from '../identity/index.js';
import { ProjectAssignmentService } from './assignment-service.js';
import { ProjectLinkService } from './link-service.js';
import { ProjectMemberService } from './member-service.js';
import { ProjectService } from './project-service.js';
import { ProjectServiceContext } from './service-context.js';

import type { ListProjectsQuery } from './project-service.js';

export type { ListProjectsQuery };

/**
 * Façade của module projects: routes và composition root chỉ làm việc với
 * lớp này; nghiệp vụ thật nằm ở các service con theo subdomain.
 */
export class ProjectsService {
  private readonly projects: ProjectService;
  private readonly links: ProjectLinkService;
  private readonly members: ProjectMemberService;
  private readonly assignments: ProjectAssignmentService;

  constructor(db: Database, now: () => Date = () => new Date()) {
    const ctx = new ProjectServiceContext(db, now);
    this.projects = new ProjectService(ctx);
    this.links = new ProjectLinkService(ctx);
    this.members = new ProjectMemberService(ctx);
    this.assignments = new ProjectAssignmentService(ctx);
  }

  listProjects(
    user: AuthUser,
    query: ListProjectsQuery,
  ): Promise<{ items: ProjectSummary[]; total: number; page: number; pageSize: number }> {
    return this.projects.listProjects(user, query);
  }

  createProject(
    user: AuthUser,
    input: CreateProjectRequest,
    requestId: string,
  ): Promise<ProjectDto> {
    return this.projects.createProject(user, input, requestId);
  }

  getProject(user: AuthUser, projectId: string): Promise<ProjectDto> {
    return this.projects.getProject(user, projectId);
  }

  updateProject(
    user: AuthUser,
    projectId: string,
    input: UpdateProjectRequest,
    requestId: string,
  ): Promise<ProjectDto> {
    return this.projects.updateProject(user, projectId, input, requestId);
  }

  archiveProject(user: AuthUser, projectId: string, requestId: string): Promise<ProjectDto> {
    return this.projects.archiveProject(user, projectId, requestId);
  }

  restoreProject(user: AuthUser, projectId: string, requestId: string): Promise<ProjectDto> {
    return this.projects.restoreProject(user, projectId, requestId);
  }

  listLinks(
    user: AuthUser,
    projectId: string,
    query: PaginationQuery,
  ): Promise<{ items: ProjectLinkDto[]; total: number; page: number; pageSize: number }> {
    return this.links.listLinks(user, projectId, query);
  }

  createLink(
    user: AuthUser,
    projectId: string,
    input: CreateProjectLinkRequest,
    requestId: string,
  ): Promise<ProjectLinkDto> {
    return this.links.createLink(user, projectId, input, requestId);
  }

  updateLink(
    user: AuthUser,
    projectId: string,
    linkId: string,
    input: UpdateProjectLinkRequest,
    requestId: string,
  ): Promise<ProjectLinkDto> {
    return this.links.updateLink(user, projectId, linkId, input, requestId);
  }

  deleteLink(user: AuthUser, projectId: string, linkId: string, requestId: string): Promise<void> {
    return this.links.deleteLink(user, projectId, linkId, requestId);
  }

  listMembers(
    user: AuthUser,
    projectId: string,
    query: PaginationQuery,
  ): Promise<{ items: ProjectMemberDto[]; total: number; page: number; pageSize: number }> {
    return this.members.listMembers(user, projectId, query);
  }

  addMember(
    user: AuthUser,
    projectId: string,
    input: AddProjectMemberRequest,
    requestId: string,
  ): Promise<ProjectMemberDto> {
    return this.members.addMember(user, projectId, input, requestId);
  }

  updateMemberRole(
    user: AuthUser,
    projectId: string,
    targetUserId: string,
    input: UpdateProjectMemberRequest,
    requestId: string,
  ): Promise<ProjectMemberDto> {
    return this.members.updateMemberRole(user, projectId, targetUserId, input, requestId);
  }

  removeMember(
    user: AuthUser,
    projectId: string,
    targetUserId: string,
    requestId: string,
  ): Promise<void> {
    return this.members.removeMember(user, projectId, targetUserId, requestId);
  }

  setMemberGrant(
    user: AuthUser,
    projectId: string,
    targetUserId: string,
    input: SetProjectGrantRequest,
    requestId: string,
  ): Promise<ProjectMemberDto> {
    return this.members.setMemberGrant(user, projectId, targetUserId, input, requestId);
  }

  setPic(
    user: AuthUser,
    projectId: string,
    input: SetProjectPicRequest,
    requestId: string,
  ): Promise<ProjectDto> {
    return this.assignments.setPic(user, projectId, input, requestId);
  }

  setQaPositions(
    user: AuthUser,
    projectId: string,
    input: SetProjectQaPositionsRequest,
    requestId: string,
  ): Promise<ProjectDto> {
    return this.assignments.setQaPositions(user, projectId, input, requestId);
  }
}
