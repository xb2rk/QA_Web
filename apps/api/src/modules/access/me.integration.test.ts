import { CAPABILITIES, PROJECT_ROLES, SYSTEM_ROLES } from '@aether/access';
import {
  API_ERROR_CODES,
  apiErrorMessages,
  apiErrorSchema,
  capabilitySchema,
  meResponseSchema,
  projectRoleSchema,
  systemRoleSchema,
} from '@aether/contracts';
import { projectMemberGrants, projectMembers, projects, systemRoles, users } from '@aether/db';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createTestApp,
  getCookieValue,
  hasTestDb,
  type TestAppContext,
} from '../../test/support.js';

const APP_ORIGIN = 'http://localhost:3000';

describe('access registry and contracts', () => {
  it('keeps the contracts capability enum in sync with the access registry', () => {
    expect(capabilitySchema.options).toEqual([...CAPABILITIES]);
  });

  it('keeps role enums in sync across access, contracts, and db', () => {
    expect(systemRoleSchema.options).toEqual([...SYSTEM_ROLES]);
    expect(systemRoleSchema.options).toEqual([...systemRoles]);
    expect(projectRoleSchema.options).toEqual([...PROJECT_ROLES]);
  });

  it('accepts every stable API error code in the shared error envelope', () => {
    for (const code of API_ERROR_CODES) {
      expect(
        apiErrorSchema.safeParse({
          error: { code, message: apiErrorMessages[code], requestId: 'req-1' },
        }).success,
      ).toBe(true);
    }
  });
});

async function devLogin(app: TestAppContext['app'], email: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/v1/debug/auth/login',
    payload: { email },
    headers: { origin: APP_ORIGIN },
  });
  expect(response.statusCode).toBe(200);
  const session = getCookieValue(response.headers, 'qa_session');
  expect(session).toBeTruthy();
  return session ?? '';
}

describe.skipIf(!hasTestDb)('access /me integration', () => {
  let ctx: TestAppContext | null = null;

  afterEach(async () => {
    if (ctx) {
      await ctx.close();
      ctx = null;
    }
  });

  async function useApp(): Promise<TestAppContext> {
    ctx = await createTestApp();
    return ctx;
  }

  it('returns 401 with a standard envelope and request id when unauthenticated', async () => {
    const { app } = await useApp();
    const response = await app.inject({ method: 'GET', url: '/api/v1/me' });

    expect(response.statusCode).toBe(401);
    const body = apiErrorSchema.parse(response.json());
    expect(body.error.code).toBe('AUTH_REQUIRED');
    expect(body.error.message).toBe(apiErrorMessages.AUTH_REQUIRED);
    expect(response.headers['x-request-id']).toBe(body.error.requestId);
  });

  it('returns effective permissions and an empty project list for each system role', async () => {
    const { app } = await useApp();

    const adminSession = await devLogin(app, 'admin@garena.vn');
    const adminResponse = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      cookies: { qa_session: adminSession },
    });
    expect(adminResponse.statusCode).toBe(200);
    expect(adminResponse.headers['x-request-id']).toEqual(expect.any(String));
    const adminMe = meResponseSchema.parse(adminResponse.json());
    expect(adminMe.user).toMatchObject({
      email: 'admin@garena.vn',
      systemRole: 'admin',
      status: 'active',
    });
    expect(adminMe.permissions).toEqual([...CAPABILITIES]);
    expect(adminMe.projects).toEqual([]);

    const qaSession = await devLogin(app, 'qa@garena.vn');
    const qaResponse = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      cookies: { qa_session: qaSession },
    });
    const qaMe = meResponseSchema.parse(qaResponse.json());
    expect(qaMe.user.systemRole).toBe('qa');
    expect(qaMe.permissions).toEqual([
      'project:read',
      'request:read',
      'request:create',
      'request:update',
      'request:cancel',
      'request:accept',
      'schedule:read',
      'schedule:manage',
      'server_queue:read',
      'server_queue:manage',
      'member:read',
    ]);
    expect(qaMe.permissions).not.toContain('project:create');
    expect(qaMe.permissions).not.toContain('user:manage');

    const memberSession = await devLogin(app, 'member@garena.vn');
    const memberResponse = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      cookies: { qa_session: memberSession },
    });
    const memberMe = meResponseSchema.parse(memberResponse.json());
    expect(memberMe.user.systemRole).toBe('member');
    expect(memberMe.permissions).toEqual(['member:read']);
    expect(memberMe.projects).toEqual([]);
  });

  it('authenticates /me when a stale qa_session cookie precedes the valid one', async () => {
    const { app } = await useApp();
    const session = await devLogin(app, 'admin@garena.vn');

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie: `qa_session=stale-token-value; qa_session=${session}` },
    });

    expect(response.statusCode).toBe(200);
    expect(meResponseSchema.parse(response.json()).user.email).toBe('admin@garena.vn');
  });

  it('returns project memberships with code, status, and grants in /me', async () => {
    const { app, connection } = await useApp();

    const [admin] = await connection.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, 'admin@garena.vn'))
      .limit(1);
    const [member] = await connection.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, 'member@garena.vn'))
      .limit(1);
    expect(admin).toBeTruthy();
    expect(member).toBeTruthy();

    const now = new Date();
    await connection.db.insert(projects).values({
      id: 'project-me-1',
      code: 'MEONE',
      name: 'Dự án ME',
      description: null,
      status: 'active',
      revision: 1,
      createdBy: admin!.id,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    await connection.db.insert(projectMembers).values({
      id: 'member-me-1',
      projectId: 'project-me-1',
      userId: member!.id,
      role: 'member',
      status: 'active',
      createdBy: admin!.id,
      createdAt: now,
      updatedAt: now,
    });
    await connection.db.insert(projectMemberGrants).values({
      id: 'grant-me-1',
      memberId: 'member-me-1',
      capability: 'schedule:read',
      grantedBy: admin!.id,
      createdAt: now,
    });

    const session = await devLogin(app, 'member@garena.vn');
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      cookies: { qa_session: session },
    });

    expect(response.statusCode).toBe(200);
    const me = meResponseSchema.parse(response.json());
    expect(me.projects).toHaveLength(1);
    expect(me.projects[0]).toMatchObject({
      id: 'project-me-1',
      code: 'MEONE',
      name: 'Dự án ME',
      status: 'active',
      role: 'member',
      grants: ['schedule:read'],
    });
    expect(me.projects[0]?.permissions).toEqual(
      expect.arrayContaining(['project:read', 'request:create', 'schedule:read']),
    );
  });

  it('returns validation, origin, and not-found errors in the standard envelope', async () => {
    const { app } = await useApp();

    const invalid = await app.inject({
      method: 'POST',
      url: '/api/v1/debug/auth/login',
      payload: { email: '' },
      headers: { origin: APP_ORIGIN },
    });
    expect(invalid.statusCode).toBe(400);
    const invalidBody = apiErrorSchema.parse(invalid.json());
    expect(invalidBody.error.code).toBe('VALIDATION_ERROR');
    expect(invalidBody.error.message).toBe(apiErrorMessages.VALIDATION_ERROR);
    expect(invalid.headers['x-request-id']).toBe(invalidBody.error.requestId);

    const badOrigin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { origin: 'http://evil.example' },
    });
    expect(badOrigin.statusCode).toBe(403);
    const originBody = apiErrorSchema.parse(badOrigin.json());
    expect(originBody.error.code).toBe('AUTH_ORIGIN_INVALID');
    expect(originBody.error.message).toBe(apiErrorMessages.AUTH_ORIGIN_INVALID);
    expect(badOrigin.headers['x-request-id']).toBe(originBody.error.requestId);

    const notFound = await app.inject({ method: 'GET', url: '/api/v1/unknown' });
    expect(notFound.statusCode).toBe(404);
    const notFoundBody = apiErrorSchema.parse(notFound.json());
    expect(notFoundBody.error.code).toBe('NOT_FOUND');
    expect(notFound.headers['x-request-id']).toBe(notFoundBody.error.requestId);
  });
});
