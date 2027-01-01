// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import type { MeResponse } from '@aether/contracts';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ProfileDialog } from './profile-dialog';

const adminMe: MeResponse = {
  user: {
    id: 'user-admin',
    email: 'admin@garena.vn',
    displayName: 'Quản trị viên',
    systemRole: 'admin',
    status: 'active',
  },
  permissions: ['project:read', 'request:create', 'user:manage'],
  projects: [
    {
      id: 'project-1',
      code: 'AE',
      name: 'Aether',
      status: 'active',
      role: 'manager',
      grants: [],
      permissions: ['project:read'],
    },
  ],
};

afterEach(() => {
  cleanup();
});

describe('ProfileDialog', () => {
  it('shows account, grouped permissions and projects from the session', () => {
    render(<ProfileDialog me={adminMe} open onOpenChange={() => undefined} />);

    expect(screen.getByRole('heading', { name: 'Hồ sơ của bạn' })).toBeInTheDocument();
    expect(screen.getByText('admin@garena.vn')).toBeInTheDocument();
    expect(screen.getAllByText('Quản trị').length).toBeGreaterThan(0);
    expect(screen.getByText('Đang hoạt động')).toBeInTheDocument();
    expect(screen.getByText('project:read')).toBeInTheDocument();
    expect(screen.getByText('request:create')).toBeInTheDocument();
    expect(screen.getByText('user:manage')).toBeInTheDocument();
    expect(screen.getByText('Aether')).toBeInTheDocument();
    expect(screen.getByText('Quản lý dự án')).toBeInTheDocument();
  });
});
