import type { Capability } from '@aether/contracts';
import type { LucideIcon } from 'lucide-react';

export type NavGroup = 'Công việc' | 'Tổ chức' | 'Phát triển';

export interface RouteStaticData {
  title?: string;
  icon?: LucideIcon;
  navGroup?: NavGroup;
  showInNav?: boolean;
  debugOnly?: boolean;
  headerHidden?: boolean;
  capability?: { anyOf: Capability[] };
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
