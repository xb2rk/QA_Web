import {
  adminUserSchema,
  apiErrorSchema,
  auditLogEntrySchema,
  listResponseSchema,
  meResponseSchema,
  memberDirectoryDetailSchema,
  memberDirectoryEntrySchema,
  projectSchema,
} from '@aether/contracts';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestApp, devLogin, hasTestDb, type TestAppContext } from '../../test/support.js';

const APP_ORIGIN = 'http://localhost:3000';

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

describe.skipIf(!hasTestDb)('user administration API integration', () => {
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

  async function call(
    app: TestAppContext['app'],
    token: string,
    method: Method,
    url: string,
    payload?: object,
  ): Promise<{ statusCode: number; body: string; json: () => unknown }> {
    const headers = { origin: APP_ORIGIN };
    const cookies = { qa_session: token };
    if (payload === undefined) {
      return app.inject({ method, url, headers, cookies });
    }
    return app.inject({ method, url, payload, headers, cookies });
  }

  async function currentUserId(app: TestAppContext['app'], token: string): Promise<string> {
    const response = await call(app, token, 'GET', '/api/v1/me');
    expect(response.statusCode).toBe(200);
    return meResponseSchema.parse(response.json()).user.id;
  }

  it('provisions users and restricts administration to Admin', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');

    const created = await call(app, admin, 'POST', '/api/v1/admin/users', {
      email: 'qa2@garena.vn',
      displayName: 'QA Hai',
      systemRole: 'qa',
    });
    expect(created.statusCode).toBe(201);
    expect(adminUserSchema.parse(created.json())).toMatchObject({
      email: 'qa2@garena.vn',
      systemRole: 'qa',
      status: 'active',
    });

    const duplicate = await call(app, admin, 'POST', '/api/v1/admin/users', {
      email: 'qa2@garena.vn',
      displayName: 'Trùng',
    });
    expect(duplicate.statusCode).toBe(409);
    expect(apiErrorSchema.parse(duplicate.json()).error.code).toBe('USER_EMAIL_EXISTS');

    const badDomain = await call(app, admin, 'POST', '/api/v1/admin/users', {
      email: 'x@gmail.com',
      displayName: 'Ngoài miền',
    });
    expect(badDomain.statusCode).toBe(400);

    const list = listResponseSchema(adminUserSchema).parse(
      (await call(app, admin, 'GET', '/api/v1/admin/users?search=qa2')).json(),
    );
    expect(list.total).toBe(1);

    const qa = await devLogin(app, 'qa@garena.vn');
    const qaProvision = await call(app, qa, 'POST', '/api/v1/admin/users', {
      email: 'qa3@garena.vn',
      displayName: 'QA Ba',
    });
    expect(qaProvision.statusCode).toBe(403);
    expect(apiErrorSchema.parse(qaProvision.json()).error.code).toBe('FORBIDDEN');

    const member = await devLogin(app, 'member@garena.vn');
    const memberList = await call(app, member, 'GET', '/api/v1/admin/users');
    expect(memberList.statusCode).toBe(403);
  });

  it('updates roles and protects the last active Admin', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const adminId = await currentUserId(app, admin);
    const member = await devLogin(app, 'member@garena.vn');
    const memberId = await currentUserId(app, member);

    const promoted = await call(app, admin, 'PATCH', `/api/v1/admin/users/${memberId}`, {
      systemRole: 'admin',
    });
    expect(adminUserSchema.parse(promoted.json()).systemRole).toBe('admin');

    const demoted = await call(app, admin, 'PATCH', `/api/v1/admin/users/${adminId}`, {
      systemRole: 'qa',
    });
    expect(adminUserSchema.parse(demoted.json()).systemRole).toBe('qa');

    const demoteLast = await call(app, member, 'PATCH', `/api/v1/admin/users/${memberId}`, {
      systemRole: 'member',
    });
    expect(demoteLast.statusCode).toBe(409);
    expect(apiErrorSchema.parse(demoteLast.json()).error.code).toBe('LAST_ADMIN_REQUIRED');

    const renamed = await call(app, member, 'PATCH', `/api/v1/admin/users/${memberId}`, {
      displayName: 'Thành viên mới',
    });
    expect(adminUserSchema.parse(renamed.json()).displayName).toBe('Thành viên mới');
  });

  it('keeps exactly one Admin when two Admins demote each other concurrently', async () => {
    const { app } = await useApp();
    const adminToken = await devLogin(app, 'admin@garena.vn');
    const adminId = await currentUserId(app, adminToken);
    const memberToken = await devLogin(app, 'member@garena.vn');
    const memberId = await currentUserId(app, memberToken);

    const promoted = await call(app, adminToken, 'PATCH', `/api/v1/admin/users/${memberId}`, {
      systemRole: 'admin',
    });
    expect(promoted.statusCode).toBe(200);

    const [first, second] = await Promise.all([
      call(app, adminToken, 'PATCH', `/api/v1/admin/users/${memberId}`, { systemRole: 'member' }),
      call(app, memberToken, 'PATCH', `/api/v1/admin/users/${adminId}`, { systemRole: 'member' }),
    ]);
    const statuses = [first.statusCode, second.statusCode].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    let listResponse = await call(
      app,
      adminToken,
      'GET',
      '/api/v1/admin/users?systemRole=admin&status=active',
    );
    if (listResponse.statusCode === 403) {
      listResponse = await call(
        app,
        memberToken,
        'GET',
        '/api/v1/admin/users?systemRole=admin&status=active',
      );
    }
    expect(listResponse.statusCode).toBe(200);
    expect(listResponseSchema(adminUserSchema).parse(listResponse.json()).total).toBe(1);
  });

  it('locks users with immediate session revocation and unlocks them', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const member = await devLogin(app, 'member@garena.vn');
    const memberId = await currentUserId(app, member);

    const locked = await call(app, admin, 'POST', `/api/v1/admin/users/${memberId}/lock`);
    expect(adminUserSchema.parse(locked.json()).status).toBe('locked');

    const meAfterLock = await call(app, member, 'GET', '/api/v1/me');
    expect(meAfterLock.statusCode).toBe(401);

    const relogin = await app.inject({
      method: 'POST',
      url: '/api/v1/debug/auth/login',
      payload: { email: 'member@garena.vn' },
      headers: { origin: APP_ORIGIN },
    });
    expect(relogin.statusCode).toBe(403);
    expect(apiErrorSchema.parse(relogin.json()).error.code).toBe('AUTH_ACCOUNT_LOCKED');

    const unlocked = await call(app, admin, 'POST', `/api/v1/admin/users/${memberId}/unlock`);
    expect(adminUserSchema.parse(unlocked.json()).status).toBe('active');

    const freshToken = await devLogin(app, 'member@garena.vn');
    const meAfterUnlock = await call(app, freshToken, 'GET', '/api/v1/me');
    expect(meAfterUnlock.statusCode).toBe(200);
  });

  it('blocks locking the last Admin and users holding project assignments', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const adminId = await currentUserId(app, admin);

    const lockLastAdmin = await call(app, admin, 'POST', `/api/v1/admin/users/${adminId}/lock`);
    expect(lockLastAdmin.statusCode).toBe(409);
    expect(apiErrorSchema.parse(lockLastAdmin.json()).error.code).toBe('LAST_ADMIN_REQUIRED');

    const projectResponse = await call(app, admin, 'POST', '/api/v1/projects', {
      name: 'Dự án PIC',
      code: 'PIC1',
    });
    expect(projectResponse.statusCode).toBe(201);
    const project = projectSchema.parse(projectResponse.json());

    const memberToken = await devLogin(app, 'member@garena.vn');
    const memberId = await currentUserId(app, memberToken);
    const added = await call(app, admin, 'POST', `/api/v1/projects/${project.id}/members`, {
      email: 'member@garena.vn',
      role: 'manager',
    });
    expect(added.statusCode).toBe(201);

    const assigned = await call(app, admin, 'PUT', `/api/v1/projects/${project.id}/pic`, {
      userId: memberId,
    });
    expect(assigned.statusCode).toBe(200);

    const lockPic = await call(app, admin, 'POST', `/api/v1/admin/users/${memberId}/lock`);
    expect(lockPic.statusCode).toBe(409);
    expect(apiErrorSchema.parse(lockPic.json()).error.code).toBe('PROJECT_ASSIGNMENT_LOCKED');

    const unassigned = await call(app, admin, 'PUT', `/api/v1/projects/${project.id}/pic`, {
      userId: null,
    });
    expect(unassigned.statusCode).toBe(200);

    const lockAfterUnassign = await call(
      app,
      admin,
      'POST',
      `/api/v1/admin/users/${memberId}/lock`,
    );
    expect(adminUserSchema.parse(lockAfterUnassign.json()).status).toBe('locked');
  });

  it('lists only active users in the member directory', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const createdResponse = await call(app, admin, 'POST', '/api/v1/admin/users', {
      email: 'dir@garena.vn',
      displayName: 'Người Danh bạ',
    });
    const created = adminUserSchema.parse(createdResponse.json());
    await call(app, admin, 'POST', `/api/v1/admin/users/${created.id}/lock`);

    const member = await devLogin(app, 'member@garena.vn');
    const lockedSearch = listResponseSchema(memberDirectoryEntrySchema).parse(
      (await call(app, member, 'GET', '/api/v1/members?search=dir')).json(),
    );
    expect(lockedSearch.total).toBe(0);

    const adminSearch = listResponseSchema(memberDirectoryEntrySchema).parse(
      (await call(app, member, 'GET', '/api/v1/members?search=admin')).json(),
    );
    expect(adminSearch.total).toBe(1);
    expect(adminSearch.items[0]).toMatchObject({ email: 'admin@garena.vn' });
    expect(adminSearch.items[0]).not.toHaveProperty('status');
  });

  it('lists audit events with actor summaries and filters', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const adminId = await currentUserId(app, admin);

    const createdResponse = await call(app, admin, 'POST', '/api/v1/admin/users', {
      email: 'audit@garena.vn',
      displayName: 'Người Audit',
    });
    const created = adminUserSchema.parse(createdResponse.json());
    await call(app, admin, 'POST', `/api/v1/admin/users/${created.id}/lock`);

    const lockedList = listResponseSchema(auditLogEntrySchema).parse(
      (await call(app, admin, 'GET', '/api/v1/admin/audit?action=user.locked')).json(),
    );
    expect(lockedList.total).toBeGreaterThanOrEqual(1);
    expect(lockedList.items[0]).toMatchObject({
      action: 'user.locked',
      targetId: created.id,
      actor: { email: 'admin@garena.vn' },
    });

    const byActor = listResponseSchema(auditLogEntrySchema).parse(
      (
        await call(
          app,
          admin,
          'GET',
          `/api/v1/admin/audit?actorUserId=${adminId}&action=user.provisioned&pageSize=5`,
        )
      ).json(),
    );
    expect(byActor.items.length).toBeGreaterThanOrEqual(1);
    expect(byActor.items[0]?.actor?.id).toBe(adminId);

    const future = listResponseSchema(auditLogEntrySchema).parse(
      (await call(app, admin, 'GET', '/api/v1/admin/audit?from=2999-01-01T00:00:00.000Z')).json(),
    );
    expect(future.total).toBe(0);

    const member = await devLogin(app, 'member@garena.vn');
    const forbidden = await call(app, member, 'GET', '/api/v1/admin/audit');
    expect(forbidden.statusCode).toBe(403);
  });

  it('returns member details scoped to projects the viewer can see', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');

    const createdResponse = await call(app, admin, 'POST', '/api/v1/admin/users', {
      email: 'detail@garena.vn',
      displayName: 'Người Chi Tiết',
    });
    const created = adminUserSchema.parse(createdResponse.json());

    const projectResponse = await call(app, admin, 'POST', '/api/v1/projects', {
      name: 'Dự án Chi tiết',
      code: 'DET1',
    });
    const project = projectSchema.parse(projectResponse.json());

    const added = await call(app, admin, 'POST', `/api/v1/projects/${project.id}/members`, {
      email: 'detail@garena.vn',
      role: 'manager',
    });
    expect(added.statusCode).toBe(201);

    const assigned = await call(app, admin, 'PUT', `/api/v1/projects/${project.id}/pic`, {
      userId: created.id,
    });
    expect(assigned.statusCode).toBe(200);

    const adminView = memberDirectoryDetailSchema.parse(
      (await call(app, admin, 'GET', `/api/v1/members/${created.id}`)).json(),
    );
    expect(adminView.projects).toEqual([
      expect.objectContaining({ id: project.id, role: 'manager', isPic: true, qaPosition: null }),
    ]);

    const outsider = await devLogin(app, 'viewer@garena.vn');
    const outsiderView = memberDirectoryDetailSchema.parse(
      (await call(app, outsider, 'GET', `/api/v1/members/${created.id}`)).json(),
    );
    expect(outsiderView.projects).toEqual([]);

    const missing = await call(app, admin, 'GET', '/api/v1/members/does-not-exist');
    expect(missing.statusCode).toBe(404);
  });

  it('lets a user update only their own display name', async () => {
    const { app } = await useApp();
    const member = await devLogin(app, 'member@garena.vn');

    const updated = await call(app, member, 'PATCH', '/api/v1/me/profile', {
      displayName: 'Thành viên mới',
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toMatchObject({ displayName: 'Thành viên mới' });

    const me = meResponseSchema.parse((await call(app, member, 'GET', '/api/v1/me')).json());
    expect(me.user.displayName).toBe('Thành viên mới');

    const extraField = await call(app, member, 'PATCH', '/api/v1/me/profile', {
      displayName: 'Hợp lệ',
      systemRole: 'admin',
    });
    expect(extraField.statusCode).toBe(400);

    const blank = await call(app, member, 'PATCH', '/api/v1/me/profile', { displayName: '  ' });
    expect(blank.statusCode).toBe(400);
  });
});
