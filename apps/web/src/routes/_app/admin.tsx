import { createFileRoute } from '@tanstack/react-router';
import { ShieldCheck } from 'lucide-react';
import { AdminLayout } from '@/features/admin';

export const Route = createFileRoute('/_app/admin')({
  staticData: {
    title: 'Quản trị',
    icon: ShieldCheck,
    navGroup: 'Tổ chức',
    capability: { anyOf: ['user:manage'] },
  },
  component: AdminLayout,
});
