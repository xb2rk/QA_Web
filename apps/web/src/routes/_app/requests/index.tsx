import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { ClipboardList } from 'lucide-react';
import {
  RequestList,
  requestListParamsFromSearch,
  requestListSearchFromParams,
  requestListSearchSchema,
} from '@/features/requests';

function RequestsRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const params = requestListParamsFromSearch(search);
  return (
    <RequestList
      scope={{ type: 'global' }}
      params={params}
      onParamsChange={(next) =>
        void navigate({
          search: requestListSearchFromParams(next, { includeProjectSearch: true }),
          replace: true,
        })
      }
    />
  );
}

export const Route = createFileRoute('/_app/requests/')({
  staticData: {
    title: 'Yêu cầu QA',
    icon: ClipboardList,
    navGroup: 'Công việc',
    capability: { anyOf: ['request:read'], systemRoles: ['admin', 'qa'] },
  },
  validateSearch: (search: Record<string, unknown>) => requestListSearchSchema.parse(search),
  component: RequestsRoute,
});
