import { createFileRoute } from '@tanstack/react-router';
import { ForbiddenPage } from '@/features/forbidden/forbidden-page';

export const Route = createFileRoute('/_app/forbidden')({
  staticData: {
    title: 'Không có quyền',
    showInNav: false,
  },
  component: ForbiddenPage,
});
