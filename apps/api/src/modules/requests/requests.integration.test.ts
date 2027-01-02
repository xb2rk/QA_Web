import {
  apiErrorSchema,
  requestDetailSchema,
  requestHistoryResponseSchema,
  requestListResponseSchema,
} from '@aether/contracts';
import { randomUUID } from 'node:crypto';
import { qaSessions, users } from '@aether/db';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestApp, devLogin, hasTestDb, type TestAppContext } from '../../test/support.js';

const APP_ORIGIN = 'http://localhost:3000';
type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

describe.skipIf(!hasTestDb)('requests API integration', () => {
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
    if (payload === undefined) return app.inject({ method, url, headers, cookies });
    return app.inject({ method, url, payload, headers, cookies });
  }

  async function createProject(
    app: TestAppContext['app'],
    token: string,
    body: { name: string; code: string },
  ): Promise<{ id: string }> {
    const response = await call(app, token, 'POST', '/api/v1/projects', body);
    expect(response.statusCode).toBe(201);
    return response.json() as { id: string };
  }

  async function addMember(
    app: TestAppContext['app'],
    token: string,
    projectId: string,
    email: string,
    role: string,
  ): Promise<void> {
    const response = await call(app, token, 'POST', `/api/v1/projects/${projectId}/members`, {
      email,
      role,
    });
    expect(response.statusCode).toBe(201);
  }

  async function createRequest(
    app: TestAppContext['app'],
    token: string,
    body: object,
  ): Promise<{ statusCode: number; json: () => unknown }> {
    return call(app, token, 'POST', '/api/v1/requests', body);
  }

  it('creates qa and server requests and rejects cross-kind fields, bad durations and unknown fields', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Alpha', code: 'ALP1' });
    await addMember(app, admin, project.id, 'member@garena.vn', 'member');
    const member = await devLogin(app, 'member@garena.vn');

    const qa = await createRequest(app, member, {
      kind: 'qa',
      projectId: project.id,
      title: 'Kiểm thử đăng nhập',
      estimatedMinutes: 120,
    });
    expect(qa.statusCode).toBe(201);
    expect(requestDetailSchema.parse(qa.json())).toMatchObject({
      kind: 'qa',
      status: 'submitted',
      priority: 'normal',
      estimatedMinutes: 120,
      mode: null,
      revision: 1,
      project: { id: project.id, code: 'ALP1', status: 'active' },
    });

    const server = await createRequest(app, member, {
      kind: 'server',
      projectId: project.id,
      title: 'Chạy server test',
      mode: 'draft',
      durationMinutes: 90,
      priority: 'urgent',
    });
    expect(server.statusCode).toBe(201);
    expect(requestDetailSchema.parse(server.json())).toMatchObject({
      kind: 'server',
      mode: 'draft',
      durationMinutes: 90,
      estimatedMinutes: null,
    });

    const crossKind = await createRequest(app, member, {
      kind: 'server',
      projectId: project.id,
      title: 'Sai loại',
      mode: 'test',
      durationMinutes: 360,
      estimatedMinutes: 60,
    });
    expect(crossKind.statusCode).toBe(400);

    const badDuration = await createRequest(app, member, {
      kind: 'server',
      projectId: project.id,
      title: 'Sai thời lượng',
      mode: 'test',
      durationMinutes: 300,
    });
    expect(badDuration.statusCode).toBe(400);

    const extraField = await createRequest(app, member, {
      kind: 'qa',
      projectId: project.id,
      title: 'Việc hợp lệ',
      status: 'accepted',
    });
    expect(extraField.statusCode).toBe(400);
    expect(apiErrorSchema.parse(extraField.json()).error.code).toBe('VALIDATION_ERROR');
  });

  it('scopes lists by role, returns facets, searches without diacritics and filters mine/open', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const first = await createProject(app, admin, { name: 'Dự án Một', code: 'ONE1' });
    const second = await createProject(app, admin, { name: 'Dự án Hai', code: 'TWO2' });
    await addMember(app, admin, first.id, 'member@garena.vn', 'member');

    const member = await devLogin(app, 'member@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');

    expect(
      (
        await createRequest(app, member, {
          kind: 'qa',
          projectId: first.id,
          title: 'Kiểm thử thanh toán',
        })
      ).statusCode,
    ).toBe(201);
    expect(
      (
        await createRequest(app, qa, {
          kind: 'server',
          projectId: second.id,
          title: 'Server dự án hai',
          mode: 'test',
          durationMinutes: 360,
          priority: 'urgent',
        })
      ).statusCode,
    ).toBe(201);

    const globalForbidden = await call(app, member, 'GET', '/api/v1/requests');
    expect(globalForbidden.statusCode).toBe(403);

    const qaList = requestListResponseSchema.parse(
      (await call(app, qa, 'GET', '/api/v1/requests')).json(),
    );
    expect(qaList.total).toBe(2);
    expect(qaList.facets.byKind).toEqual({ qa: 1, server: 1 });
    expect(qaList.facets.byStatus.submitted).toBe(2);
    // Ưu tiên cao hơn đứng trước ở sort mặc định.
    expect(qaList.items[0]?.priority).toBe('urgent');

    const memberProjectList = requestListResponseSchema.parse(
      (await call(app, member, 'GET', `/api/v1/projects/${first.id}/requests`)).json(),
    );
    expect(memberProjectList.total).toBe(1);

    const otherProjectList = await call(
      app,
      member,
      'GET',
      `/api/v1/projects/${second.id}/requests`,
    );
    expect(otherProjectList.statusCode).toBe(404);

    const searched = requestListResponseSchema.parse(
      (await call(app, qa, 'GET', '/api/v1/requests?q=kiem%20thu')).json(),
    );
    expect(searched.total).toBe(1);
    expect(searched.items[0]?.title).toBe('Kiểm thử thanh toán');

    const mine = requestListResponseSchema.parse(
      (await call(app, member, 'GET', `/api/v1/projects/${first.id}/requests?mine=true`)).json(),
    );
    expect(mine.total).toBe(1);

    // QA là người tạo yêu cầu Server ở dự án hai nên "của tôi" có đúng 1 mục.
    const qaMine = requestListResponseSchema.parse(
      (await call(app, qa, 'GET', '/api/v1/requests?mine=true')).json(),
    );
    expect(qaMine.total).toBe(1);
    expect(qaMine.items[0]?.title).toBe('Server dự án hai');
    expect(qaMine.facets.byStatus.submitted).toBe(1);

    // Facet tôn trọng openOnly mặc định: hủy yêu cầu QA thì số ở tab giảm theo danh sách.
    const cancelTarget = memberProjectList.items[0];
    expect(cancelTarget).toBeTruthy();
    const cancelled = await call(
      app,
      member,
      'POST',
      `/api/v1/requests/${cancelTarget!.id}/cancel`,
      { expectedRevision: cancelTarget!.revision, reason: 'Không còn cần nữa' },
    );
    expect(cancelled.statusCode).toBe(200);
    const afterCancel = requestListResponseSchema.parse(
      (await call(app, qa, 'GET', '/api/v1/requests?openOnly=true')).json(),
    );
    expect(afterCancel.total).toBe(1);
    expect(afterCancel.facets.byKind).toEqual({ qa: 0, server: 1 });
    expect(afterCancel.facets.byStatus.cancelled).toBe(0);
  });

  it('enforces detail and history visibility and writes a created event', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Ba', code: 'THR3' });
    const other = await createProject(app, admin, { name: 'Dự án Bốn', code: 'FOU4' });
    await addMember(app, admin, project.id, 'member@garena.vn', 'member');

    const member = await devLogin(app, 'member@garena.vn');
    const created = await createRequest(app, member, {
      kind: 'qa',
      projectId: project.id,
      title: 'Yêu cầu cần xem',
    });
    expect(created.statusCode).toBe(201);
    const detail = requestDetailSchema.parse(created.json());

    const outsider = await devLogin(app, 'viewer@garena.vn');
    const hidden = await call(app, outsider, 'GET', `/api/v1/requests/${detail.id}`);
    expect(hidden.statusCode).toBe(404);

    const history = requestHistoryResponseSchema.parse(
      (await call(app, member, 'GET', `/api/v1/requests/${detail.id}/history`)).json(),
    );
    expect(history.total).toBe(1);
    expect(history.items[0]).toMatchObject({
      action: 'created',
      fromStatus: null,
      toStatus: 'submitted',
      actor: { email: 'member@garena.vn' },
    });
    expect(other.id).toBeTruthy();
  });

  it('viewer in the project cannot create, and archived projects hide requests except for Admin read', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Lưu trữ', code: 'ARC1' });
    await addMember(app, admin, project.id, 'member@garena.vn', 'manager');
    await addMember(app, admin, project.id, 'viewer@garena.vn', 'viewer');

    const manager = await devLogin(app, 'member@garena.vn');
    const viewer = await devLogin(app, 'viewer@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');

    const viewerCreate = await createRequest(app, viewer, {
      kind: 'qa',
      projectId: project.id,
      title: 'Viewer không tạo được',
    });
    expect(viewerCreate.statusCode).toBe(403);

    const created = await createRequest(app, manager, {
      kind: 'qa',
      projectId: project.id,
      title: 'Yêu cầu trước lưu trữ',
    });
    expect(created.statusCode).toBe(201);
    const requestId = requestDetailSchema.parse(created.json()).id;

    const archived = await call(app, admin, 'POST', `/api/v1/projects/${project.id}/archive`);
    expect(archived.statusCode).toBe(200);

    const memberDetail = await call(app, manager, 'GET', `/api/v1/requests/${requestId}`);
    expect(memberDetail.statusCode).toBe(404);

    const qaList = requestListResponseSchema.parse(
      (await call(app, qa, 'GET', '/api/v1/requests')).json(),
    );
    expect(qaList.total).toBe(0);

    const adminDetail = requestDetailSchema.parse(
      (await call(app, admin, 'GET', `/api/v1/requests/${requestId}`)).json(),
    );
    expect(adminDetail.project.status).toBe('archived');

    const adminCreateArchived = await createRequest(app, admin, {
      kind: 'qa',
      projectId: project.id,
      title: 'Không tạo trong archived',
    });
    expect(adminCreateArchived.statusCode).toBe(409);
    expect(apiErrorSchema.parse(adminCreateArchived.json()).error.code).toBe('PROJECT_ARCHIVED');
  });

  async function insertQaSessionFixture(
    ctx: TestAppContext,
    requestId: string,
    projectId: string,
    status: 'scheduled' | 'completed' | 'cancelled',
  ): Promise<string> {
    const [qaUser] = await ctx.connection.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, 'qa@garena.vn'))
      .limit(1);
    const [adminUser] = await ctx.connection.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, 'admin@garena.vn'))
      .limit(1);
    const id = randomUUID();
    const now = new Date();
    await ctx.connection.db.insert(qaSessions).values({
      id,
      requestId,
      projectId,
      assigneeId: qaUser?.id ?? '',
      startsAt: new Date('2027-01-05T02:00:00.000Z'),
      endsAt: new Date('2027-01-05T03:00:00.000Z'),
      status,
      note: null,
      createdBy: adminUser?.id ?? '',
      completedAt: status === 'completed' ? now : null,
      completedBy: status === 'completed' ? (qaUser?.id ?? null) : null,
      cancelledAt: status === 'cancelled' ? now : null,
      cancelledBy: status === 'cancelled' ? (adminUser?.id ?? null) : null,
      cancelReason: status === 'cancelled' ? 'Fixture hủy' : null,
      revision: 1,
      createdAt: now,
      updatedAt: now,
    });
    return id;
  }

  it('updates fields with revision bump, changed-field history and audit event', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Sửa', code: 'EDT1' });
    await addMember(app, admin, project.id, 'member@garena.vn', 'member');
    const member = await devLogin(app, 'member@garena.vn');

    const created = requestDetailSchema.parse(
      (
        await createRequest(app, member, {
          kind: 'qa',
          projectId: project.id,
          title: 'Tiêu đề cũ',
        })
      ).json(),
    );

    const updated = await call(app, member, 'PATCH', `/api/v1/requests/${created.id}`, {
      title: 'Tiêu đề mới',
      priority: 'high',
      expectedRevision: 1,
    });
    expect(updated.statusCode).toBe(200);
    const detail = requestDetailSchema.parse(updated.json());
    expect(detail).toMatchObject({ title: 'Tiêu đề mới', priority: 'high', revision: 2 });

    const history = requestHistoryResponseSchema.parse(
      (await call(app, member, 'GET', `/api/v1/requests/${created.id}/history`)).json(),
    );
    expect(history.items[0]).toMatchObject({
      action: 'updated',
      changedFields: ['title', 'priority'],
    });

    const stale = await call(app, member, 'PATCH', `/api/v1/requests/${created.id}`, {
      title: 'Ghi đè',
      expectedRevision: 1,
    });
    expect(stale.statusCode).toBe(409);
    const staleError = apiErrorSchema.parse(stale.json());
    expect(staleError.error.code).toBe('REQUEST_REVISION_CONFLICT');
    expect(staleError.error.details).toMatchObject({
      currentRevision: 2,
      currentStatus: 'submitted',
    });
  });

  it('accepts qa and server requests, rejects stale revision accept', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Tiếp', code: 'ACC1' });
    await addMember(app, admin, project.id, 'member@garena.vn', 'member');
    const member = await devLogin(app, 'member@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');

    const qaReq = requestDetailSchema.parse(
      (
        await createRequest(app, member, {
          kind: 'qa',
          projectId: project.id,
          title: 'Việc chờ tiếp nhận',
        })
      ).json(),
    );
    const accepted = await call(app, qa, 'POST', `/api/v1/requests/${qaReq.id}/accept`, {
      expectedRevision: 1,
    });
    expect(accepted.statusCode).toBe(200);
    expect(requestDetailSchema.parse(accepted.json())).toMatchObject({
      status: 'accepted',
      revision: 2,
      acceptedBy: { email: 'qa@garena.vn' },
    });

    const staleAccept = await call(app, qa, 'POST', `/api/v1/requests/${qaReq.id}/accept`, {
      expectedRevision: 1,
    });
    expect(staleAccept.statusCode).toBe(409);
    expect(apiErrorSchema.parse(staleAccept.json()).error.code).toBe('REQUEST_REVISION_CONFLICT');

    const freshAccept = await call(app, qa, 'POST', `/api/v1/requests/${qaReq.id}/accept`, {
      expectedRevision: 2,
    });
    expect(freshAccept.statusCode).toBe(409);
    expect(apiErrorSchema.parse(freshAccept.json()).error.code).toBe('REQUEST_STATE_CONFLICT');

    const serverReq = requestDetailSchema.parse(
      (
        await createRequest(app, member, {
          kind: 'server',
          projectId: project.id,
          title: 'Server chờ xếp hàng đợi',
          mode: 'test',
          durationMinutes: 360,
        })
      ).json(),
    );
    const serverAccept = await call(app, qa, 'POST', `/api/v1/requests/${serverReq.id}/accept`, {
      expectedRevision: 1,
    });
    expect(serverAccept.statusCode).toBe(200);
    expect(requestDetailSchema.parse(serverAccept.json())).toMatchObject({
      status: 'accepted',
      revision: 2,
    });
  });

  it('enforces edit permission by owner and status, and kind-specific fields', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Quyền sửa', code: 'PER1' });
    await addMember(app, admin, project.id, 'member@garena.vn', 'member');
    const member = await devLogin(app, 'member@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');

    const created = requestDetailSchema.parse(
      (
        await createRequest(app, member, {
          kind: 'qa',
          projectId: project.id,
          title: 'Việc của member',
        })
      ).json(),
    );

    // Viewer của dự án khác không sửa được (ẩn tồn tại).
    const outsider = await devLogin(app, 'viewer@garena.vn');
    const hiddenEdit = await call(app, outsider, 'PATCH', `/api/v1/requests/${created.id}`, {
      title: 'Lén sửa',
      expectedRevision: 1,
    });
    expect(hiddenEdit.statusCode).toBe(404);

    // Field server trên yêu cầu qa bị từ chối kèm fieldErrors.
    const wrongKind = await call(app, qa, 'PATCH', `/api/v1/requests/${created.id}`, {
      mode: 'test',
      expectedRevision: 1,
    });
    expect(wrongKind.statusCode).toBe(400);
    expect(apiErrorSchema.parse(wrongKind.json()).error.details).toMatchObject({
      fieldErrors: { mode: expect.any(Array) },
    });

    // QA tiếp nhận, member không còn sửa được dù là của mình.
    const accepted = await call(app, qa, 'POST', `/api/v1/requests/${created.id}/accept`, {
      expectedRevision: 1,
    });
    expect(accepted.statusCode).toBe(200);
    const memberEditAccepted = await call(app, member, 'PATCH', `/api/v1/requests/${created.id}`, {
      title: 'Sửa sau accept',
      expectedRevision: 2,
    });
    expect(memberEditAccepted.statusCode).toBe(403);
  });

  it('completes only with a completed session and no scheduled sessions', async () => {
    const ctx = await useApp();
    const { app } = ctx;
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Hoàn tất', code: 'CMP1' });
    await addMember(app, admin, project.id, 'member@garena.vn', 'member');
    const member = await devLogin(app, 'member@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');

    const created = requestDetailSchema.parse(
      (
        await createRequest(app, member, {
          kind: 'qa',
          projectId: project.id,
          title: 'Việc cần hoàn tất',
        })
      ).json(),
    );

    const blockedNoSession = await call(
      app,
      qa,
      'POST',
      `/api/v1/requests/${created.id}/complete`,
      {
        expectedRevision: 1,
      },
    );
    expect(blockedNoSession.statusCode).toBe(409);
    const blockedError = apiErrorSchema.parse(blockedNoSession.json());
    expect(blockedError.error.code).toBe('REQUEST_STATE_CONFLICT');

    const accepted = await call(app, qa, 'POST', `/api/v1/requests/${created.id}/accept`, {
      expectedRevision: 1,
    });
    expect(accepted.statusCode).toBe(200);

    const blockedAfterAccept = await call(
      app,
      qa,
      'POST',
      `/api/v1/requests/${created.id}/complete`,
      {
        expectedRevision: 2,
      },
    );
    expect(blockedAfterAccept.statusCode).toBe(409);
    expect(apiErrorSchema.parse(blockedAfterAccept.json()).error.code).toBe(
      'REQUEST_COMPLETION_INCOMPLETE',
    );
    expect(apiErrorSchema.parse(blockedAfterAccept.json()).error.details).toMatchObject({
      completedSessionCount: 0,
      scheduledSessionCount: 0,
    });

    const scheduledId = await insertQaSessionFixture(ctx, created.id, project.id, 'scheduled');
    await insertQaSessionFixture(ctx, created.id, project.id, 'completed');
    const blockedScheduled = await call(
      app,
      qa,
      'POST',
      `/api/v1/requests/${created.id}/complete`,
      {
        expectedRevision: 2,
      },
    );
    expect(blockedScheduled.statusCode).toBe(409);
    expect(apiErrorSchema.parse(blockedScheduled.json()).error.details).toMatchObject({
      completedSessionCount: 1,
      scheduledSessionCount: 1,
    });

    await ctx.connection.db
      .update(qaSessions)
      .set({ status: 'cancelled' })
      .where(eq(qaSessions.id, scheduledId));

    const completed = await call(app, qa, 'POST', `/api/v1/requests/${created.id}/complete`, {
      expectedRevision: 2,
    });
    expect(completed.statusCode).toBe(200);
    expect(requestDetailSchema.parse(completed.json())).toMatchObject({
      status: 'completed',
      revision: 3,
      completedBy: { email: 'qa@garena.vn' },
    });
  });

  it('cancels with reason, blocks cancel after a completed session, and rejects edits after cancel', async () => {
    const ctx = await useApp();
    const { app } = ctx;
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Hủy', code: 'CAN1' });
    await addMember(app, admin, project.id, 'member@garena.vn', 'member');
    const member = await devLogin(app, 'member@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');

    const first = requestDetailSchema.parse(
      (
        await createRequest(app, member, {
          kind: 'qa',
          projectId: project.id,
          title: 'Việc sẽ hủy',
        })
      ).json(),
    );
    const cancelled = await call(app, member, 'POST', `/api/v1/requests/${first.id}/cancel`, {
      expectedRevision: 1,
      reason: 'Không còn cần nữa',
    });
    expect(cancelled.statusCode).toBe(200);
    expect(requestDetailSchema.parse(cancelled.json())).toMatchObject({
      status: 'cancelled',
      cancelReason: 'Không còn cần nữa',
    });

    const history = requestHistoryResponseSchema.parse(
      (await call(app, member, 'GET', `/api/v1/requests/${first.id}/history`)).json(),
    );
    expect(history.items[0]).toMatchObject({ action: 'cancelled', reason: 'Không còn cần nữa' });

    const editCancelled = await call(app, qa, 'PATCH', `/api/v1/requests/${first.id}`, {
      title: 'Sửa sau hủy',
      expectedRevision: 2,
    });
    expect(editCancelled.statusCode).toBe(409);
    expect(apiErrorSchema.parse(editCancelled.json()).error.code).toBe('REQUEST_STATE_CONFLICT');

    const second = requestDetailSchema.parse(
      (
        await createRequest(app, member, {
          kind: 'qa',
          projectId: project.id,
          title: 'Việc không hủy được',
        })
      ).json(),
    );
    const accepted = await call(app, qa, 'POST', `/api/v1/requests/${second.id}/accept`, {
      expectedRevision: 1,
    });
    expect(accepted.statusCode).toBe(200);
    await insertQaSessionFixture(ctx, second.id, project.id, 'completed');

    const blockedCancel = await call(app, qa, 'POST', `/api/v1/requests/${second.id}/cancel`, {
      expectedRevision: 2,
      reason: 'Muốn hủy',
    });
    expect(blockedCancel.statusCode).toBe(409);
    expect(apiErrorSchema.parse(blockedCancel.json()).error.code).toBe('REQUEST_CANCEL_BLOCKED');
  });

  it('blocks mutations on archived projects even for Admin', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const project = await createProject(app, admin, { name: 'Dự án Khóa sửa', code: 'ARC2' });
    await addMember(app, admin, project.id, 'member@garena.vn', 'manager');
    const manager = await devLogin(app, 'member@garena.vn');

    const created = requestDetailSchema.parse(
      (
        await createRequest(app, manager, {
          kind: 'qa',
          projectId: project.id,
          title: 'Việc trong dự án sắp lưu trữ',
        })
      ).json(),
    );
    const archived = await call(app, admin, 'POST', `/api/v1/projects/${project.id}/archive`);
    expect(archived.statusCode).toBe(200);

    const adminEdit = await call(app, admin, 'PATCH', `/api/v1/requests/${created.id}`, {
      title: 'Sửa trong archived',
      expectedRevision: 1,
    });
    expect(adminEdit.statusCode).toBe(409);
    expect(apiErrorSchema.parse(adminEdit.json()).error.code).toBe('PROJECT_ARCHIVED');
  });
});
