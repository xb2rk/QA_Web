import { createFileRoute, lazyRouteComponent, notFound } from '@tanstack/react-router';
import { FlaskConical } from 'lucide-react';
import { webEnv } from '@/lib/env';

export const Route = createFileRoute('/_app/debug')({
  staticData: {
    title: 'Debug',
    icon: FlaskConical,
    navGroup: 'Phát triển',
    showInNav: true,
    debugOnly: true,
    headerHidden: true,
  },
  beforeLoad: () => {
    if (!webEnv.VITE_ENABLE_DEBUG) {
      throw notFound();
    }
  },
  component: lazyRouteComponent(() => import('@/features/debug/debug-layout'), 'DebugLayout'),
});
