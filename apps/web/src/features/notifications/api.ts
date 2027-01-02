import type { NotificationListResponse, NotificationReadResponse } from '@aether/contracts';
import { queryOptions } from '@tanstack/react-query';
import { apiClient, throwOnApiError } from '@/lib/api/client';

export const notificationsQueryKey = ['notifications'] as const;

/** Polling 30s riêng cho thông báo; tab ẩn thì React Query tự dừng (mặc định nền). */
export function notificationsQueryOptions() {
  return queryOptions({
    queryKey: notificationsQueryKey,
    queryFn: fetchNotifications,
    refetchInterval: 30_000,
  });
}

export async function fetchNotifications(): Promise<NotificationListResponse> {
  const result = await apiClient.GET('/notifications');
  throwOnApiError(result.response, result.error, 'Không thể tải thông báo.');
  return result.data as NotificationListResponse;
}

export async function markNotificationRead(
  notificationId: string,
): Promise<NotificationReadResponse> {
  const result = await apiClient.POST('/notifications/{id}/read', {
    params: { path: { id: notificationId } },
    body: {},
  });
  throwOnApiError(result.response, result.error, 'Không thể đánh dấu thông báo đã đọc.');
  return result.data as NotificationReadResponse;
}

export async function markAllNotificationsRead(): Promise<NotificationReadResponse> {
  const result = await apiClient.POST('/notifications/read-all', {
    body: {},
  });
  throwOnApiError(result.response, result.error, 'Không thể đánh dấu thông báo đã đọc.');
  return result.data as NotificationReadResponse;
}

/** Tra yêu cầu chứa một lượt Server để điều hướng từ thông báo (target theo lượt). */
export async function fetchRunRequestId(runId: string): Promise<string> {
  const result = await apiClient.GET('/server-runs/{id}', {
    params: { path: { id: runId } },
  });
  throwOnApiError(result.response, result.error, 'Không thể mở lượt Server liên quan.');
  return (result.data as { requestId: string }).requestId;
}
