import {
  apiErrorSchema,
  listResponseSchema,
  meResponseSchema,
  projectLinkSchema,
  projectMemberSchema,
  projectSchema,
  projectSummarySchema,
  type ProjectDto,
} from '@aether/contracts';
import { auditEvents, users } from '@aether/db';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestApp, devLogin, hasTestDb, type TestAppContext } from '../../test/support.js';

const APP_ORIGIN = 'http://localhost:3000';

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

describe.skipIf(!hasTestDb)('projects API integration', () => {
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

  async function createProject(
    app: TestAppContext['app'],
    token: string,
    body: { name: string; code?: string },
  ): Promise<ProjectDto> {
    const response = await call(app, token, 'POST', '/api/v1/projects', body);
    expect(response.statusCode).toBe(201);
    return projectSchema.parse(response.json());
  }

  async function addMember(
    app: TestAppContext['app'],
    token: string,
    projectId: string,
    email: string,
    role: string,
  ) {
    const response = await call(app, token, 'POST', `/api/v1/projects/${projectId}/members`, {
      email,
      role,
    });
    expect(response.statusCode).toBe(201);
    return projectMemberSchema.parse(response.json());
  }

  it('creates projects with explicit or generated codes and rejects duplicates', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');

    const created = await createProject(app, admin, { name: 'Aether Quest', code: 'aq-1' });
    expect(created).toMatchObject({
      code: 'AQ-1',
      status: 'active',
      revision: 1,
      memberCount: 0,
      managers: [],
    });

    const duplicate = await call(app, admin, 'POST', '/api/v1/projects', {
      name: 'Bản sao',
      code: 'AQ-1',
    });
    expect(duplicate.statusCode).toBe(409);
    expect(apiErrorSchema.parse(duplicate.json()).error.code).toBe('PROJECT_CODE_EXISTS');

    const generated = await createProject(app, admin, { name: 'Dự án Đột Phá' });
    expect(generated.code).toBe('DADP');

    const member = await devLogin(app, 'member@garena.vn');
    const forbidden = await call(app, member, 'POST', '/api/v1/projects', { name: 'Không quyền' });
    expect(forbidden.statusCode).toBe(403);
    expect(apiErrorSchema.parse(forbidden.json()).error.code).toBe('FORBIDDEN');
  });

  it('scopes the project list and hides other projects with 404', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const first = await createProject(app, admin, { name: 'Dự án Một', code: 'ONE1' });
    const second = await createProject(app, admin, { name: 'Dự án Hai', code: 'TWO2' });
    await addMember(app, admin, first.id, 'member@garena.vn', 'viewer');

    const member = await devLogin(app, 'member@garena.vn');
    const memberList = listResponseSchema(projectSummarySchema).parse(
      (await call(app, member, 'GET', '/api/v1/projects')).json(),
    );
    expect(memberList.items.map((item) => item.id)).toEqual([first.id]);

    const qa = await devLogin(app, 'qa@garena.vn');
    const qaList = listResponseSchema(projectSummarySchema).parse(
      (await call(app, qa, 'GET', '/api/v1/projects')).json(),
    );
    expect(qaList.items.map((item) => item.id).sort()).toEqual([first.id, second.id].sort());

    const searched = await call(app, qa, 'GET', '/api/v1/projects?search=ONE1');
    expect(listResponseSchema(projectSummarySchema).parse(searched.json()).total).toBe(1);

    const hidden = await call(app, member, 'GET', `/api/v1/projects/${second.id}`);
    expect(hidden.statusCode).toBe(404);
    expect(apiErrorSchema.parse(hidden.json()).error.code).toBe('NOT_FOUND');
  });

  it('enforces revision checks and the archive/restore cycle', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Vòng đời', code: 'LIFE1' });
    await addMember(app, admin, project.id, 'member@garena.vn', 'manager');
    const manager = await devLogin(app, 'member@garena.vn');

    const updated = await call(app, manager, 'PATCH', `/api/v1/projects/${project.id}`, {
      name: 'Dự án Đã đổi tên',
      expectedRevision: 1,
    });
    expect(updated.statusCode).toBe(200);
    expect(projectSchema.parse(updated.json())).toMatchObject({
      name: 'Dự án Đã đổi tên',
      revision: 2,
    });

    const stale = await call(app, manager, 'PATCH', `/api/v1/projects/${project.id}`, {
      name: 'Ghi đè',
      expectedRevision: 1,
    });
    expect(stale.statusCode).toBe(409);
    expect(apiErrorSchema.parse(stale.json()).error.code).toBe('PROJECT_REVISION_CONFLICT');

    const forbiddenArchive = await call(
      app,
      manager,
      'POST',
      `/api/v1/projects/${project.id}/archive`,
    );
    expect(forbiddenArchive.statusCode).toBe(403);

    const archivedResponse = await call(
      app,
      admin,
      'POST',
      `/api/v1/projects/${project.id}/archive`,
    );
    expect(archivedResponse.statusCode).toBe(200);
    const archived = projectSchema.parse(archivedResponse.json());
    expect(archived).toMatchObject({ status: 'archived', revision: 3 });
    expect(archived.archivedAt).not.toBeNull();

    const writeArchived = await call(app, manager, 'PATCH', `/api/v1/projects/${project.id}`, {
      name: 'Không được',
      expectedRevision: 3,
    });
    expect(writeArchived.statusCode).toBe(409);
    expect(apiErrorSchema.parse(writeArchived.json()).error.code).toBe('PROJECT_ARCHIVED');

    const qa = await devLogin(app, 'qa@garena.vn');
    const defaultList = listResponseSchema(projectSummarySchema).parse(
      (await call(app, qa, 'GET', '/api/v1/projects')).json(),
    );
    expect(defaultList.items.map((item) => item.id)).not.toContain(project.id);
    const withArchived = listResponseSchema(projectSummarySchema).parse(
      (await call(app, qa, 'GET', '/api/v1/projects?includeArchived=true')).json(),
    );
    expect(withArchived.items.map((item) => item.id)).toContain(project.id);

    const managerDefault = listResponseSchema(projectSummarySchema).parse(
      (await call(app, manager, 'GET', '/api/v1/projects')).json(),
    );
    expect(managerDefault.items.map((item) => item.id)).not.toContain(project.id);
    const managerWithArchived = listResponseSchema(projectSummarySchema).parse(
      (await call(app, manager, 'GET', '/api/v1/projects?includeArchived=true')).json(),
    );
    expect(managerWithArchived.items.map((item) => item.id)).toContain(project.id);

    const restoredResponse = await call(
      app,
      admin,
      'POST',
      `/api/v1/projects/${project.id}/restore`,
    );
    expect(projectSchema.parse(restoredResponse.json())).toMatchObject({ status: 'active' });

    const restoreAgain = await call(app, admin, 'POST', `/api/v1/projects/${project.id}/restore`);
    expect(restoreAgain.statusCode).toBe(409);
    expect(apiErrorSchema.parse(restoreAgain.json()).error.code).toBe('PROJECT_NOT_ARCHIVED');
  });

  it('manages links with URL validation, soft delete, and project scoping', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Link', code: 'LINK1' });
    await addMember(app, admin, project.id, 'member@garena.vn', 'manager');
    await addMember(app, admin, project.id, 'qa@garena.vn', 'viewer');
    const manager = await devLogin(app, 'member@garena.vn');
    const viewer = await devLogin(app, 'qa@garena.vn');

    const createdResponse = await call(
      app,
      manager,
      'POST',
      `/api/v1/projects/${project.id}/links`,
      {
        title: 'Tài liệu',
        url: 'https://example.com/docs',
      },
    );
    expect(createdResponse.statusCode).toBe(201);
    const link = projectLinkSchema.parse(createdResponse.json());
    expect(link).toMatchObject({ title: 'Tài liệu', sortOrder: 0 });

    const badUrl = await call(app, manager, 'POST', `/api/v1/projects/${project.id}/links`, {
      title: 'Xấu',
      url: 'javascript:alert(1)',
    });
    expect(badUrl.statusCode).toBe(400);
    expect(apiErrorSchema.parse(badUrl.json()).error.code).toBe('VALIDATION_ERROR');

    const viewerCreate = await call(app, viewer, 'POST', `/api/v1/projects/${project.id}/links`, {
      title: 'Viewer',
      url: 'https://example.com/viewer',
    });
    expect(viewerCreate.statusCode).toBe(403);

    const updatedResponse = await call(
      app,
      manager,
      'PATCH',
      `/api/v1/projects/${project.id}/links/${link.id}`,
      { title: 'Tài liệu thật', sortOrder: 5 },
    );
    expect(projectLinkSchema.parse(updatedResponse.json())).toMatchObject({
      title: 'Tài liệu thật',
      sortOrder: 5,
    });

    const other = await createProject(app, admin, { name: 'Dự án Khác', code: 'LINK2' });
    const wrongProject = await call(
      app,
      admin,
      'PATCH',
      `/api/v1/projects/${other.id}/links/${link.id}`,
      {
        title: 'Sai dự án',
      },
    );
    expect(wrongProject.statusCode).toBe(404);

    const removed = await call(
      app,
      manager,
      'DELETE',
      `/api/v1/projects/${project.id}/links/${link.id}`,
    );
    expect(removed.statusCode).toBe(204);

    const list = listResponseSchema(projectLinkSchema).parse(
      (await call(app, manager, 'GET', `/api/v1/projects/${project.id}/links`)).json(),
    );
    expect(list.total).toBe(0);

    const removeAgain = await call(
      app,
      manager,
      'DELETE',
      `/api/v1/projects/${project.id}/links/${link.id}`,
    );
    expect(removeAgain.statusCode).toBe(404);
  });

  it('adds, grants, removes, and reactivates members without resurrecting grants', async () => {
    const { app, connection } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Thành viên', code: 'MEMB1' });

    const added = await addMember(app, admin, project.id, 'member@garena.vn', 'viewer');
    expect(added).toMatchObject({ email: 'member@garena.vn', role: 'viewer', grants: [] });

    const duplicate = await call(app, admin, 'POST', `/api/v1/projects/${project.id}/members`, {
      email: 'member@garena.vn',
      role: 'member',
    });
    expect(duplicate.statusCode).toBe(409);
    expect(apiErrorSchema.parse(duplicate.json()).error.code).toBe('MEMBER_ALREADY_EXISTS');

    const unknown = await call(app, admin, 'POST', `/api/v1/projects/${project.id}/members`, {
      email: 'ghost@garena.vn',
      role: 'member',
    });
    expect(unknown.statusCode).toBe(404);
    expect(apiErrorSchema.parse(unknown.json()).error.code).toBe('MEMBER_USER_NOT_FOUND');

    const now = new Date();
    await connection.db.insert(users).values({
      id: 'locked-user-1',
      email: 'locked@garena.vn',
      displayName: 'Người bị khóa',
      systemRole: 'member',
      status: 'locked',
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
    });
    const lockedAdd = await call(app, admin, 'POST', `/api/v1/projects/${project.id}/members`, {
      email: 'locked@garena.vn',
      role: 'member',
    });
    expect(lockedAdd.statusCode).toBe(409);
    expect(apiErrorSchema.parse(lockedAdd.json()).error.code).toBe('USER_NOT_ACTIVE');

    const member = await devLogin(app, 'member@garena.vn');
    const grantUrl = `/api/v1/projects/${project.id}/members/${added.userId}/grants`;
    const granted = await call(app, admin, 'PUT', grantUrl, {
      capability: 'schedule:read',
      enabled: true,
    });
    expect(projectMemberSchema.parse(granted.json()).grants).toEqual(['schedule:read']);

    const grantedAgain = await call(app, admin, 'PUT', grantUrl, {
      capability: 'schedule:read',
      enabled: true,
    });
    expect(projectMemberSchema.parse(grantedAgain.json()).grants).toEqual(['schedule:read']);

    const me = meResponseSchema.parse((await call(app, member, 'GET', '/api/v1/me')).json());
    expect(me.projects[0]?.grants).toEqual(['schedule:read']);

    const removed = await call(
      app,
      admin,
      'DELETE',
      `/api/v1/projects/${project.id}/members/${added.userId}`,
    );
    expect(removed.statusCode).toBe(204);

    const meAfterRemove = meResponseSchema.parse(
      (await call(app, member, 'GET', '/api/v1/me')).json(),
    );
    expect(meAfterRemove.projects).toEqual([]);

    const readded = await addMember(app, admin, project.id, 'member@garena.vn', 'manager');
    expect(readded).toMatchObject({ role: 'manager', grants: [] });

    const downgraded = await call(
      app,
      admin,
      'PATCH',
      `/api/v1/projects/${project.id}/members/${added.userId}`,
      { role: 'viewer' },
    );
    expect(projectMemberSchema.parse(downgraded.json()).role).toBe('viewer');
  });

  it('protects the last project manager but lets a system Admin bypass it', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Quản lý', code: 'MANA1' });
    const firstManager = await addMember(app, admin, project.id, 'member@garena.vn', 'manager');
    const secondManager = await addMember(app, admin, project.id, 'qa@garena.vn', 'manager');
    const manager = await devLogin(app, 'member@garena.vn');

    const removedOther = await call(
      app,
      manager,
      'DELETE',
      `/api/v1/projects/${project.id}/members/${secondManager.userId}`,
    );
    expect(removedOther.statusCode).toBe(204);

    const removeSelf = await call(
      app,
      manager,
      'DELETE',
      `/api/v1/projects/${project.id}/members/${firstManager.userId}`,
    );
    expect(removeSelf.statusCode).toBe(409);
    expect(apiErrorSchema.parse(removeSelf.json()).error.code).toBe('LAST_MANAGER_REQUIRED');

    const demoteSelf = await call(
      app,
      manager,
      'PATCH',
      `/api/v1/projects/${project.id}/members/${firstManager.userId}`,
      { role: 'member' },
    );
    expect(demoteSelf.statusCode).toBe(409);
    expect(apiErrorSchema.parse(demoteSelf.json()).error.code).toBe('LAST_MANAGER_REQUIRED');

    const adminRemove = await call(
      app,
      admin,
      'DELETE',
      `/api/v1/projects/${project.id}/members/${firstManager.userId}`,
    );
    expect(adminRemove.statusCode).toBe(204);
  });

  it('keeps at least one manager when two managers remove each other concurrently', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Đồng thời', code: 'CONC1' });
    const memberManager = await addMember(app, admin, project.id, 'member@garena.vn', 'manager');
    const qaManager = await addMember(app, admin, project.id, 'qa@garena.vn', 'manager');
    const memberToken = await devLogin(app, 'member@garena.vn');
    const qaToken = await devLogin(app, 'qa@garena.vn');

    const [first, second] = await Promise.all([
      call(
        app,
        memberToken,
        'DELETE',
        `/api/v1/projects/${project.id}/members/${qaManager.userId}`,
      ),
      call(
        app,
        qaToken,
        'DELETE',
        `/api/v1/projects/${project.id}/members/${memberManager.userId}`,
      ),
    ]);

    const statuses = [first.statusCode, second.statusCode].sort((a, b) => a - b);
    expect(statuses[0]).toBe(204);
    expect([403, 404, 409]).toContain(statuses[1]);

    const members = listResponseSchema(projectMemberSchema).parse(
      (await call(app, admin, 'GET', `/api/v1/projects/${project.id}/members`)).json(),
    );
    expect(members.items.filter((item) => item.role === 'manager')).toHaveLength(1);
  });

  it('writes audit events for project operations without duplicating grants', async () => {
    const { app, connection } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Audit', code: 'AUDI1' });
    const member = await addMember(app, admin, project.id, 'member@garena.vn', 'manager');

    const grantUrl = `/api/v1/projects/${project.id}/members/${member.userId}/grants`;
    await call(app, admin, 'PUT', grantUrl, { capability: 'schedule:read', enabled: true });
    await call(app, admin, 'PUT', grantUrl, { capability: 'schedule:read', enabled: true });

    const manager = await devLogin(app, 'member@garena.vn');
    await call(app, manager, 'POST', `/api/v1/projects/${project.id}/links`, {
      title: 'Audit link',
      url: 'https://example.com/audit',
    });

    const events = await connection.db.select().from(auditEvents);
    const actions = events.map((event) => event.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'project.created',
        'project_member.added',
        'project_member_grant.granted',
        'project_link.created',
      ]),
    );
    expect(actions.filter((action) => action === 'project_member_grant.granted')).toHaveLength(1);
    expect(JSON.stringify(events)).not.toContain('qa_session=');
  });

  it('assigns PIC and QA positions and locks removal of assignees', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Phân công', code: 'ASSG1' });
    const managerMember = await addMember(app, admin, project.id, 'member@garena.vn', 'manager');
    // Từ Increment 2G, viewer không đủ điều kiện làm PIC/QA nên QA chính dùng vai trò member.
    const qaMember = await addMember(app, admin, project.id, 'qa@garena.vn', 'member');
    const manager = await devLogin(app, 'member@garena.vn');
    const viewer = await devLogin(app, 'qa@garena.vn');

    const picResponse = await call(app, manager, 'PUT', `/api/v1/projects/${project.id}/pic`, {
      userId: managerMember.userId,
    });
    expect(picResponse.statusCode).toBe(200);
    expect(projectSchema.parse(picResponse.json()).pic).toMatchObject({
      userId: managerMember.userId,
      email: 'member@garena.vn',
    });

    const viewerPic = await call(app, viewer, 'PUT', `/api/v1/projects/${project.id}/pic`, {
      userId: qaMember.userId,
    });
    expect(viewerPic.statusCode).toBe(403);

    const adminMe = meResponseSchema.parse((await call(app, admin, 'GET', '/api/v1/me')).json());
    const nonMemberPic = await call(app, manager, 'PUT', `/api/v1/projects/${project.id}/pic`, {
      userId: adminMe.user.id,
    });
    expect(nonMemberPic.statusCode).toBe(404);

    const qaResponse = await call(
      app,
      manager,
      'PUT',
      `/api/v1/projects/${project.id}/qa-positions`,
      { primaryUserId: qaMember.userId, secondaryUserId: managerMember.userId },
    );
    expect(qaResponse.statusCode).toBe(200);
    expect(projectSchema.parse(qaResponse.json()).qaPositions).toEqual({
      primary: expect.objectContaining({ email: 'qa@garena.vn' }),
      secondary: expect.objectContaining({ email: 'member@garena.vn' }),
    });

    const sameUserBothPositions = await call(
      app,
      manager,
      'PUT',
      `/api/v1/projects/${project.id}/qa-positions`,
      { primaryUserId: qaMember.userId, secondaryUserId: qaMember.userId },
    );
    expect(sameUserBothPositions.statusCode).toBe(400);

    const members = listResponseSchema(projectMemberSchema).parse(
      (await call(app, manager, 'GET', `/api/v1/projects/${project.id}/members`)).json(),
    );
    expect(members.items.find((item) => item.userId === managerMember.userId)).toMatchObject({
      isPic: true,
      qaPosition: 'secondary',
    });
    expect(members.items.find((item) => item.userId === qaMember.userId)).toMatchObject({
      isPic: false,
      qaPosition: 'primary',
    });

    const removePic = await call(
      app,
      manager,
      'DELETE',
      `/api/v1/projects/${project.id}/members/${managerMember.userId}`,
    );
    expect(removePic.statusCode).toBe(409);
    expect(apiErrorSchema.parse(removePic.json()).error.code).toBe('PROJECT_ASSIGNMENT_LOCKED');

    const removeQa = await call(
      app,
      manager,
      'DELETE',
      `/api/v1/projects/${project.id}/members/${qaMember.userId}`,
    );
    expect(removeQa.statusCode).toBe(409);
    expect(apiErrorSchema.parse(removeQa.json()).error.code).toBe('PROJECT_ASSIGNMENT_LOCKED');

    const unassignQa = await call(
      app,
      manager,
      'PUT',
      `/api/v1/projects/${project.id}/qa-positions`,
      { primaryUserId: null, secondaryUserId: null },
    );
    expect(projectSchema.parse(unassignQa.json()).qaPositions).toEqual({
      primary: null,
      secondary: null,
    });

    const unassignPic = await call(app, manager, 'PUT', `/api/v1/projects/${project.id}/pic`, {
      userId: null,
    });
    expect(projectSchema.parse(unassignPic.json()).pic).toBeNull();

    const removeQaAfter = await call(
      app,
      manager,
      'DELETE',
      `/api/v1/projects/${project.id}/members/${qaMember.userId}`,
    );
    expect(removeQaAfter.statusCode).toBe(204);
  });

  it('rejects viewer assignees and demoting assignees to viewer', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Eligibility', code: 'ELIG1' });
    const managerMember = await addMember(app, admin, project.id, 'member@garena.vn', 'manager');
    const viewerMember = await addMember(app, admin, project.id, 'qa@garena.vn', 'viewer');
    const manager = await devLogin(app, 'member@garena.vn');

    const picViewer = await call(app, manager, 'PUT', `/api/v1/projects/${project.id}/pic`, {
      userId: viewerMember.userId,
    });
    expect(picViewer.statusCode).toBe(409);
    expect(apiErrorSchema.parse(picViewer.json()).error.code).toBe('PROJECT_ASSIGNEE_NOT_ELIGIBLE');

    const qaViewer = await call(
      app,
      manager,
      'PUT',
      `/api/v1/projects/${project.id}/qa-positions`,
      { primaryUserId: viewerMember.userId, secondaryUserId: null },
    );
    expect(qaViewer.statusCode).toBe(409);
    expect(apiErrorSchema.parse(qaViewer.json()).error.code).toBe('PROJECT_ASSIGNEE_NOT_ELIGIBLE');

    const assigned = await call(app, manager, 'PUT', `/api/v1/projects/${project.id}/pic`, {
      userId: managerMember.userId,
    });
    expect(assigned.statusCode).toBe(200);

    const demotePic = await call(
      app,
      manager,
      'PATCH',
      `/api/v1/projects/${project.id}/members/${managerMember.userId}`,
      { role: 'viewer' },
    );
    expect(demotePic.statusCode).toBe(409);
    expect(apiErrorSchema.parse(demotePic.json()).error.code).toBe('PROJECT_ASSIGNMENT_LOCKED');

    const titled = await call(
      app,
      manager,
      'PATCH',
      `/api/v1/projects/${project.id}/members/${viewerMember.userId}`,
      { title: 'GD' },
    );
    expect(projectMemberSchema.parse(titled.json()).title).toBe('GD');
  });
});
