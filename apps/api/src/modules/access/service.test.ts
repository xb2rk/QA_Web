import { describe, expect, it } from 'vitest';
import { AccessService } from './service.js';

const memberUser = {
  id: 'user-1',
  email: 'member@garena.vn',
  displayName: 'Thành viên Aether',
  systemRole: 'member' as const,
  status: 'active' as const,
};

describe('AccessService.getMe', () => {
  it('merges workspace capabilities with project roles and grants', async () => {
    const service = new AccessService(async () => [
      {
        id: 'p1',
        code: 'DA',
        name: 'Dự án A',
        status: 'active',
        title: 'GD',
        role: 'viewer',
        grants: ['schedule:read'],
        isPic: true,
        qaPosition: 'primary',
      },
      {
        id: 'p2',
        code: 'DB',
        name: 'Dự án B',
        status: 'archived',
        title: null,
        role: 'manager',
        grants: [],
        isPic: false,
        qaPosition: null,
      },
    ]);

    const me = await service.getMe(memberUser);

    expect(me.user).toEqual(memberUser);
    expect(me.permissions).toEqual(
      expect.arrayContaining([
        'member:read',
        'project:read',
        'project:update',
        'request:read',
        'request:create',
        'request:update',
        'request:cancel',
        'schedule:read',
      ]),
    );
    expect(me.permissions).not.toContain('request:accept');
    expect(me.permissions).not.toContain('schedule:manage');

    const projectA = me.projects.find((project) => project.id === 'p1');
    expect(projectA).toEqual({
      id: 'p1',
      code: 'DA',
      name: 'Dự án A',
      status: 'active',
      title: 'GD',
      role: 'viewer',
      grants: ['schedule:read'],
      isPic: true,
      qaPosition: 'primary',
      permissions: expect.arrayContaining([
        'member:read',
        'project:read',
        'request:read',
        'schedule:read',
      ]),
    });
    expect(projectA?.permissions).not.toContain('request:create');

    const projectB = me.projects.find((project) => project.id === 'p2');
    expect(projectB?.permissions).toEqual(
      expect.arrayContaining([
        'member:read',
        'project:read',
        'project:update',
        'project:link:manage',
        'project:member:manage',
        'request:read',
        'request:create',
        'request:update',
        'request:cancel',
      ]),
    );
    expect(projectB?.permissions).not.toContain('schedule:read');
  });

  it('returns only the directory capability for a user without project membership', async () => {
    const service = new AccessService(async () => []);
    const me = await service.getMe(memberUser);

    expect(me.permissions).toEqual(['member:read']);
    expect(me.projects).toEqual([]);
  });
});
