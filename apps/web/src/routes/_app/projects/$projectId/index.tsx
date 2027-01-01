import { createFileRoute } from '@tanstack/react-router';
import { ProjectOverviewTab } from '@/features/projects';

function ProjectOverviewRoute() {
  const { projectId } = Route.useParams();
  return <ProjectOverviewTab projectId={projectId} />;
}

export const Route = createFileRoute('/_app/projects/$projectId/')({
  staticData: {
    title: 'Tổng quan dự án',
    capability: { anyOf: ['project:read'], projectParam: 'projectId' },
  },
  component: ProjectOverviewRoute,
});
