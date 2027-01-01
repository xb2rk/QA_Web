import { queryOptions } from '@tanstack/react-query';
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
import { apiClient, withoutUndefined, type ListResult } from '@/lib/api/client';
import { ApiRequestError, getApiErrorCode, getApiErrorMessage } from '@/lib/auth/session';

function throwOnError(response: Response, error: unknown, fallback: string): void {
  if (response.ok) return;
  throw new ApiRequestError(
    getApiErrorMessage(error, fallback),
    response.status,
    getApiErrorCode(error),
  );
}

export interface ListProjectsParams extends PaginationQuery {
  includeArchived?: boolean | undefined;
}

export async function fetchProjects(
  params: ListProjectsParams,
): Promise<ListResult<ProjectSummary>> {
  const result = await apiClient.GET('/projects', {
    params: {
      query: withoutUndefined({
        page: params.page,
        pageSize: params.pageSize,
        search: params.search,
        includeArchived: params.includeArchived ? ('true' as const) : undefined,
      }),
    },
  });
  throwOnError(result.response, result.error, 'Không thể tải danh sách dự án.');
  return result.data as ListResult<ProjectSummary>;
}

export const projectsQueryKey = ['projects'] as const;

export function projectsQueryOptions(params: ListProjectsParams) {
  return queryOptions({
    queryKey: [...projectsQueryKey, params],
    queryFn: () => fetchProjects(params),
  });
}

export async function fetchProject(projectId: string): Promise<ProjectDto> {
  const result = await apiClient.GET('/projects/{projectId}', {
    params: { path: { projectId } },
  });
  throwOnError(result.response, result.error, 'Không thể tải thông tin dự án.');
  return result.data as ProjectDto;
}

export function projectQueryOptions(projectId: string) {
  return queryOptions({
    queryKey: ['project', projectId],
    queryFn: () => fetchProject(projectId),
  });
}

export async function createProject(input: CreateProjectRequest): Promise<ProjectDto> {
  const result = await apiClient.POST('/projects', { body: withoutUndefined(input) });
  throwOnError(result.response, result.error, 'Không thể tạo dự án.');
  return result.data as ProjectDto;
}

export async function updateProject(
  projectId: string,
  input: UpdateProjectRequest,
): Promise<ProjectDto> {
  const result = await apiClient.PATCH('/projects/{projectId}', {
    params: { path: { projectId } },
    body: withoutUndefined(input),
  });
  throwOnError(result.response, result.error, 'Không thể cập nhật dự án.');
  return result.data as ProjectDto;
}

export async function archiveProject(projectId: string): Promise<ProjectDto> {
  const result = await apiClient.POST('/projects/{projectId}/archive', {
    params: { path: { projectId } },
  });
  throwOnError(result.response, result.error, 'Không thể lưu trữ dự án.');
  return result.data as ProjectDto;
}

export async function restoreProject(projectId: string): Promise<ProjectDto> {
  const result = await apiClient.POST('/projects/{projectId}/restore', {
    params: { path: { projectId } },
  });
  throwOnError(result.response, result.error, 'Không thể khôi phục dự án.');
  return result.data as ProjectDto;
}

export async function fetchLinks(
  projectId: string,
  params: PaginationQuery,
): Promise<ListResult<ProjectLinkDto>> {
  const result = await apiClient.GET('/projects/{projectId}/links', {
    params: { path: { projectId }, query: withoutUndefined(params) },
  });
  throwOnError(result.response, result.error, 'Không thể tải danh sách liên kết.');
  return result.data as ListResult<ProjectLinkDto>;
}

export function linksQueryOptions(projectId: string, params: PaginationQuery) {
  return queryOptions({
    queryKey: ['project', projectId, 'links', params],
    queryFn: () => fetchLinks(projectId, params),
  });
}

export async function createLink(
  projectId: string,
  input: CreateProjectLinkRequest,
): Promise<ProjectLinkDto> {
  const result = await apiClient.POST('/projects/{projectId}/links', {
    params: { path: { projectId } },
    body: withoutUndefined(input),
  });
  throwOnError(result.response, result.error, 'Không thể thêm liên kết.');
  return result.data as ProjectLinkDto;
}

export async function updateLink(
  projectId: string,
  linkId: string,
  input: UpdateProjectLinkRequest,
): Promise<ProjectLinkDto> {
  const result = await apiClient.PATCH('/projects/{projectId}/links/{linkId}', {
    params: { path: { projectId, linkId } },
    body: withoutUndefined(input),
  });
  throwOnError(result.response, result.error, 'Không thể cập nhật liên kết.');
  return result.data as ProjectLinkDto;
}

export async function deleteLink(projectId: string, linkId: string): Promise<void> {
  const result = await apiClient.DELETE('/projects/{projectId}/links/{linkId}', {
    params: { path: { projectId, linkId } },
  });
  throwOnError(result.response, result.error, 'Không thể xóa liên kết.');
}

export async function fetchMembers(
  projectId: string,
  params: PaginationQuery,
): Promise<ListResult<ProjectMemberDto>> {
  const result = await apiClient.GET('/projects/{projectId}/members', {
    params: { path: { projectId }, query: withoutUndefined(params) },
  });
  throwOnError(result.response, result.error, 'Không thể tải danh sách thành viên.');
  return result.data as ListResult<ProjectMemberDto>;
}

export function membersQueryOptions(projectId: string, params: PaginationQuery) {
  return queryOptions({
    queryKey: ['project', projectId, 'members', params],
    queryFn: () => fetchMembers(projectId, params),
  });
}

export async function addMember(
  projectId: string,
  input: AddProjectMemberRequest,
): Promise<ProjectMemberDto> {
  const result = await apiClient.POST('/projects/{projectId}/members', {
    params: { path: { projectId } },
    body: withoutUndefined(input),
  });
  throwOnError(result.response, result.error, 'Không thể thêm thành viên.');
  return result.data as ProjectMemberDto;
}

export async function updateMemberRole(
  projectId: string,
  userId: string,
  input: UpdateProjectMemberRequest,
): Promise<ProjectMemberDto> {
  const result = await apiClient.PATCH('/projects/{projectId}/members/{userId}', {
    params: { path: { projectId, userId } },
    body: withoutUndefined(input),
  });
  throwOnError(result.response, result.error, 'Không thể đổi vai trò thành viên.');
  return result.data as ProjectMemberDto;
}

export async function removeMember(projectId: string, userId: string): Promise<void> {
  const result = await apiClient.DELETE('/projects/{projectId}/members/{userId}', {
    params: { path: { projectId, userId } },
  });
  throwOnError(result.response, result.error, 'Không thể gỡ thành viên.');
}

export async function setMemberGrant(
  projectId: string,
  userId: string,
  input: SetProjectGrantRequest,
): Promise<ProjectMemberDto> {
  const result = await apiClient.PUT('/projects/{projectId}/members/{userId}/grants', {
    params: { path: { projectId, userId } },
    body: input,
  });
  throwOnError(result.response, result.error, 'Không thể cập nhật quyền thành viên.');
  return result.data as ProjectMemberDto;
}

export async function setProjectPic(
  projectId: string,
  input: SetProjectPicRequest,
): Promise<ProjectDto> {
  const result = await apiClient.PUT('/projects/{projectId}/pic', {
    params: { path: { projectId } },
    body: input,
  });
  throwOnError(result.response, result.error, 'Không thể cập nhật PIC dự án.');
  return result.data as ProjectDto;
}

export async function setProjectQaPositions(
  projectId: string,
  input: SetProjectQaPositionsRequest,
): Promise<ProjectDto> {
  const result = await apiClient.PUT('/projects/{projectId}/qa-positions', {
    params: { path: { projectId } },
    body: input,
  });
  throwOnError(result.response, result.error, 'Không thể cập nhật QA phụ trách dự án.');
  return result.data as ProjectDto;
}
