import { describe, expect, it } from 'vitest';
import {
  buildGoogleStartUrl,
  hasPermission,
  hasProjectPermission,
  safeRedirect,
} from './permissions.js';

describe('auth permission helpers', () => {
  it('derives UI permissions from the /me payload, not role names', () => {
    const me = {
      user: {
        id: 'u1',
        email: 'qa@garena.vn',
        displayName: 'QA',
        systemRole: 'qa' as const,
        status: 'active' as const,
      },
      permissions: ['request:read' as const, 'request:accept' as const],
      projects: [],
    };

    expect(hasPermission(me, 'request:read')).toBe(true);
    expect(hasPermission(me, 'request:accept')).toBe(true);
    expect(hasPermission(me, 'user:manage')).toBe(false);
    expect(hasPermission(null, 'member:read')).toBe(false);
  });

  it('scopes project permissions to membership, with global fallback only for admin/qa', () => {
    const managerElsewhere = {
      user: {
        id: 'u2',
        email: 'dev@garena.vn',
        displayName: 'Dev',
        systemRole: 'member' as const,
        status: 'active' as const,
      },
      permissions: ['member:read' as const, 'project:member:manage' as const],
      projects: [
        {
          id: 'project-a',
          code: 'PA',
          name: 'Dự án A',
          status: 'active' as const,
          title: null,
          role: 'manager' as const,
          grants: [] as never[],
          isPic: false,
          qaPosition: null,
          permissions: ['project:member:manage' as const],
        },
      ],
    };

    // Đúng dự án mình quản lý: có quyền. Dự án khác: quyền hợp nhất không được tính.
    expect(hasProjectPermission(managerElsewhere, 'project-a', 'project:member:manage')).toBe(true);
    expect(hasProjectPermission(managerElsewhere, 'project-b', 'project:member:manage')).toBe(
      false,
    );

    const qaGlobal = {
      ...managerElsewhere,
      user: { ...managerElsewhere.user, systemRole: 'qa' as const },
    };
    expect(hasProjectPermission(qaGlobal, 'project-b', 'project:member:manage')).toBe(true);
  });

  it('only keeps safe relative redirect targets', () => {
    expect(safeRedirect('/requests?status=open')).toBe('/requests?status=open');
    expect(safeRedirect('https://evil.example')).toBe('/');
    expect(safeRedirect('//evil.example')).toBe('/');
    expect(safeRedirect('/\\evil.example')).toBe('/');
    expect(safeRedirect(undefined)).toBe('/');
  });

  it('builds the Google start URL with an optional returnTo', () => {
    expect(buildGoogleStartUrl(undefined)).toBe('/api/v1/auth/google/start');
    expect(buildGoogleStartUrl('/forbidden')).toBe(
      '/api/v1/auth/google/start?returnTo=%2Fforbidden',
    );
    expect(buildGoogleStartUrl('//evil.example')).toBe('/api/v1/auth/google/start');
  });
});
