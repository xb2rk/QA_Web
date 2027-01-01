import { paginationQuerySchema } from '@aether/contracts';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { ProjectTeamTab } from '@/features/projects';

function ProjectTeamRoute() {
  const { projectId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <ProjectTeamTab
      projectId={projectId}
      params={search}
      onParamsChange={(params) => void navigate({ search: params, replace: true })}
    />
  );
}

export const Route = createFileRoute('/_app/projects/$projectId/team')({
  staticData: {
    title: 'Thành viên dự án',
    capability: { anyOf: ['project:read'], projectParam: 'projectId' },
  },
  validateSearch: (search: Record<string, unknown>) => paginationQuerySchema.parse(search),
  component: ProjectTeamRoute,
});
