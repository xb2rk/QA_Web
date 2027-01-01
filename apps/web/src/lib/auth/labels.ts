import type {
  Capability,
  ProjectQaPosition,
  ProjectRole,
  ProjectStatus,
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
