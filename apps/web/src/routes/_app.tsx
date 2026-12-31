import type { MeResponse } from '@aether/contracts';
import { createFileRoute } from '@tanstack/react-router';
import type { JSX } from 'react';
import { guardProtectedRoute } from '@/app/route-guards';
import { AppShell } from '@/components/layout/app-shell';

function AppLayout(): JSX.Element {
  const { me } = Route.useRouteContext();
  return <AppShell me={me} />;
}

export const Route = createFileRoute('/_app')({
  beforeLoad: ({ context, location, matches }): Promise<{ me: MeResponse }> =>
    guardProtectedRoute({
      queryClient: context.queryClient,
      location,
      matches,
    }),
  component: AppLayout,
});
