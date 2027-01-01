import { accessRequestListQuerySchema } from '@aether/contracts';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { AccessRequestsPage } from '@/features/admin';

function AccessRequestsRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <AccessRequestsPage
      params={search}
      onParamsChange={(params) => void navigate({ search: params, replace: true })}
    />
  );
}

export const Route = createFileRoute('/_app/admin/access-requests')({
  staticData: {
    title: 'Yêu cầu truy cập',
    capability: { anyOf: ['user:manage'] },
  },
  validateSearch: (search: Record<string, unknown>) => accessRequestListQuerySchema.parse(search),
  component: AccessRequestsRoute,
});
