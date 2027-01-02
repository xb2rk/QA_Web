import { createFileRoute } from '@tanstack/react-router';
import { RequestFormPage } from '@/features/requests';

export const Route = createFileRoute('/_app/requests/new')({
  staticData: {
    title: 'Tạo yêu cầu',
    showInNav: false,
    capability: { anyOf: ['request:create'], systemRoles: ['admin', 'qa'] },
  },
  component: () => <RequestFormPage from="global" />,
});
