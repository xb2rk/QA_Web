import type {
  EvidenceFile,
  EvidenceListResponse,
  QueueReorderResult,
  ReorderConfirm,
  ServerQueueResponse,
  ServerRunActionResponse,
  ServerRunDetail,
  ServerRunHistoryResponse,
} from '@aether/contracts';
import { queryOptions } from '@tanstack/react-query';
import {
  ApiRequestError,
  apiBaseUrl,
  apiClient,
  getApiErrorCode,
  getApiErrorDetails,
  getApiErrorMessage,
  throwOnApiError,
  withoutUndefined,
} from '@/lib/api/client';

export const serverQueueQueryKey = ['server-queue'] as const;
export const serverRunByRequestQueryKey = (requestId: string) =>
  ['server-run-by-request', requestId] as const;
export const serverRunHistoryQueryKey = (runId: string, page: number) =>
  ['server-run-history', runId, page] as const;

export interface QueueFetchParams {
  from: string;
  to: string;
}

export async function fetchServerQueue(params: QueueFetchParams): Promise<ServerQueueResponse> {
  const result = await apiClient.GET('/server-queue', {
    params: { query: params },
  });
  throwOnApiError(result.response, result.error, 'Không thể tải hàng đợi Server.');
  return result.data as ServerQueueResponse;
}

export function serverQueueQueryOptions(params: QueueFetchParams) {
  return queryOptions({
    queryKey: [...serverQueueQueryKey, params],
    queryFn: () => fetchServerQueue(params),
  });
}

export async function fetchRunByRequest(requestId: string): Promise<ServerRunDetail> {
  const result = await apiClient.GET('/requests/{id}/server-run', {
    params: { path: { id: requestId } },
  });
  throwOnApiError(result.response, result.error, 'Không thể tải lượt Server của yêu cầu.');
  return result.data as ServerRunDetail;
}

export function serverRunByRequestQueryOptions(requestId: string) {
  return queryOptions({
    queryKey: serverRunByRequestQueryKey(requestId),
    queryFn: () => fetchRunByRequest(requestId),
  });
}

export async function fetchRunHistory(
  runId: string,
  page: number,
): Promise<ServerRunHistoryResponse> {
  const result = await apiClient.GET('/server-runs/{id}/history', {
    params: { path: { id: runId }, query: { page, pageSize: 20 } },
  });
  throwOnApiError(result.response, result.error, 'Không thể tải lịch sử lượt Server.');
  return result.data as ServerRunHistoryResponse;
}

export function serverRunHistoryQueryOptions(runId: string, page: number) {
  return queryOptions({
    queryKey: serverRunHistoryQueryKey(runId, page),
    queryFn: () => fetchRunHistory(runId, page),
  });
}

export async function startRun(
  runId: string,
  expectedRevision: number,
): Promise<ServerRunActionResponse> {
  const result = await apiClient.POST('/server-runs/{id}/start', {
    params: { path: { id: runId } },
    body: { expectedRevision },
  });
  throwOnApiError(result.response, result.error, 'Không thể bắt đầu lượt Server.');
  return result.data as ServerRunActionResponse;
}

export async function blockRun(
  runId: string,
  expectedRevision: number,
  reason: string,
): Promise<ServerRunActionResponse> {
  const result = await apiClient.POST('/server-runs/{id}/block', {
    params: { path: { id: runId } },
    body: { expectedRevision, reason },
  });
  throwOnApiError(result.response, result.error, 'Không thể tạm dừng lượt Server.');
  return result.data as ServerRunActionResponse;
}

export async function requeueRun(
  runId: string,
  expectedRevision: number,
): Promise<ServerRunActionResponse> {
  const result = await apiClient.POST('/server-runs/{id}/requeue', {
    params: { path: { id: runId } },
    body: { expectedRevision },
  });
  throwOnApiError(result.response, result.error, 'Không thể đưa lượt lại hàng đợi.');
  return result.data as ServerRunActionResponse;
}

export async function completeRun(
  runId: string,
  expectedRevision: number,
): Promise<ServerRunActionResponse> {
  const result = await apiClient.POST('/server-runs/{id}/complete', {
    params: { path: { id: runId } },
    body: { expectedRevision },
  });
  throwOnApiError(result.response, result.error, 'Không thể hoàn tất lượt Server.');
  return result.data as ServerRunActionResponse;
}

export async function cancelRun(
  runId: string,
  expectedRevision: number,
  reason: string,
): Promise<ServerRunActionResponse> {
  const result = await apiClient.POST('/server-runs/{id}/cancel', {
    params: { path: { id: runId } },
    body: { expectedRevision, reason },
  });
  throwOnApiError(result.response, result.error, 'Không thể hủy lượt Server.');
  return result.data as ServerRunActionResponse;
}

export async function previewReorder(orderedRunIds: string[]): Promise<QueueReorderResult> {
  const result = await apiClient.POST('/server-queue/reorder/preview', {
    body: { orderedRunIds },
  });
  throwOnApiError(result.response, result.error, 'Không thể xem trước thứ tự hàng đợi.');
  return result.data as QueueReorderResult;
}

export const evidenceQueryKey = (runId: string) => ['evidence', runId] as const;

export async function fetchEvidence(runId: string): Promise<EvidenceListResponse> {
  const result = await apiClient.GET('/server-runs/{id}/evidence', {
    params: { path: { id: runId } },
  });
  throwOnApiError(result.response, result.error, 'Không thể tải danh sách bằng chứng.');
  return result.data as EvidenceListResponse;
}

export function evidenceQueryOptions(runId: string) {
  return queryOptions({
    queryKey: evidenceQueryKey(runId),
    queryFn: () => fetchEvidence(runId),
  });
}

async function throwRawFetchError(response: Response, fallback: string): Promise<never> {
  const body: unknown = await response.json().catch(() => null);
  throw new ApiRequestError(
    getApiErrorMessage(body, fallback),
    response.status,
    getApiErrorCode(body),
    getApiErrorDetails(body),
  );
}

/**
 * Upload bằng chứng qua multipart thật. Route không khai báo body schema JSON
 * (Fastify multipart nằm ngoài lớp Zod của route) nên dùng fetch trực tiếp thay vì
 * generated client; lỗi vẫn được chuẩn hoá về ApiRequestError như các đường còn lại.
 */
export async function uploadEvidence(runId: string, file: File): Promise<EvidenceFile> {
  const form = new FormData();
  form.append('file', file);
  const response = await fetch(`${apiBaseUrl}/server-runs/${runId}/evidence`, {
    method: 'POST',
    body: form,
  });
  if (!response.ok) {
    await throwRawFetchError(response, 'Không thể tải bằng chứng lên.');
  }
  return (await response.json()) as EvidenceFile;
}

/** Tải bằng chứng về máy qua blob có xác thực; không bao giờ dùng URL công khai. */
export async function downloadEvidence(evidenceId: string, filename: string): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/evidence/${evidenceId}/download`);
  if (!response.ok) {
    await throwRawFetchError(response, 'Không thể tải bằng chứng xuống.');
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function confirmReorder(body: ReorderConfirm): Promise<QueueReorderResult> {
  const result = await apiClient.POST('/server-queue/reorder', {
    body: withoutUndefined(body),
  });
  throwOnApiError(result.response, result.error, 'Không thể áp dụng thứ tự hàng đợi mới.');
  return result.data as QueueReorderResult;
}
