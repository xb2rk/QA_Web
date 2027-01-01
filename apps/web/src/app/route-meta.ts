import type { Capability, MeResponse } from '@aether/contracts';
import type { LucideIcon } from 'lucide-react';

export type NavGroup = 'Công việc' | 'Tổ chức' | 'Quản trị' | 'Phát triển';

export interface RouteStaticData {
  title?: string;
  icon?: LucideIcon;
  navGroup?: NavGroup;
  showInNav?: boolean;
  debugOnly?: boolean;
  headerHidden?: boolean;
  capability?: { anyOf: Capability[]; projectParam?: string };
}

declare module '@tanstack/react-router' {
  // Declaration merging để route staticData có kiểu dùng chung toàn app.
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface StaticDataRouteOption extends RouteStaticData {}
}

export function canAccessRoute(
  staticData: RouteStaticData | undefined,
  permissions: readonly Capability[],
): boolean {
  const capability = staticData?.capability;
  if (!capability) return true;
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
  if (capability.anyOf.some((required) => me.permissions.includes(required))) {
    return true;
  }
  if (!capability.projectParam) return false;
  const projectId = params?.[capability.projectParam];
  if (!projectId) return false;
  const project = me.projects.find((item) => item.id === projectId);
  if (!project) return false;
  return capability.anyOf.some((required) => project.permissions.includes(required));
}
