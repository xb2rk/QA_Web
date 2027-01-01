import { paginationQuerySchema, systemRoleSchema, userStatusSchema } from '@aether/contracts';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { z } from 'zod';
import { AdminUsersPage } from '@/features/admin';

const searchSchema = paginationQuerySchema.extend({
  status: userStatusSchema.optional(),
  systemRole: systemRoleSchema.optional(),
  create: z.enum(['1']).optional(),
});

function AdminUsersRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <AdminUsersPage
      params={search}
      autoOpenCreate={search.create === '1'}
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
