import type { MeResponse, RequestDetail } from '@aether/contracts';
import { canTransitionRequest } from '@aether/domain';
import { hasPermission, hasProjectPermission, projectAccess } from '@/lib/auth/permissions';
import type { RequestListScope } from './api';

export type RequestActionKey = 'edit' | 'accept' | 'complete' | 'cancel';

export interface RequestActionState {
  key: RequestActionKey;
  label: string;
  enabled: boolean;
  /** Lý do luôn hiện khi hành động tắt; null khi bấm được. */
  reason: string | null;
}

const ACTION_LABELS: Record<RequestActionKey, string> = {
  edit: 'Sửa yêu cầu',
  accept: 'Tiếp nhận',
  complete: 'Hoàn tất',
  cancel: 'Hủy yêu cầu',
};

const TERMINAL_STATUSES = new Set(['completed', 'cancelled']);
const ARCHIVED_REASON = 'Dự án đã lưu trữ nên không thể thay đổi yêu cầu này.';
const NO_PERMISSION_REASON = 'Bạn không có quyền thực hiện thao tác này.';

function isGlobalRole(me: MeResponse): boolean {
  return me.user.systemRole === 'admin' || me.user.systemRole === 'qa';
}

function enabled(key: RequestActionKey): RequestActionState {
  return { key, label: ACTION_LABELS[key], enabled: true, reason: null };
}

function disabled(key: RequestActionKey, reason: string): RequestActionState {
  return { key, label: ACTION_LABELS[key], enabled: false, reason };
}

/**
 * Suy ra nút hành động trên chi tiết từ quyền hiệu lực (`/me`), máy trạng thái
 * thuần và ràng buộc chủ sở hữu. API vẫn kiểm tra lại từng thao tác; danh sách
 * này chỉ điều khiển hiển thị và luôn kèm lý do khi bị khóa.
 */
export function getRequestActions(
  request: RequestDetail,
  me: MeResponse | null,
): RequestActionState[] {
  if (!me) {
    return (Object.keys(ACTION_LABELS) as RequestActionKey[]).map((key) =>
      disabled(key, 'Bạn cần đăng nhập để thực hiện thao tác này.'),
    );
  }

  if (request.project.status === 'archived') {
    return (Object.keys(ACTION_LABELS) as RequestActionKey[]).map((key) =>
      disabled(key, ARCHIVED_REASON),
    );
  }

  const globalRole = isGlobalRole(me);
  const canAcceptGlobally = globalRole && hasPermission(me, 'request:accept');
  const access = projectAccess(me, request.project.id);
  // Thành viên thường (không phải quản lý, không phải QA/Admin toàn cục) chỉ
  // sửa/hủy yêu cầu của chính mình khi còn `submitted`.
  const ownerRestricted = !globalRole && access?.role === 'member';
  const isOwn = request.requester.id === me.user.id;

  const editAction = (): RequestActionState => {
    if (TERMINAL_STATUSES.has(request.status)) {
      return disabled('edit', 'Yêu cầu đã kết thúc nên không sửa được nữa.');
    }
    if (!hasProjectPermission(me, request.project.id, 'request:update')) {
      return disabled('edit', NO_PERMISSION_REASON);
    }
    if (ownerRestricted && !isOwn) {
      return disabled('edit', 'Thành viên thường chỉ sửa được yêu cầu do mình tạo.');
    }
    if (ownerRestricted && request.status !== 'submitted') {
      return disabled('edit', 'Thành viên thường chỉ sửa được khi yêu cầu đang chờ tiếp nhận.');
    }
    return enabled('edit');
  };

  const cancelAction = (): RequestActionState => {
    if (!canTransitionRequest(request.kind, request.status, 'cancel')) {
      return disabled('cancel', 'Yêu cầu đã kết thúc nên không hủy được nữa.');
    }
    if (!hasProjectPermission(me, request.project.id, 'request:cancel')) {
      return disabled('cancel', NO_PERMISSION_REASON);
    }
    if (ownerRestricted && !isOwn) {
      return disabled('cancel', 'Thành viên thường chỉ hủy được yêu cầu do mình tạo.');
    }
    if (ownerRestricted && request.status !== 'submitted') {
      return disabled('cancel', 'Thành viên thường chỉ hủy được khi yêu cầu đang chờ tiếp nhận.');
    }
    return enabled('cancel');
  };

  const acceptAction = (): RequestActionState => {
    if (request.kind === 'server') {
      return disabled(
        'accept',
        'Tiếp nhận yêu cầu Server và xếp hàng đợi thuộc giai đoạn hàng đợi Server (Phase 5).',
      );
    }
    if (!canTransitionRequest(request.kind, request.status, 'accept')) {
      return disabled('accept', 'Chỉ tiếp nhận được yêu cầu đang chờ tiếp nhận.');
    }
    if (!canAcceptGlobally) {
      return disabled('accept', 'Chỉ QA hoặc Quản trị viên mới tiếp nhận được yêu cầu.');
    }
    return enabled('accept');
  };

  const completeAction = (): RequestActionState => {
    if (request.kind === 'server') {
      return disabled(
        'complete',
        'Yêu cầu Server hoàn tất khi lượt chạy kết thúc ở giai đoạn hàng đợi (Phase 5).',
      );
    }
    if (!canTransitionRequest(request.kind, request.status, 'complete')) {
      return disabled('complete', 'Chỉ hoàn tất được yêu cầu đang xử lý.');
    }
    if (!canAcceptGlobally) {
      return disabled('complete', 'Chỉ QA hoặc Quản trị viên mới hoàn tất được yêu cầu.');
    }
    return enabled('complete');
  };

  return [editAction(), acceptAction(), completeAction(), cancelAction()];
}

/** Nút “Tạo yêu cầu” chỉ hiện khi người dùng tạo được trong đúng phạm vi đang xem. */
export function canCreateRequest(me: MeResponse | null, scope: RequestListScope): boolean {
  if (!me) return false;
  if (scope.type === 'global') {
    return isGlobalRole(me) && hasPermission(me, 'request:create');
  }
  const access = projectAccess(me, scope.projectId);
  if (access?.status === 'archived') return false;
  return hasProjectPermission(me, scope.projectId, 'request:create');
}
