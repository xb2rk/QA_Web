import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import type { RequestDetail, RequestListResponse } from '@aether/contracts';
import { apiClient, throwOnApiError, withoutUndefined } from '@/lib/api/client';
import { toRequestApiQuery, type RequestListParams } from './request-list-model';

export type RequestListScope = { type: 'global' } | { type: 'project'; projectId: string };

export async function fetchRequests(
  scope: RequestListScope,
  params: RequestListParams,
): Promise<RequestListResponse> {
  const query = toRequestApiQuery(params, {
    scopedProjectId: scope.type === 'project' ? scope.projectId : undefined,
  });
  const result =
    scope.type === 'project'
      ? await apiClient.GET('/projects/{projectId}/requests', {
          params: { path: { projectId: scope.projectId }, query: withoutUndefined(query) },
        })
      : await apiClient.GET('/requests', { params: { query: withoutUndefined(query) } });
  throwOnApiError(result.response, result.error, 'Không thể tải danh sách yêu cầu.');
  return result.data as RequestListResponse;
}

export const requestsQueryKey = ['requests'] as const;

export function requestsQueryOptions(scope: RequestListScope, params: RequestListParams) {
  return queryOptions({
    queryKey: [...requestsQueryKey, scope, params],
    queryFn: () => fetchRequests(scope, params),
    placeholderData: keepPreviousData,
  });
}

export async function fetchRequest(requestId: string): Promise<RequestDetail> {
  const result = await apiClient.GET('/requests/{requestId}', {
    params: { path: { requestId } },
  });
  throwOnApiError(result.response, result.error, 'Không thể tải chi tiết yêu cầu.');
  return result.data as RequestDetail;
}

export function requestQueryOptions(requestId: string) {
  return queryOptions({
    queryKey: ['request', requestId],
    queryFn: () => fetchRequest(requestId),
  });
}
