import { paginationQuerySchema, systemRoleSchema, userStatusSchema } from '@aether/contracts';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { AdminUsersPage } from '@/features/admin';

const searchSchema = paginationQuerySchema.extend({
  status: userStatusSchema.optional(),
  systemRole: systemRoleSchema.optional(),
});

function AdminUsersRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <AdminUsersPage
      params={search}
      onParamsChange={(params) => void navigate({ search: params, replace: true })}
    />
  );
}

export const Route = createFileRoute('/_app/admin/users')({
  staticData: {
    title: 'Người dùng',
    capability: { anyOf: ['user:manage'] },
  },
  validateSearch: (search: Record<string, unknown>) => searchSchema.parse(search),
  component: AdminUsersRoute,
});
