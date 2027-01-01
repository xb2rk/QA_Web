import { auditListQuerySchema } from '@aether/contracts';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { AuditPage } from '@/features/admin';

function AuditRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <AuditPage
      params={search}
      onParamsChange={(params) => void navigate({ search: params, replace: true })}
    />
  );
}

export const Route = createFileRoute('/_app/admin/audit')({
  staticData: {
    title: 'Nhật ký kiểm toán',
    capability: { anyOf: ['audit:read'] },
  },
  validateSearch: (search: Record<string, unknown>) => auditListQuerySchema.parse(search),
  component: AuditRoute,
});
