import type { MeResponse } from '@aether/contracts';
import { describe, expect, it } from 'vitest';
import { canAccessProjectRoute, canAccessRoute } from './route-meta';

function makeMe(role: 'admin' | 'qa' | 'member'): MeResponse {
  return {
    user: {
      id: 'u1',
      email: `${role}@garena.vn`,
      displayName: role,
      systemRole: role,
      status: 'active',
    },
    permissions: ['request:read'],
    projects: [],
  };
}

describe('global-only route capability', () => {
  const data = {
    capability: {
      anyOf: ['request:read' as const],
      systemRoles: ['admin' as const, 'qa' as const],
    },
  };

  it('menu access requires the system role, not just the union permission', () => {
    expect(canAccessRoute(data, ['request:read'], 'qa')).toBe(true);
    expect(canAccessRoute(data, ['request:read'], 'member')).toBe(false);
    expect(canAccessRoute(data, ['request:read'])).toBe(false);
  });

  it('route guard rejects a project manager for the global requests route', () => {
    expect(canAccessProjectRoute(makeMe('qa'), data, {})).toBe(true);
    expect(canAccessProjectRoute(makeMe('member'), data, {})).toBe(false);
  });

  it('keeps legacy behavior when systemRoles is absent', () => {
    expect(canAccessRoute({ capability: { anyOf: ['project:read'] } }, ['project:read'])).toBe(
      true,
    );
  });
});
