import { createFileRoute } from '@tanstack/react-router';
import { LayoutDashboard } from 'lucide-react';
import { HomePage } from '@/features/home';

export const Route = createFileRoute('/_app/')({
  staticData: {
    title: 'Tổng quan',
    icon: LayoutDashboard,
    navGroup: 'Công việc',
    showInNav: true,
  },
  component: HomePage,
});
