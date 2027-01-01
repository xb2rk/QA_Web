import { describe, expect, it } from 'vitest';
import {
  apiErrorSchema,
  devLoginRequestSchema,
  meResponseSchema,
  paginationQuerySchema,
  projectAccessSchema,
  projectCodeSchema,
  projectLinkUrlSchema,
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
          code: 'DA',
          name: 'Dự án A',
          status: 'active',
          title: null,
          role: 'viewer',
          grants: ['schedule:read'],
          isPic: false,
          qaPosition: null,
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
        code: 'DA',
        name: 'Dự án A',
        status: 'active',
        title: null,
        role: 'owner',
        grants: [],
        isPic: false,
        qaPosition: null,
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

  it('normalizes project codes to uppercase and rejects malformed codes', () => {
    expect(projectCodeSchema.parse('  da-2027 ')).toBe('DA-2027');
    expect(projectCodeSchema.safeParse('-DA').success).toBe(false);
    expect(projectCodeSchema.safeParse('D').success).toBe(false);
    expect(projectCodeSchema.safeParse('DA_2027').success).toBe(false);
  });

  it('only accepts http(s) project link URLs', () => {
    expect(projectLinkUrlSchema.safeParse('https://example.com/docs').success).toBe(true);
    expect(projectLinkUrlSchema.safeParse('http://example.com').success).toBe(true);
    expect(projectLinkUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);
    expect(projectLinkUrlSchema.safeParse('ftp://example.com/file').success).toBe(false);
  });

  it('applies pagination defaults and bounds', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(paginationQuerySchema.parse({ page: '2', pageSize: '50' })).toEqual({
      page: 2,
      pageSize: 50,
    });
    expect(paginationQuerySchema.safeParse({ pageSize: 101 }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ page: 0 }).success).toBe(false);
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
