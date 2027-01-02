import type { Capability, SystemRole } from '@aether/contracts';
import type { AnyRouter } from '@tanstack/react-router';
import type { LucideIcon } from 'lucide-react';
import type { FileRoutesByTo } from '@/routeTree.gen';

export type RoutePath = keyof FileRoutesByTo;
import { canAccessRoute, type NavGroup, type RouteStaticData } from './route-meta';

export interface NavItem {
  id: string;
  to: RoutePath;
  title: string;
  icon: LucideIcon;
  /** Số đếm nổi bật hiển thị trên menu (chỉ khi > 0). */
  badge?: number;
}

export interface MenuSection {
  label: NavGroup;
  items: NavItem[];
}

const NAV_GROUP_ORDER: readonly NavGroup[] = ['Công việc', 'Tổ chức', 'Quản trị', 'Phát triển'];

type RouterWithRoutes = Pick<AnyRouter, 'routesById'>;

/**
 * Menu chính sinh từ route tree/staticData và quyền hiệu lực; không khai báo mảng menu tay.
 */
export function buildMenuSections(
  router: RouterWithRoutes,
  permissions: readonly Capability[],
  debugEnabled: boolean,
  systemRole?: SystemRole | null,
  badges?: Readonly<Record<string, number>>,
): MenuSection[] {
  const items: Array<NavItem & { group: NavGroup }> = [];

  for (const route of Object.values(router.routesById)) {
    const data = route.options.staticData as RouteStaticData | undefined;
    if (!data?.title || !data.navGroup || !data.icon || data.showInNav === false) continue;
    if (data.debugOnly && !debugEnabled) continue;
    if (!canAccessRoute(data, permissions, systemRole)) continue;
    const to = route.fullPath;
    if (!to || !to.startsWith('/') || to.includes('$')) continue;
    // Route index có fullPath dạng `/requests/` trong khi badge được gắn theo `/requests`.
    const badge = badges?.[to] ?? badges?.[to.endsWith('/') ? to.slice(0, -1) : `${to}/`];
    items.push({
      id: route.id,
      to: to as RoutePath,
      title: data.title,
      icon: data.icon,
      group: data.navGroup,
      ...(badge && badge > 0 ? { badge } : {}),
    });
  }

  return NAV_GROUP_ORDER.map((label) => ({
    label,
    items: items
      .filter((item) => item.group === label)
      .map((item) => ({
        id: item.id,
        to: item.to,
        title: item.title,
        icon: item.icon,
        ...(item.badge ? { badge: item.badge } : {}),
      })),
  })).filter((section) => section.items.length > 0);
}

interface HeaderLocationMatch {
  staticData?: RouteStaticData;
}

/**
 * Nhãn vị trí gọn trên topbar: chỉ lấy tiêu đề tổ tiên khác tiêu đề trang hiện tại,
 * không bao giờ lặp `<h1>` và không bịa fallback khi không có ngữ cảnh cấp trên.
 */
export function getHeaderLocation(matches: readonly HeaderLocationMatch[]): string | null {
  if (matches.some((match) => match.staticData?.headerHidden)) return null;

  const titles = matches
    .map((match) => match.staticData?.title)
    .filter((title): title is string => Boolean(title));
  const leafTitle = titles.at(-1);

  for (let index = titles.length - 2; index >= 0; index -= 1) {
    const title = titles[index];
    if (title && title !== leafTitle) return title;
  }

  return null;
}
