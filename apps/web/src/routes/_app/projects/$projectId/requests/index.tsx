import { createFileRoute, useNavigate } from '@tanstack/react-router';
import {
  RequestList,
  requestListParamsFromSearch,
  requestListSearchFromParams,
  requestListSearchSchema,
} from '@/features/requests';

function ProjectRequestsRoute() {
  const { projectId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const params = requestListParamsFromSearch(search);
  return (
    <RequestList
      scope={{ type: 'project', projectId }}
      params={params}
      onParamsChange={(next) =>
        void navigate({
          search: requestListSearchFromParams(next, { includeProjectSearch: false }),
          replace: true,
        })
      }
    />
  );
}

export const Route = createFileRoute('/_app/projects/$projectId/requests/')({
  staticData: {
    title: 'Yêu cầu của dự án',
    capability: { anyOf: ['project:read'], projectParam: 'projectId' },
  },
  validateSearch: (search: Record<string, unknown>) => requestListSearchSchema.parse(search),
  component: ProjectRequestsRoute,
});
