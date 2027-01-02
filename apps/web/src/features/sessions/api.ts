import { queryOptions } from '@tanstack/react-query';
import type {
  CancelQaSession,
  CompleteQaSession,
  CreateQaSession,
  QaAssigneeListResponse,
  QaSession,
  QaSessionListResponse,
  ScheduleResponse,
  UpdateQaSession,
} from '@aether/contracts';
import { apiClient, throwOnApiError, withoutUndefined } from '@/lib/api/client';

export const sessionsQueryKey = (requestId: string) => ['sessions', requestId] as const;
export const scheduleQueryKey = ['schedule'] as const;

export async function fetchSessions(requestId: string): Promise<QaSessionListResponse> {
  const result = await apiClient.GET('/requests/{requestId}/sessions', {
    params: { path: { requestId } },
  });
  throwOnApiError(result.response, result.error, 'Không thể tải danh sách phiên QA.');
  return result.data as QaSessionListResponse;
}

export function sessionsQueryOptions(requestId: string) {
  return queryOptions({
    queryKey: sessionsQueryKey(requestId),
    queryFn: () => fetchSessions(requestId),
  });
}

export async function fetchQaAssignees(): Promise<QaAssigneeListResponse> {
  const result = await apiClient.GET('/qa-assignees');
  throwOnApiError(result.response, result.error, 'Không thể tải danh sách người phụ trách.');
  return result.data as QaAssigneeListResponse;
}

export function qaAssigneesQueryOptions() {
  return queryOptions({
    queryKey: ['qa-assignees'] as const,
    queryFn: fetchQaAssignees,
    staleTime: 60_000,
  });
}

export async function createSession(
  requestId: string,
  payload: CreateQaSession,
): Promise<QaSession> {
  const result = await apiClient.POST('/requests/{requestId}/sessions', {
    params: { path: { requestId } },
    body: withoutUndefined(payload),
  });
  throwOnApiError(result.response, result.error, 'Không thể tạo phiên QA.');
  return result.data as QaSession;
}

export async function updateSession(
  sessionId: string,
  payload: UpdateQaSession,
): Promise<QaSession> {
  const result = await apiClient.PATCH('/qa-sessions/{sessionId}', {
    params: { path: { sessionId } },
    body: withoutUndefined(payload),
  });
  throwOnApiError(result.response, result.error, 'Không thể lưu thay đổi phiên QA.');
  return result.data as QaSession;
}

export async function completeSession(
  sessionId: string,
  payload: CompleteQaSession,
): Promise<QaSession> {
  const result = await apiClient.POST('/qa-sessions/{sessionId}/complete', {
    params: { path: { sessionId } },
    body: payload,
  });
  throwOnApiError(result.response, result.error, 'Không thể hoàn tất phiên QA.');
  return result.data as QaSession;
}

export async function cancelSession(
  sessionId: string,
  payload: CancelQaSession,
): Promise<QaSession> {
  const result = await apiClient.POST('/qa-sessions/{sessionId}/cancel', {
    params: { path: { sessionId } },
    body: payload,
  });
  throwOnApiError(result.response, result.error, 'Không thể hủy phiên QA.');
  return result.data as QaSession;
}

export interface ScheduleFetchParams {
  from: string;
  to: string;
  projectId?: string;
  assigneeId?: string;
}

export async function fetchSchedule(params: ScheduleFetchParams): Promise<ScheduleResponse> {
  const result = await apiClient.GET('/schedule', {
    params: { query: params },
  });
  throwOnApiError(result.response, result.error, 'Không thể tải lịch QA.');
  return result.data as ScheduleResponse;
}

export function scheduleQueryOptions(params: ScheduleFetchParams) {
  return queryOptions({
    queryKey: [...scheduleQueryKey, params],
    queryFn: () => fetchSchedule(params),
  });
}
