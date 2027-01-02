import type {
  Capability,
  ProjectLinkKind,
  ProjectQaPosition,
  ProjectRole,
  ProjectStatus,
  QaSessionStatus,
  RequestKind,
  RequestPriority,
  RequestStatus,
  ServerMode,
  ServerRunStatus,
  SystemRole,
  UserStatus,
} from '@aether/contracts';

export const SYSTEM_ROLE_LABELS: Record<SystemRole, string> = {
  admin: 'Quản trị',
  qa: 'QA',
  member: 'Thành viên',
};

export const PROJECT_ROLE_LABELS: Record<ProjectRole, string> = {
  manager: 'Quản lý dự án',
  member: 'Thành viên',
  viewer: 'Chỉ xem',
};

export const PROJECT_LINK_KIND_LABELS: Record<ProjectLinkKind, string> = {
  repo: 'Repo',
  spreadsheet: 'Bảng tính',
  wiki: 'Wiki / Tài liệu',
  other: 'Liên kết khác',
};

export const REQUEST_KIND_LABELS: Record<RequestKind, string> = {
  qa: 'QA',
  server: 'Server',
};

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  submitted: 'Chờ tiếp nhận',
  accepted: 'Đang xử lý',
  completed: 'Đã hoàn tất',
  cancelled: 'Đã hủy',
};

export const REQUEST_PRIORITY_LABELS: Record<RequestPriority, string> = {
  low: 'Thấp',
  normal: 'Bình thường',
  high: 'Cao',
  urgent: 'Khẩn cấp',
};

export const SERVER_MODE_LABELS: Record<ServerMode, string> = {
  test: 'Test (360 phút)',
  draft: 'Draft',
};

export const QA_SESSION_STATUS_LABELS: Record<QaSessionStatus, string> = {
  scheduled: 'Đã xếp lịch',
  completed: 'Đã hoàn tất',
  cancelled: 'Đã hủy',
};

export const SERVER_RUN_STATUS_LABELS: Record<ServerRunStatus, string> = {
  queued: 'Chờ xếp chỗ',
  scheduled: 'Đã xếp lịch',
  in_progress: 'Đang chạy',
  blocked: 'Tạm dừng',
  completed: 'Đã hoàn tất',
  cancelled: 'Đã hủy',
};

export const USER_STATUS_LABELS: Record<UserStatus, string> = {
  active: 'Đang hoạt động',
  locked: 'Đã khóa',
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: 'Đang hoạt động',
  archived: 'Đã lưu trữ',
};

export const PROJECT_QA_POSITION_LABELS: Record<ProjectQaPosition, string> = {
  primary: 'QA chính',
  secondary: 'QA phụ',
};

export const CAPABILITY_LABELS: Record<Capability, string> = {
  'project:read': 'Xem dự án',
  'project:create': 'Tạo dự án',
  'project:update': 'Sửa thông tin dự án',
  'project:link:manage': 'Quản lý liên kết dự án',
  'project:member:manage': 'Quản lý thành viên dự án',
  'project:archive': 'Lưu trữ và khôi phục dự án',
  'request:read': 'Xem yêu cầu QA',
  'request:create': 'Tạo yêu cầu',
  'request:update': 'Sửa yêu cầu',
  'request:cancel': 'Hủy yêu cầu',
  'request:accept': 'Tiếp nhận yêu cầu',
  'schedule:read': 'Xem lịch QA',
  'schedule:manage': 'Quản lý lịch QA',
  'server_queue:read': 'Xem hàng đợi Server',
  'server_queue:manage': 'Quản lý hàng đợi Server',
  'member:read': 'Xem danh bạ thành viên',
  'user:manage': 'Quản lý tài khoản hệ thống',
  'audit:read': 'Xem nhật ký kiểm toán',
  'settings:manage': 'Quản lý cấu hình hệ thống',
};

export interface CapabilityGroup {
  label: string;
  prefix: string;
}

export const CAPABILITY_GROUPS: readonly CapabilityGroup[] = [
  { label: 'Dự án', prefix: 'project:' },
  { label: 'Yêu cầu QA', prefix: 'request:' },
  { label: 'Lịch QA', prefix: 'schedule:' },
  { label: 'Hàng đợi Server', prefix: 'server_queue:' },
  { label: 'Thành viên', prefix: 'member:' },
  { label: 'Người dùng', prefix: 'user:' },
  { label: 'Kiểm toán', prefix: 'audit:' },
  { label: 'Cấu hình', prefix: 'settings:' },
];

export function groupCapabilities(
  permissions: readonly Capability[],
): Array<{ label: string; items: Capability[] }> {
  return CAPABILITY_GROUPS.map((group) => ({
    label: group.label,
    items: permissions.filter((permission) => permission.startsWith(group.prefix)),
  })).filter((group) => group.items.length > 0);
}
