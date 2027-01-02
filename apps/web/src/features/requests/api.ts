import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query';
import type {
  CancelRequest,
  CreateRequest,
  RequestDetail,
  RequestHistoryResponse,
  RequestListResponse,
  UpdateRequest,
} from '@aether/contracts';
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

export const requestQueryKey = (requestId: string) => ['request', requestId] as const;
export const requestHistoryQueryKey = (requestId: string) =>
  ['request', requestId, 'history'] as const;

export async function fetchRequest(requestId: string): Promise<RequestDetail> {
  const result = await apiClient.GET('/requests/{requestId}', {
    params: { path: { requestId } },
  });
  throwOnApiError(result.response, result.error, 'Không thể tải chi tiết yêu cầu.');
  return result.data as RequestDetail;
}

export function requestQueryOptions(requestId: string) {
  return queryOptions({
    queryKey: requestQueryKey(requestId),
    queryFn: () => fetchRequest(requestId),
  });
}

export async function fetchRequestHistoryPage(
  requestId: string,
  page: number,
  pageSize = 20,
): Promise<RequestHistoryResponse> {
  const result = await apiClient.GET('/requests/{requestId}/history', {
    params: { path: { requestId }, query: { page, pageSize } },
  });
  throwOnApiError(result.response, result.error, 'Không thể tải lịch sử yêu cầu.');
  return result.data as RequestHistoryResponse;
}

export function requestHistoryInfiniteOptions(requestId: string) {
  return infiniteQueryOptions({
    queryKey: requestHistoryQueryKey(requestId),
    queryFn: ({ pageParam }) => fetchRequestHistoryPage(requestId, pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const loaded = lastPage.page * lastPage.pageSize;
      return loaded < lastPage.total ? lastPage.page + 1 : undefined;
    },
  });
}

export async function createRequest(payload: CreateRequest): Promise<RequestDetail> {
  const result = await apiClient.POST('/requests', { body: withoutUndefined(payload) });
  throwOnApiError(result.response, result.error, 'Không thể tạo yêu cầu.');
  return result.data as RequestDetail;
}

export async function updateRequest(
  requestId: string,
  payload: UpdateRequest,
): Promise<RequestDetail> {
  const result = await apiClient.PATCH('/requests/{requestId}', {
    params: { path: { requestId } },
    body: withoutUndefined(payload),
  });
  throwOnApiError(result.response, result.error, 'Không thể lưu thay đổi yêu cầu.');
  return result.data as RequestDetail;
}

export async function acceptRequest(
  requestId: string,
  expectedRevision: number,
): Promise<RequestDetail> {
  const result = await apiClient.POST('/requests/{requestId}/accept', {
    params: { path: { requestId } },
    body: { expectedRevision },
  });
  throwOnApiError(result.response, result.error, 'Không thể tiếp nhận yêu cầu.');
  return result.data as RequestDetail;
}

export async function completeRequest(
  requestId: string,
  expectedRevision: number,
): Promise<RequestDetail> {
  const result = await apiClient.POST('/requests/{requestId}/complete', {
    params: { path: { requestId } },
    body: { expectedRevision },
  });
  throwOnApiError(result.response, result.error, 'Không thể hoàn tất yêu cầu.');
  return result.data as RequestDetail;
}

export async function cancelRequest(
  requestId: string,
  payload: CancelRequest,
): Promise<RequestDetail> {
  const result = await apiClient.POST('/requests/{requestId}/cancel', {
    params: { path: { requestId } },
    body: payload,
  });
  throwOnApiError(result.response, result.error, 'Không thể hủy yêu cầu.');
  return result.data as RequestDetail;
}
