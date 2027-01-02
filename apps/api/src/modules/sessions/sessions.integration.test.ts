import { qaSessionSchema, scheduleResponseSchema } from '@aether/contracts';
import { describe, expect, it } from 'vitest';
import { createTestApp, devLogin, hasTestDb, type TestAppContext } from '../../test/support.js';

const APP_ORIGIN = 'http://localhost:3000';
type Method = 'GET' | 'POST' | 'PATCH';

let keyCounter = 0;
function idemKey(): string {
  keyCounter += 1;
  return `session-test-key-${keyCounter}`;
}

/** Thời điểm theo giờ Việt Nam cho một ngày cách hiện tại `daysAhead` ngày. */
function vnTime(daysAhead: number, hourVN: number, minuteVN = 0): Date {
  const base = new Date(Date.now() + daysAhead * 86_400_000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(base);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return new Date(Date.UTC(get('year'), get('month') - 1, get('day'), hourVN - 7, minuteVN));
}

describe.skipIf(!hasTestDb)('qa sessions API integration', () => {
  let ctx: TestAppContext | null = null;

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
    return payload === undefined
      ? app.inject({ method, url, headers, cookies })
      : app.inject({ method, url, headers, cookies, payload });
  }

  async function createProject(
    app: TestAppContext['app'],
    token: string,
    body: { name: string; code: string },
  ): Promise<string> {
    const response = await call(app, token, 'POST', '/api/v1/projects', body);
    expect(response.statusCode).toBe(201);
    return (response.json() as { id: string }).id;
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

  async function findUserIdByEmail(
    app: TestAppContext['app'],
    token: string,
    email: string,
  ): Promise<string> {
    const response = await call(app, token, 'GET', '/api/v1/admin/users?page=1&pageSize=20');
    expect(response.statusCode).toBe(200);
    const items = (response.json() as { items: { id: string; email: string }[] }).items;
    const found = items.find((item) => item.email === email);
    if (!found) throw new Error(`Không tìm thấy user ${email}`);
    return found.id;
  }

  async function createAcceptedQaRequest(
    app: TestAppContext['app'],
    memberToken: string,
    qaToken: string,
    projectId: string,
  ): Promise<{ id: string; revision: number }> {
    const created = await call(app, memberToken, 'POST', '/api/v1/requests', {
      kind: 'qa',
      projectId,
      title: 'Kiểm thử thanh toán',
      estimatedMinutes: 120,
    });
    expect(created.statusCode).toBe(201);
    const detail = created.json() as { id: string; revision: number };
    const accepted = await call(app, qaToken, 'POST', `/api/v1/requests/${detail.id}/accept`, {
      expectedRevision: detail.revision,
    });
    expect(accepted.statusCode).toBe(200);
    return accepted.json() as { id: string; revision: number };
  }

  function sessionPayload(assigneeId: string, daysAhead = 2) {
    return {
      assigneeId,
      startsAt: vnTime(daysAhead, 9).toISOString(),
      endsAt: vnTime(daysAhead, 11).toISOString(),
      note: 'Phiên mẫu',
      idempotencyKey: idemKey(),
    };
  }

  it('creates, lists and completes a session, then the request can complete', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');
    const member = await devLogin(app, 'member@garena.vn');
    const qaUserId = await findUserIdByEmail(app, admin, 'qa@garena.vn');
    const projectId = await createProject(app, admin, { name: 'Dự án Một', code: 'ONE1' });
    await addMember(app, admin, projectId, 'member@garena.vn', 'member');
    const request = await createAcceptedQaRequest(app, member, qa, projectId);

    const created = await call(
      app,
      qa,
      'POST',
      `/api/v1/requests/${request.id}/sessions`,
      sessionPayload(qaUserId),
    );
    expect(created.statusCode).toBe(201);
    const session = qaSessionSchema.parse(created.json());
    expect(session.status).toBe('scheduled');
    expect(session.assignee.id).toBe(qaUserId);

    const listed = await call(app, member, 'GET', `/api/v1/requests/${request.id}/sessions`);
    expect(listed.statusCode).toBe(200);
    expect((listed.json() as { items: unknown[] }).items).toHaveLength(1);

    const completed = await call(app, qa, 'POST', `/api/v1/qa-sessions/${session.id}/complete`, {
      expectedRevision: session.revision,
    });
    expect(completed.statusCode).toBe(200);
    expect(qaSessionSchema.parse(completed.json()).status).toBe('completed');

    const requestDetail = await call(app, qa, 'GET', `/api/v1/requests/${request.id}`);
    const done = await call(app, qa, 'POST', `/api/v1/requests/${request.id}/complete`, {
      expectedRevision: (requestDetail.json() as { revision: number }).revision,
    });
    expect(done.statusCode).toBe(200);
  });

  it('rejects invalid times, ineligible assignees, unaccepted requests and non-managers', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');
    const member = await devLogin(app, 'member@garena.vn');
    const qaUserId = await findUserIdByEmail(app, admin, 'qa@garena.vn');
    const memberUserId = await findUserIdByEmail(app, admin, 'member@garena.vn');
    const projectId = await createProject(app, admin, { name: 'Dự án Một', code: 'ONE1' });
    await addMember(app, admin, projectId, 'member@garena.vn', 'member');

    // Yêu cầu còn submitted: chưa xếp phiên được.
    const submittedRes = await call(app, member, 'POST', '/api/v1/requests', {
      kind: 'qa',
      projectId,
      title: 'Yêu cầu chưa tiếp nhận',
    });
    const submitted = submittedRes.json() as { id: string };
    const notAccepted = await call(
      app,
      qa,
      'POST',
      `/api/v1/requests/${submitted.id}/sessions`,
      sessionPayload(qaUserId),
    );
    expect(notAccepted.statusCode).toBe(409);
    expect((notAccepted.json() as { error: { code: string } }).error.code).toBe(
      'REQUEST_NOT_ACCEPTED',
    );

    const request = await createAcceptedQaRequest(app, member, qa, projectId);

    // Qua khứ.
    const past = sessionPayload(qaUserId);
    past.startsAt = new Date(Date.now() - 7_200_000).toISOString();
    past.endsAt = new Date(Date.now() - 3_600_000).toISOString();
    expect(
      (await call(app, qa, 'POST', `/api/v1/requests/${request.id}/sessions`, past)).statusCode,
    ).toBe(400);

    // Sai bước 15 phút.
    const offStep = sessionPayload(qaUserId);
    offStep.startsAt = vnTime(3, 9, 10).toISOString();
    expect(
      (await call(app, qa, 'POST', `/api/v1/requests/${request.id}/sessions`, offStep)).statusCode,
    ).toBe(400);

    // Vắt qua nửa đêm giờ Việt Nam.
    const crossMidnight = sessionPayload(qaUserId);
    crossMidnight.startsAt = vnTime(4, 23).toISOString();
    crossMidnight.endsAt = vnTime(5, 1).toISOString();
    expect(
      (await call(app, qa, 'POST', `/api/v1/requests/${request.id}/sessions`, crossMidnight))
        .statusCode,
    ).toBe(400);

    // Người phụ trách là thành viên thường: không đủ điều kiện.
    const wrongAssignee = await call(
      app,
      qa,
      'POST',
      `/api/v1/requests/${request.id}/sessions`,
      sessionPayload(memberUserId),
    );
    expect(wrongAssignee.statusCode).toBe(400);
    expect((wrongAssignee.json() as { error: { code: string } }).error.code).toBe(
      'QA_ASSIGNEE_INVALID',
    );

    // Thành viên không có schedule:manage.
    const forbidden = await call(
      app,
      member,
      'POST',
      `/api/v1/requests/${request.id}/sessions`,
      sessionPayload(qaUserId),
    );
    expect(forbidden.statusCode).toBe(403);
  });

  it('idempotency replay returns the same session, reused key with different payload conflicts', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');
    const member = await devLogin(app, 'member@garena.vn');
    const qaUserId = await findUserIdByEmail(app, admin, 'qa@garena.vn');
    const projectId = await createProject(app, admin, { name: 'Dự án Một', code: 'ONE1' });
    await addMember(app, admin, projectId, 'member@garena.vn', 'member');
    const request = await createAcceptedQaRequest(app, member, qa, projectId);

    const payload = sessionPayload(qaUserId);
    const first = await call(app, qa, 'POST', `/api/v1/requests/${request.id}/sessions`, payload);
    expect(first.statusCode).toBe(201);
    const replay = await call(app, qa, 'POST', `/api/v1/requests/${request.id}/sessions`, payload);
    expect(replay.statusCode).toBe(201);
    expect((replay.json() as { id: string }).id).toBe((first.json() as { id: string }).id);

    const changed = { ...payload, note: 'Nội dung khác' };
    const conflict = await call(
      app,
      qa,
      'POST',
      `/api/v1/requests/${request.id}/sessions`,
      changed,
    );
    expect(conflict.statusCode).toBe(409);
    expect((conflict.json() as { error: { code: string } }).error.code).toBe(
      'IDEMPOTENCY_KEY_REUSED',
    );
  });

  it('concurrent overlapping creates for the same assignee: exactly one wins', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');
    const member = await devLogin(app, 'member@garena.vn');
    const qaUserId = await findUserIdByEmail(app, admin, 'qa@garena.vn');
    const projectId = await createProject(app, admin, { name: 'Dự án Một', code: 'ONE1' });
    await addMember(app, admin, projectId, 'member@garena.vn', 'member');
    const first = await createAcceptedQaRequest(app, member, qa, projectId);
    const second = await createAcceptedQaRequest(app, member, qa, projectId);

    const payloadA = sessionPayload(qaUserId);
    const payloadB = sessionPayload(qaUserId);
    const [a, b] = await Promise.all([
      call(app, qa, 'POST', `/api/v1/requests/${first.id}/sessions`, payloadA),
      call(app, qa, 'POST', `/api/v1/requests/${second.id}/sessions`, payloadB),
    ]);
    const codes = [a.statusCode, b.statusCode].sort();
    expect(codes).toEqual([201, 409]);
    const loser = a.statusCode === 409 ? a : b;
    expect((loser.json() as { error: { code: string } }).error.code).toBe('QA_SESSION_OVERLAP');
  });

  it('patch reschedules with revision checks, note edit on completed session works, cancel works', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');
    const member = await devLogin(app, 'member@garena.vn');
    const qaUserId = await findUserIdByEmail(app, admin, 'qa@garena.vn');
    const projectId = await createProject(app, admin, { name: 'Dự án Một', code: 'ONE1' });
    await addMember(app, admin, projectId, 'member@garena.vn', 'member');
    const request = await createAcceptedQaRequest(app, member, qa, projectId);

    const created = await call(
      app,
      qa,
      'POST',
      `/api/v1/requests/${request.id}/sessions`,
      sessionPayload(qaUserId),
    );
    const session = qaSessionSchema.parse(created.json());

    const stale = await call(app, qa, 'PATCH', `/api/v1/qa-sessions/${session.id}`, {
      expectedRevision: session.revision + 5,
      note: 'Sửa ghi chú',
    });
    expect(stale.statusCode).toBe(409);
    expect((stale.json() as { error: { code: string } }).error.code).toBe(
      'QA_SESSION_REVISION_CONFLICT',
    );

    const moved = await call(app, qa, 'PATCH', `/api/v1/qa-sessions/${session.id}`, {
      expectedRevision: session.revision,
      startsAt: vnTime(4, 13).toISOString(),
      endsAt: vnTime(4, 15).toISOString(),
    });
    expect(moved.statusCode).toBe(200);
    const movedSession = qaSessionSchema.parse(moved.json());
    expect(movedSession.revision).toBe(session.revision + 1);

    const completed = await call(app, qa, 'POST', `/api/v1/qa-sessions/${session.id}/complete`, {
      expectedRevision: movedSession.revision,
    });
    expect(completed.statusCode).toBe(200);

    // Đã hoàn tất: đổi lịch bị chặn, sửa ghi chú vẫn được.
    const rescheduleDone = await call(app, qa, 'PATCH', `/api/v1/qa-sessions/${session.id}`, {
      expectedRevision: movedSession.revision + 1,
      startsAt: vnTime(5, 9).toISOString(),
    });
    expect(rescheduleDone.statusCode).toBe(409);
    const noteEdit = await call(app, qa, 'PATCH', `/api/v1/qa-sessions/${session.id}`, {
      expectedRevision: movedSession.revision + 1,
      note: 'Ghi chú sau hoàn tất',
    });
    expect(noteEdit.statusCode).toBe(200);
  });

  it('cancelling a request cascades to its scheduled sessions', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');
    const member = await devLogin(app, 'member@garena.vn');
    const qaUserId = await findUserIdByEmail(app, admin, 'qa@garena.vn');
    const projectId = await createProject(app, admin, { name: 'Dự án Một', code: 'ONE1' });
    await addMember(app, admin, projectId, 'member@garena.vn', 'manager');
    const request = await createAcceptedQaRequest(app, member, qa, projectId);

    const created = await call(
      app,
      qa,
      'POST',
      `/api/v1/requests/${request.id}/sessions`,
      sessionPayload(qaUserId),
    );
    expect(created.statusCode).toBe(201);

    const detail = await call(app, qa, 'GET', `/api/v1/requests/${request.id}`);
    const cancelled = await call(app, qa, 'POST', `/api/v1/requests/${request.id}/cancel`, {
      expectedRevision: (detail.json() as { revision: number }).revision,
      reason: 'Không còn cần nữa',
    });
    expect(cancelled.statusCode).toBe(200);

    const sessions = await call(app, qa, 'GET', `/api/v1/requests/${request.id}/sessions`);
    const items = (sessions.json() as { items: { status: string }[] }).items;
    expect(items).toHaveLength(1);
    expect(items[0]?.status).toBe('cancelled');
  });

  it('schedule is scoped by project membership and rejects oversized ranges', async () => {
    const { app } = await useApp();
    const admin = await devLogin(app, 'admin@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');
    const member = await devLogin(app, 'member@garena.vn');
    const qaUserId = await findUserIdByEmail(app, admin, 'qa@garena.vn');
    const projectId = await createProject(app, admin, { name: 'Dự án Một', code: 'ONE1' });
    const otherProjectId = await createProject(app, admin, { name: 'Dự án Hai', code: 'TWO2' });
    await addMember(app, admin, projectId, 'member@garena.vn', 'member');
    const request = await createAcceptedQaRequest(app, member, qa, projectId);
    const created = await call(
      app,
      qa,
      'POST',
      `/api/v1/requests/${request.id}/sessions`,
      sessionPayload(qaUserId),
    );
    expect(created.statusCode).toBe(201);

    const from = vnTime(0, 0).toISOString();
    const to = vnTime(7, 0).toISOString();
    const memberSchedule = await call(
      app,
      member,
      'GET',
      `/api/v1/schedule?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    );
    expect(memberSchedule.statusCode).toBe(200);
    const parsed = scheduleResponseSchema.parse(memberSchedule.json());
    expect(parsed.items.some((item) => item.requestId === request.id)).toBe(true);

    const outside = await call(
      app,
      member,
      'GET',
      `/api/v1/schedule?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&projectId=${otherProjectId}`,
    );
    expect(outside.statusCode).toBe(404);

    const tooWide = await call(
      app,
      qa,
      'GET',
      `/api/v1/schedule?from=${encodeURIComponent(vnTime(0, 0).toISOString())}&to=${encodeURIComponent(vnTime(120, 0).toISOString())}`,
    );
    expect(tooWide.statusCode).toBe(400);
  });
});
