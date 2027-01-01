import { createFileRoute } from '@tanstack/react-router';
import { ProjectRequestsTab } from '@/features/projects';

export const Route = createFileRoute('/_app/projects/$projectId/requests')({
  staticData: {
    title: 'Yêu cầu của dự án',
    capability: { anyOf: ['project:read'], projectParam: 'projectId' },
  },
  component: ProjectRequestsTab,
});
