import type { Capability, MeResponse, SystemRole } from '@aether/contracts';
import type { LucideIcon } from 'lucide-react';
import { hasGlobalRole } from '@/lib/auth/permissions';

export type NavGroup = 'Công việc' | 'Tổ chức' | 'Quản trị' | 'Phát triển';

export interface RouteStaticData {
  title?: string;
  icon?: LucideIcon;
  navGroup?: NavGroup;
  showInNav?: boolean;
  debugOnly?: boolean;
  headerHidden?: boolean;
  capability?: { anyOf: Capability[]; projectParam?: string; systemRoles?: SystemRole[] };
}

declare module '@tanstack/react-router' {
  // Declaration merging để route staticData có kiểu dùng chung toàn app.
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface StaticDataRouteOption extends RouteStaticData {}
}

export function canAccessRoute(
  staticData: RouteStaticData | undefined,
  permissions: readonly Capability[],
  systemRole?: SystemRole | null,
): boolean {
  const capability = staticData?.capability;
  if (!capability) return true;
  // Route toàn cục (ví dụ danh sách yêu cầu): hợp nhất quyền theo dự án không đủ,
  // chỉ vai trò hệ thống được phép mới thấy.
  if (capability.systemRoles && (!systemRole || !capability.systemRoles.includes(systemRole))) {
    return false;
  }
  return capability.anyOf.some((required) => permissions.includes(required));
}

/**
 * Kiểm quyền theo dự án: quyền toàn cục của `/me` luôn qua (Admin/QA);
 * nếu không thì tra permissions trong đúng dự án theo param trên URL.
 */
export function canAccessProjectRoute(
  me: MeResponse,
  staticData: RouteStaticData | undefined,
  params: Record<string, string> | undefined,
): boolean {
  const capability = staticData?.capability;
  if (!capability) return true;
  if (capability.systemRoles && !capability.systemRoles.includes(me.user.systemRole)) {
    return false;
  }
  if (capability.projectParam) {
    const projectId = params?.[capability.projectParam];
    const project = projectId ? me.projects.find((item) => item.id === projectId) : undefined;
    // Thuộc dự án: chỉ tin quyền của chính dự án đó (quyền hợp nhất toàn cục
    // có thể chứa capability từ dự án khác mà người dùng làm quản lý ở đó).
    if (project) {
      return capability.anyOf.some((required) => project.permissions.includes(required));
    }
    // Không thuộc dự án: chỉ Admin/QA hệ thống được dùng quyền toàn cục.
    if (!hasGlobalRole(me)) return false;
  }
  return capability.anyOf.some((required) => me.permissions.includes(required));
}
