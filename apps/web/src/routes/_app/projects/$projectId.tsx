import { createFileRoute, useLocation } from '@tanstack/react-router';
import { ProjectDetailLayout } from '@/features/projects';
import type { ProjectTab } from '@/components/patterns/project-header';

function resolveTab(pathname: string): ProjectTab {
  if (pathname.includes('/requests')) return 'requests';
  if (pathname.endsWith('/links')) return 'links';
  if (pathname.endsWith('/team')) return 'team';
  return 'overview';
}

function ProjectDetailRoute() {
  const { projectId } = Route.useParams();
  const pathname = useLocation({ select: (location) => location.pathname });
  return <ProjectDetailLayout projectId={projectId} activeTab={resolveTab(pathname)} />;
}

export const Route = createFileRoute('/_app/projects/$projectId')({
  staticData: {
    title: 'Dự án',
    showInNav: false,
    headerHidden: true,
    capability: { anyOf: ['project:read'], projectParam: 'projectId' },
  },
  component: ProjectDetailRoute,
});
