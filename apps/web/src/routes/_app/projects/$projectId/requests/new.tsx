import { createFileRoute } from '@tanstack/react-router';
import { RequestFormPage } from '@/features/requests';

function ProjectRequestNewRoute() {
  const { projectId } = Route.useParams();
  return <RequestFormPage presetProjectId={projectId} from="project" />;
}

export const Route = createFileRoute('/_app/projects/$projectId/requests/new')({
  staticData: {
    title: 'Tạo yêu cầu',
    capability: { anyOf: ['request:create'], projectParam: 'projectId' },
  },
  component: ProjectRequestNewRoute,
});
