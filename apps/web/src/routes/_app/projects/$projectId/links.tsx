import { createFileRoute } from '@tanstack/react-router';
import { ProjectLinksTab } from '@/features/projects';

function ProjectLinksRoute() {
  const { projectId } = Route.useParams();
  return <ProjectLinksTab projectId={projectId} />;
}

export const Route = createFileRoute('/_app/projects/$projectId/links')({
  staticData: {
    title: 'Liên kết dự án',
    capability: { anyOf: ['project:read'], projectParam: 'projectId' },
  },
  component: ProjectLinksRoute,
});
