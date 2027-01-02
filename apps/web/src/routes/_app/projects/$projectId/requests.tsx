import { createFileRoute, Outlet } from '@tanstack/react-router';

export const Route = createFileRoute('/_app/projects/$projectId/requests')({
  staticData: {
    title: 'Yêu cầu của dự án',
    capability: { anyOf: ['project:read'], projectParam: 'projectId' },
  },
  component: () => <Outlet />,
});
