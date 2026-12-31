import { createFileRoute, lazyRouteComponent } from '@tanstack/react-router';

export type DebugTab = 'system' | 'dev';

export const Route = createFileRoute('/_app/debug/')({
  validateSearch: (search: Record<string, unknown>): { tab?: DebugTab } => {
    if (search.tab === 'system' || search.tab === 'dev') {
      return { tab: search.tab };
    }
    return {};
  },
  staticData: {
    title: 'Debug',
  },
  component: lazyRouteComponent(
    () => import('@/features/debug/debug-overview-page'),
    'DebugOverviewPage',
  ),
});
