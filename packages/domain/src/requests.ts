export { normalizeSearchText } from './text.js';

export const requestKinds = ['qa', 'server'] as const;
export type RequestKind = (typeof requestKinds)[number];

export const requestStatuses = ['submitted', 'accepted', 'completed', 'cancelled'] as const;
export type RequestStatus = (typeof requestStatuses)[number];

export type RequestTransitionAction = 'accept' | 'complete' | 'cancel';

export const serverModes = ['test', 'draft'] as const;
export type ServerMode = (typeof serverModes)[number];

/** Máy trạng thái yêu cầu thuần (đặc tả §3.2 của kế hoạch Phase 3). */
export function canTransitionRequest(
  kind: RequestKind,
  status: RequestStatus,
  action: RequestTransitionAction,
): boolean {
  switch (action) {
    case 'accept':
      // Cả hai loại đều tiếp nhận từ `submitted`; loại `server` tạo lượt trong cùng transaction (Phase 5).
      void kind;
      return status === 'submitted';
    case 'complete':
      // Hoàn tất Server do lượt chạy hoàn tất ở Phase 5, không qua nút này.
      return kind === 'qa' && status === 'accepted';
    case 'cancel':
      return status === 'submitted' || status === 'accepted';
  }
}

export const SERVER_DURATION_ERROR = 'SERVER_DURATION_INVALID';

/** Thời lượng Server hợp lệ: test đúng 360; draft 30–360 chia hết 30. */
export function getServerDurationError(mode: ServerMode, durationMinutes: number): string | null {
  if (!Number.isInteger(durationMinutes)) return SERVER_DURATION_ERROR;
  if (mode === 'test') return durationMinutes === 360 ? null : SERVER_DURATION_ERROR;
  const valid = durationMinutes >= 30 && durationMinutes <= 360 && durationMinutes % 30 === 0;
  return valid ? null : SERVER_DURATION_ERROR;
}

/** Yêu cầu có sửa được không; lượt Server đang chạy (Phase 5) chặn mọi sửa. */
export function isRequestEditable(
  kind: RequestKind,
  status: RequestStatus,
  hasInProgressServerRun: boolean,
): boolean {
  void kind;
  if (hasInProgressServerRun) return false;
  return status === 'submitted' || status === 'accepted';
}

/** Field của loại server chỉ sửa khi còn `submitted`; field chung theo `isRequestEditable`. */
export function canEditServerFields(status: RequestStatus): boolean {
  return status === 'submitted';
}
