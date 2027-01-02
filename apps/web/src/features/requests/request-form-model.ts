import type {
  CreateRequest,
  RequestKind,
  RequestPriority,
  ServerMode,
  UpdateRequest,
} from '@aether/contracts';
import { ApiRequestError } from '@/lib/api/client';

/** Giá trị thô của form: mọi trường theo loại đều có thể tồn tại, payload builder sẽ cắt đúng loại. */
export interface RequestFormValues {
  kind: RequestKind;
  projectId: string;
  title: string;
  description: string;
  priority: RequestPriority;
  estimatedMinutes?: number | null | undefined;
  mode?: ServerMode | undefined;
  durationMinutes?: number | undefined;
}

export interface UpdateFormValues {
  title?: string | undefined;
  description?: string | undefined;
  priority?: RequestPriority | undefined;
  estimatedMinutes?: number | null | undefined;
  mode?: ServerMode | undefined;
  durationMinutes?: number | undefined;
}

/** Dựng payload tạo yêu cầu đúng discriminated union: tuyệt đối không kèm trường của loại kia. */
export function buildCreatePayload(values: RequestFormValues): CreateRequest {
  const common = {
    projectId: values.projectId,
    title: values.title.trim(),
    description: values.description.trim(),
    priority: values.priority,
  };
  if (values.kind === 'qa') {
    const estimated = values.estimatedMinutes;
    return estimated == null || Number.isNaN(estimated)
      ? { kind: 'qa', ...common }
      : { kind: 'qa', ...common, estimatedMinutes: estimated };
  }
  const mode = values.mode ?? 'draft';
  const duration = values.durationMinutes;
  return {
    kind: 'server',
    ...common,
    mode,
    durationMinutes: mode === 'test' || duration == null || Number.isNaN(duration) ? 360 : duration,
  };
}

/** Dựng payload sửa: chỉ kèm trường form thật sự có giá trị (undefined = không đổi). */
export function buildUpdatePayload(
  values: UpdateFormValues,
  expectedRevision: number,
): UpdateRequest {
  const payload: UpdateRequest = { expectedRevision };
  if (values.title !== undefined) payload.title = values.title.trim();
  if (values.description !== undefined) payload.description = values.description.trim();
  if (values.priority !== undefined) payload.priority = values.priority;
  if (values.estimatedMinutes !== undefined) payload.estimatedMinutes = values.estimatedMinutes;
  if (values.mode !== undefined) payload.mode = values.mode;
  if (values.durationMinutes !== undefined) payload.durationMinutes = values.durationMinutes;
  return payload;
}

function errorDetails(error: unknown): Record<string, unknown> | undefined {
  return error instanceof ApiRequestError ? error.details : undefined;
}

/** Lỗi theo trường từ `details.fieldErrors` (service trả khi chặn ở tầng nghiệp vụ). */
export function getFieldErrors(error: unknown): Record<string, string> {
  const fieldErrors = errorDetails(error)?.fieldErrors;
  if (!fieldErrors || typeof fieldErrors !== 'object' || Array.isArray(fieldErrors)) return {};
  const result: Record<string, string> = {};
  for (const [field, messages] of Object.entries(fieldErrors)) {
    if (Array.isArray(messages) && typeof messages[0] === 'string' && messages[0].length > 0) {
      result[field] = messages[0];
    }
  }
  return result;
}

export interface RevisionConflictInfo {
  currentRevision: number;
  currentStatus: string;
}

/** Xung đột revision: UI giữ nguyên dữ liệu đang nhập, chỉ tải lại khi người dùng xác nhận. */
export function getRevisionConflict(error: unknown): RevisionConflictInfo | undefined {
  if (!(error instanceof ApiRequestError)) return undefined;
  if (error.code !== 'REQUEST_REVISION_CONFLICT') return undefined;
  const details = error.details;
  if (!details || typeof details.currentRevision !== 'number') return undefined;
  return {
    currentRevision: details.currentRevision,
    currentStatus: typeof details.currentStatus === 'string' ? details.currentStatus : '',
  };
}

export interface CompletionCounts {
  completedSessionCount: number;
  scheduledSessionCount: number;
}

/** Số đếm phiên kèm theo lỗi chặn hoàn tất để hiện lý do bằng con số cụ thể. */
export function getCompletionCounts(error: unknown): CompletionCounts | undefined {
  const details = errorDetails(error);
  if (!details) return undefined;
  if (
    typeof details.completedSessionCount !== 'number' ||
    typeof details.scheduledSessionCount !== 'number'
  ) {
    return undefined;
  }
  return {
    completedSessionCount: details.completedSessionCount,
    scheduledSessionCount: details.scheduledSessionCount,
  };
}
