// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import type { MeResponse } from '@aether/contracts';
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from '@tanstack/react-router';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ProfilePageContent } from './profile-page';

const me: MeResponse = {
  user: {
    id: 'user-1',
    email: 'member@garena.vn',
    displayName: 'Thành viên Aether',
    systemRole: 'member',
    status: 'active',
  },
  permissions: ['member:read', 'project:read'],
  projects: [
    {
      id: 'project-1',
      code: 'DEMO',
      name: 'Dự án mẫu Aether',
      status: 'active',
      title: null,
      role: 'manager',
      grants: ['schedule:read'],
      isPic: true,
      qaPosition: 'secondary',
      permissions: ['project:read', 'project:update'],
    },
  ],
};

afterEach(() => cleanup());

describe('ProfilePageContent', () => {
  it('shows account, permissions, and project assignments', async () => {
    const rootRoute = createRootRoute({
      component: () => <ProfilePageContent me={me} />,
    });
    const router = createRouter({
      routeTree: rootRoute,
      history: createMemoryHistory({ initialEntries: ['/'] }),
    });

    render(<RouterProvider router={router} />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Hồ sơ của bạn' }),
    ).toBeInTheDocument();
    expect(screen.getByText('member@garena.vn')).toBeInTheDocument();
    expect(screen.getByText('Dự án mẫu Aether')).toBeInTheDocument();
    expect(screen.getByText('PIC')).toBeInTheDocument();
    expect(screen.getByText('QA phụ')).toBeInTheDocument();
    expect(screen.getByText('Xem lịch')).toBeInTheDocument();
  });
});
