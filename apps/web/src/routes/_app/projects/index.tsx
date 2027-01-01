import { paginationQuerySchema } from '@aether/contracts';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { FolderKanban } from 'lucide-react';
import { z } from 'zod';
import { ProjectListPage } from '@/features/projects';

const searchSchema = paginationQuerySchema.extend({
  includeArchived: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  create: z.enum(['1']).optional(),
});

function ProjectListRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <ProjectListPage
      autoOpenCreate={search.create === '1'}
      params={{
        page: search.page,
        pageSize: search.pageSize,
        search: search.search,
        includeArchived: search.includeArchived ?? false,
      }}
      onParamsChange={(params) =>
        void navigate({
          search: {
            page: params.page,
            pageSize: params.pageSize,
            search: params.search,
            includeArchived: params.includeArchived || undefined,
          },
          replace: true,
        })
      }
    />
  );
}

export const Route = createFileRoute('/_app/projects/')({
  staticData: {
    title: 'Dự án',
    icon: FolderKanban,
    navGroup: 'Tổ chức',
  },
  validateSearch: (search: Record<string, unknown>) => searchSchema.parse(search),
  component: ProjectListRoute,
});
