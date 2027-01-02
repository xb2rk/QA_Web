import { apiErrorSchema, notificationListResponseSchema } from '@aether/contracts';
import { describe, expect, it } from 'vitest';
import { createTestApp, devLogin, hasTestDb, type TestAppContext } from '../../test/support.js';

const APP_ORIGIN = 'http://localhost:3000';
type Method = 'GET' | 'POST' | 'PATCH';

let keyCounter = 0;
function idemKey(): string {
  keyCounter += 1;
  return `notification-test-key-${keyCounter}`;
}

function vnTime(daysAhead: number, hourVN: number): Date {
  const base = new Date(Date.now() + daysAhead * 86_400_000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(base);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return new Date(Date.UTC(get('year'), get('month') - 1, get('day'), hourVN - 7, 0));
}

describe.skipIf(!hasTestDb)('notifications API integration', () => {
  let ctx: TestAppContext | null = null;

  async function useApp(): Promise<TestAppContext> {
    ctx = await createTestApp({ envOverrides: { SESSION_TTL_HOURS: '24' } });
    return ctx;
  }

  async function call(
    app: TestAppContext['app'],
    token: string,
    method: Method,
    url: string,
    payload?: object,
  ) {
    const headers = { origin: APP_ORIGIN };
    const cookies = { qa_session: token };
    return payload === undefined
      ? app.inject({ method, url, headers, cookies })
      : app.inject({ method, url, headers, cookies, payload });
  }

  async function listFor(app: TestAppContext['app'], token: string) {
    const response = await call(app, token, 'GET', '/api/v1/notifications');
    expect(response.statusCode).toBe(200);
    return notificationListResponseSchema.parse(response.json());
  }

  async function myUserId(app: TestAppContext['app'], token: string): Promise<string> {
    const response = await call(app, token, 'GET', '/api/v1/me');
    return (response.json() as { user: { id: string } }).user.id;
  }

  it('notifies acceptors of a new request, the requester on accept, and isolates read state', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');
    const member = await devLogin(app, 'member@garena.vn');

    const projectRes = await call(app, admin, 'POST', '/api/v1/projects', {
      name: 'Dự án Thông báo',
      code: 'NTF1',
    });
    expect(projectRes.statusCode).toBe(201);
    const projectId = (projectRes.json() as { id: string }).id;
    await call(app, admin, 'POST', `/api/v1/projects/${projectId}/members`, {
      email: 'member@garena.vn',
      role: 'member',
    });

    const created = await call(app, member, 'POST', '/api/v1/requests', {
      kind: 'qa',
      projectId,
      title: 'Thông báo khi tạo',
      estimatedMinutes: 60,
    });
    expect(created.statusCode).toBe(201);
    const requestId = (created.json() as { id: string }).id;

    // QA và Admin nhận yêu cầu mới; người tạo không tự nhận.
    const qaList = await listFor(app, qa);
    expect(qaList.unreadCount).toBeGreaterThanOrEqual(1);
    expect(
      qaList.items.some((item) => item.kind === 'request_created' && item.targetId === requestId),
    ).toBe(true);
    const adminList = await listFor(app, admin);
    expect(adminList.items.some((item) => item.kind === 'request_created')).toBe(true);
    const memberList = await listFor(app, member);
    expect(memberList.items.some((item) => item.kind === 'request_created')).toBe(false);

    const accepted = await call(app, qa, 'POST', `/api/v1/requests/${requestId}/accept`, {
      expectedRevision: 1,
    });
    expect(accepted.statusCode).toBe(200);
    const afterAccept = await listFor(app, member);
    expect(afterAccept.items.some((item) => item.kind === 'request_accepted')).toBe(true);

    // Đánh dấu một thông báo: người khác không đánh dấu được thay.
    const target = afterAccept.items.find((item) => item.kind === 'request_accepted')!;
    const foreign = await call(app, qa, 'POST', `/api/v1/notifications/${target.id}/read`, {});
    expect(foreign.statusCode).toBe(404);
    expect(apiErrorSchema.parse(foreign.json()).error.code).toBe('NOT_FOUND');

    const read = await call(app, member, 'POST', `/api/v1/notifications/${target.id}/read`, {});
    expect(read.statusCode).toBe(200);
    const afterRead = await listFor(app, member);
    expect(afterRead.items.find((item) => item.id === target.id)?.readAt).not.toBeNull();
    expect(afterRead.unreadCount).toBe(afterAccept.unreadCount - 1);

    // Đánh dấu lại vẫn thành công (trạng thái đích đã đạt).
    const readAgain = await call(
      app,
      member,
      'POST',
      `/api/v1/notifications/${target.id}/read`,
      {},
    );
    expect(readAgain.statusCode).toBe(200);

    const readAll = await call(app, member, 'POST', '/api/v1/notifications/read-all', {});
    expect(readAll.statusCode).toBe(200);
    expect((await listFor(app, member)).unreadCount).toBe(0);

    // Chưa đăng nhập thì 401.
    const anonymous = await app.inject({ method: 'GET', url: '/api/v1/notifications' });
    expect(anonymous.statusCode).toBe(401);
  });

  it('notifies the assignee when a QA session is assigned by someone else', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');
    const member = await devLogin(app, 'member@garena.vn');

    const projectRes = await call(app, admin, 'POST', '/api/v1/projects', {
      name: 'Dự án Phiên báo',
      code: 'NTF2',
    });
    const projectId = (projectRes.json() as { id: string }).id;
    await call(app, admin, 'POST', `/api/v1/projects/${projectId}/members`, {
      email: 'member@garena.vn',
      role: 'member',
    });
    const created = await call(app, member, 'POST', '/api/v1/requests', {
      kind: 'qa',
      projectId,
      title: 'Phiên cần thông báo',
      estimatedMinutes: 120,
    });
    const requestId = (created.json() as { id: string }).id;
    await call(app, qa, 'POST', `/api/v1/requests/${requestId}/accept`, { expectedRevision: 1 });

    const qaUserId = await myUserId(app, qa);
    const before = await listFor(app, qa);
    const sessionRes = await call(app, admin, 'POST', `/api/v1/requests/${requestId}/sessions`, {
      assigneeId: qaUserId,
      startsAt: vnTime(2, 9).toISOString(),
      endsAt: vnTime(2, 11).toISOString(),
      idempotencyKey: idemKey(),
    });
    expect(sessionRes.statusCode).toBe(201);

    const after = await listFor(app, qa);
    expect(after.unreadCount).toBe(before.unreadCount + 1);
    expect(
      after.items.some((item) => item.kind === 'session_assigned' && item.targetId === requestId),
    ).toBe(true);
  });
});
