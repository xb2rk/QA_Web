import { createFileRoute } from '@tanstack/react-router';
import { SystemPage } from '@/features/admin';

export const Route = createFileRoute('/_app/admin/system')({
  staticData: {
    title: 'Hệ thống',
    capability: { anyOf: ['user:manage'] },
  },
  component: SystemPage,
});
