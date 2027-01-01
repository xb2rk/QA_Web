import { memberDirectoryListQuerySchema } from '@aether/contracts';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Users } from 'lucide-react';
import { MembersPage } from '@/features/members';

function MembersRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <MembersPage
      params={search}
      onParamsChange={(params) => void navigate({ search: params, replace: true })}
    />
  );
}

export const Route = createFileRoute('/_app/members')({
  staticData: {
    title: 'Thành viên',
    icon: Users,
    navGroup: 'Tổ chức',
  },
  validateSearch: (search: Record<string, unknown>) => memberDirectoryListQuerySchema.parse(search),
  component: MembersRoute,
});
