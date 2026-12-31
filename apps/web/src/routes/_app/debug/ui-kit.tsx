import { createFileRoute, lazyRouteComponent } from '@tanstack/react-router';

export const Route = createFileRoute('/_app/debug/ui-kit')({
  staticData: {
    title: 'UI Kit',
  },
  component: lazyRouteComponent(() => import('@/features/debug/ui-kit-page'), 'DebugUiKitPage'),
});
