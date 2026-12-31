import { describe, expect, it } from 'vitest';
import { buildGoogleStartUrl, hasPermission, safeRedirect } from './permissions.js';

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
