import { createFileRoute } from '@tanstack/react-router';
import { ShieldCheck } from 'lucide-react';
import { AdminLayout } from '@/features/admin';

export const Route = createFileRoute('/_app/admin')({
  staticData: {
    title: 'Quản trị',
    icon: ShieldCheck,
    navGroup: 'Quản trị',
    capability: { anyOf: ['user:manage'] },
  },
  component: AdminLayout,
});
