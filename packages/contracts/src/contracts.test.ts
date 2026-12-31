import { describe, expect, it } from 'vitest';
import {
  apiErrorSchema,
  devLoginRequestSchema,
  meResponseSchema,
  projectAccessSchema,
} from './index.js';

describe('contracts', () => {
  it('accepts a valid /me response with effective permissions', () => {
    const parsed = meResponseSchema.parse({
      user: {
        id: 'user-1',
        email: 'qa@garena.vn',
        displayName: 'QA Aether',
        systemRole: 'qa',
        status: 'active',
      },
      permissions: ['request:read', 'schedule:read'],
      projects: [
        {
          id: 'project-1',
          name: 'Dự án A',
          role: 'viewer',
          grants: ['schedule:read'],
          permissions: ['project:read', 'request:read', 'schedule:read'],
        },
      ],
    });

    expect(parsed.user.systemRole).toBe('qa');
    expect(parsed.projects[0]?.grants).toEqual(['schedule:read']);
  });

  it('rejects unknown capabilities and malformed projects', () => {
    expect(
      meResponseSchema.safeParse({
        user: {
          id: 'user-1',
          email: 'qa@garena.vn',
          displayName: 'QA Aether',
          systemRole: 'admin',
          status: 'active',
        },
        permissions: ['root:everything'],
        projects: [],
      }).success,
    ).toBe(false);

    expect(
      projectAccessSchema.safeParse({
        id: 'project-1',
        name: 'Dự án A',
        role: 'owner',
        grants: [],
        permissions: [],
      }).success,
    ).toBe(false);
  });

  it('parses the error envelope and rejects unknown error codes', () => {
    expect(
      apiErrorSchema.parse({
        error: {
          code: 'AUTH_REQUIRED',
          message: 'Bạn cần đăng nhập để tiếp tục.',
          requestId: 'req-1',
        },
      }).error.code,
    ).toBe('AUTH_REQUIRED');

    expect(
      apiErrorSchema.safeParse({
        error: { code: 'UNKNOWN_CODE', message: 'x', requestId: 'req-1' },
      }).success,
    ).toBe(false);
  });

  it('trims dev login email and rejects extra fields', () => {
    expect(devLoginRequestSchema.parse({ email: '  qa@garena.vn ' })).toEqual({
      email: 'qa@garena.vn',
    });
    expect(devLoginRequestSchema.safeParse({ email: 'qa@garena.vn', role: 'admin' }).success).toBe(
      false,
    );
  });
});
