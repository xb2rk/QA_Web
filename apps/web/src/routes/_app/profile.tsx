import { createFileRoute } from '@tanstack/react-router';
import { ProfilePage } from '@/features/profile';

export const Route = createFileRoute('/_app/profile')({
  staticData: {
    title: 'Hồ sơ của bạn',
    showInNav: false,
    headerHidden: true,
  },
  component: ProfilePage,
});
