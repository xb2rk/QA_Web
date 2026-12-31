import type { MeResponse } from '@aether/contracts';
import type { QueryClient } from '@tanstack/react-query';
import { redirect } from '@tanstack/react-router';
import { sessionQueryOptions } from '@/lib/auth/session';
import { canAccessRoute, type RouteStaticData } from './route-meta';

export interface GuardLocation {
  href: string;
  pathname: string;
}

export interface GuardMatch {
  staticData?: RouteStaticData;
}

export interface ProtectedRouteArgs {
  queryClient: QueryClient;
  location: GuardLocation;
  matches: readonly GuardMatch[];
}

/**
 * Guard đăng nhập + quyền chạy ở `beforeLoad`, không dùng component/useEffect để điều hướng.
 * Trả về `{ me }` để layout và route con dùng chung phiên đã kiểm tra.
 */
export async function guardProtectedRoute({
  queryClient,
  location,
  matches,
}: ProtectedRouteArgs): Promise<{ me: MeResponse }> {
  const me = await queryClient.ensureQueryData(sessionQueryOptions);

  if (!me) {
    throw redirect({
      to: '/login',
      search: { redirect: location.href },
      replace: true,
    });
  }

  for (const match of matches) {
    if (!canAccessRoute(match.staticData, me.permissions)) {
      if (location.pathname === '/forbidden') continue;
      throw redirect({ to: '/forbidden', replace: true });
    }
  }

  return { me };
}
