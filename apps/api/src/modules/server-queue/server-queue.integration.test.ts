import { apiErrorSchema, serverRunPublicSchema, serverRunSchema } from '@aether/contracts';
import { notifications } from '@aether/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { createTestApp, devLogin, hasTestDb, type TestAppContext } from '../../test/support.js';

const APP_ORIGIN = 'http://localhost:3000';
type Method = 'GET' | 'POST' | 'PATCH';

let titleCounter = 0;
function serverTitle(): string {
  titleCounter += 1;
  return `Perf lượt ${titleCounter}`;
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

interface RunJson {
  id: string;
  requestId: string;
  status: string;
  queuePosition: number | null;
  plannedLane: number | null;
  plannedStartAt: string | null;
  plannedEndAt: string | null;
  revision: number;
  mode: string;
  durationMinutes: number;
}

describe.skipIf(!hasTestDb)('server queue API integration', () => {
  let ctx: TestAppContext | null = null;

  async function useApp(now?: () => Date): Promise<TestAppContext> {
    ctx = await createTestApp({
      ...(now ? { now } : {}),
      envOverrides: { SESSION_TTL_HOURS: '24' },
    });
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

  async function createServerRequest(
    app: TestAppContext['app'],
    memberToken: string,
    projectId: string,
    durationMinutes = 30,
  ): Promise<{ id: string; revision: number }> {
    const created = await call(app, memberToken, 'POST', '/api/v1/requests', {
      kind: 'server',
      projectId,
      title: serverTitle(),
      mode: 'draft',
      durationMinutes,
    });
    expect(created.statusCode).toBe(201);
    return created.json() as { id: string; revision: number };
  }

  async function acceptServer(
    app: TestAppContext['app'],
    qaToken: string,
    requestId: string,
  ): Promise<void> {
    const accepted = await call(app, qaToken, 'POST', `/api/v1/requests/${requestId}/accept`, {
      expectedRevision: 1,
    });
    expect(accepted.statusCode).toBe(200);
  }

  async function queueRuns(
    app: TestAppContext['app'],
    token: string,
  ): Promise<{ queueVersion: number; runs: RunJson[] }> {
    const from = vnTime(-1, 0).toISOString();
    const to = vnTime(5, 0).toISOString();
    const response = await call(app, token, 'GET', `/api/v1/server-queue?from=${from}&to=${to}`);
    expect(response.statusCode).toBe(200);
    return response.json() as { queueVersion: number; runs: RunJson[] };
  }

  async function findRun(
    app: TestAppContext['app'],
    token: string,
    requestId: string,
  ): Promise<RunJson> {
    const { runs } = await queueRuns(app, token);
    const found = runs.find((run) => run.requestId === requestId);
    if (!found) throw new Error(`Không thấy lượt của yêu cầu ${requestId}`);
    return found;
  }

  async function setupProject(code: string) {
    const { app } = ctx!;
    const admin = await devLogin(app, 'admin@garena.vn');
    const projectId = await createProject(app, admin, { name: `Dự án ${code}`, code });
    await addMember(app, admin, projectId, 'member@garena.vn', 'member');
    const member = await devLogin(app, 'member@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');
    return { app, admin, member, qa, projectId };
  }

  it('accept creates a scheduled run; queue fields are redacted without server_queue:read', async () => {
    await useApp();
    const { app, member, qa, projectId } = await setupProject('SQ1');
    const request = await createServerRequest(app, member, projectId, 60);
    await acceptServer(app, qa, request.id);

    const run = await findRun(app, qa, request.id);
    expect(run.status).toBe('scheduled');
    expect(run.queuePosition).toBe(1);
    expect(run.plannedLane).toBeGreaterThan(0);
    expect(run.mode).toBe('draft');

    const fullDetail = await call(app, qa, 'GET', `/api/v1/server-runs/${run.id}`);
    expect(fullDetail.statusCode).toBe(200);
    expect(serverRunSchema.parse(fullDetail.json()).plannedLane).not.toBeNull();

    // Thành viên dự án đọc được lượt qua phạm vi yêu cầu nhưng không thấy trường hàng đợi.
    const memberDetail = await call(app, member, 'GET', `/api/v1/server-runs/${run.id}`);
    expect(memberDetail.statusCode).toBe(200);
    const publicRun = serverRunPublicSchema.parse(memberDetail.json());
    expect(publicRun).not.toHaveProperty('queuePosition');
    expect(publicRun).not.toHaveProperty('plannedLane');

    const memberQueue = await call(
      app,
      member,
      'GET',
      `/api/v1/server-queue?from=${vnTime(-1, 0).toISOString()}&to=${vnTime(2, 0).toISOString()}`,
    );
    expect(memberQueue.statusCode).toBe(403);

    const outsider = await devLogin(app, 'viewer@garena.vn');
    const outsiderDetail = await call(app, outsider, 'GET', `/api/v1/server-runs/${run.id}`);
    expect(outsiderDetail.statusCode).toBe(404);
    expect(apiErrorSchema.parse(outsiderDetail.json()).error.code).toBe('SERVER_RUN_NOT_FOUND');
  });

  it('20 concurrent accepts produce no same-lane overlap and unique positions', async () => {
    await useApp();
    const { app, member, qa, projectId } = await setupProject('SQ2');
    const requests = await Promise.all(
      Array.from({ length: 20 }, () => createServerRequest(app, member, projectId, 30)),
    );
    const accepts = await Promise.all(
      requests.map((request) =>
        call(app, qa, 'POST', `/api/v1/requests/${request.id}/accept`, { expectedRevision: 1 }),
      ),
    );
    for (const response of accepts) expect(response.statusCode).toBe(200);

    const { runs } = await queueRuns(app, qa);
    expect(runs).toHaveLength(20);
    const positions = runs.map((run) => run.queuePosition).sort((a, b) => Number(a) - Number(b));
    expect(positions).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    for (const lane of [1, 2]) {
      const laneRuns = runs
        .filter((run) => run.plannedLane === lane && run.plannedStartAt && run.plannedEndAt)
        .sort((a, b) => String(a.plannedStartAt).localeCompare(String(b.plannedStartAt)));
      for (let i = 1; i < laneRuns.length; i += 1) {
        const previousEnd = new Date(laneRuns[i - 1]!.plannedEndAt!).getTime();
        const start = new Date(laneRuns[i]!.plannedStartAt!).getTime();
        expect(start - previousEnd).toBeGreaterThanOrEqual(15 * 60_000);
      }
    }
  });

  it('reorder preview does not write; confirm bumps version once and stale version conflicts', async () => {
    await useApp();
    const { app, member, qa, projectId } = await setupProject('SQ3');
    const ids: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      const request = await createServerRequest(app, member, projectId, 60);
      await acceptServer(app, qa, request.id);
      ids.push((await findRun(app, qa, request.id)).id);
    }
    const before = await queueRuns(app, qa);
    const reversed = [...ids].reverse();

    const preview = await call(app, qa, 'POST', '/api/v1/server-queue/reorder/preview', {
      orderedRunIds: reversed,
    });
    expect(preview.statusCode).toBe(200);
    const previewBody = preview.json() as { baseVersion: number; resultVersion: number };
    expect(previewBody.baseVersion).toBe(before.queueVersion);
    expect(previewBody.resultVersion).toBe(before.queueVersion + 1);

    const afterPreview = await queueRuns(app, qa);
    expect(afterPreview.queueVersion).toBe(before.queueVersion);

    const invalid = await call(app, qa, 'POST', '/api/v1/server-queue/reorder/preview', {
      orderedRunIds: ids.slice(0, 2),
    });
    expect(invalid.statusCode).toBe(400);
    expect(apiErrorSchema.parse(invalid.json()).error.code).toBe('QUEUE_ORDER_INVALID');

    const confirmed = await call(app, qa, 'POST', '/api/v1/server-queue/reorder', {
      orderedRunIds: reversed,
      expectedQueueVersion: before.queueVersion,
      reason: 'Đổi ưu tiên kiểm thử',
    });
    expect(confirmed.statusCode).toBe(200);
    expect((confirmed.json() as { resultVersion: number }).resultVersion).toBe(
      before.queueVersion + 1,
    );

    const afterConfirm = await queueRuns(app, qa);
    const positionOf = (runId: string) =>
      afterConfirm.runs.find((run) => run.id === runId)?.queuePosition;
    expect(positionOf(reversed[0]!)).toBe(1);
    expect(positionOf(reversed[2]!)).toBe(3);

    const stale = await call(app, qa, 'POST', '/api/v1/server-queue/reorder', {
      orderedRunIds: reversed,
      expectedQueueVersion: before.queueVersion,
      reason: 'Đổi lại lần nữa',
    });
    expect(stale.statusCode).toBe(409);
    expect(apiErrorSchema.parse(stale.json()).error.code).toBe('SERVER_QUEUE_VERSION_CHANGED');
  });

  it('two concurrent confirms with the same version: exactly one wins, order is not mixed', async () => {
    await useApp();
    const { app, member, qa, projectId } = await setupProject('SQ9');
    const ids: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      const request = await createServerRequest(app, member, projectId, 60);
      await acceptServer(app, qa, request.id);
      ids.push((await findRun(app, qa, request.id)).id);
    }
    const { queueVersion } = await queueRuns(app, qa);
    const reversed = [...ids].reverse();
    const [first, second] = await Promise.all([
      call(app, qa, 'POST', '/api/v1/server-queue/reorder', {
        orderedRunIds: reversed,
        expectedQueueVersion: queueVersion,
        reason: 'Đua thứ tự một',
      }),
      call(app, qa, 'POST', '/api/v1/server-queue/reorder', {
        orderedRunIds: ids,
        expectedQueueVersion: queueVersion,
        reason: 'Đua thứ tự hai',
      }),
    ]);
    const statuses = [first.statusCode, second.statusCode].sort();
    expect(statuses).toEqual([200, 409]);
    const loser = first.statusCode === 409 ? first : second;
    expect(apiErrorSchema.parse(loser.json()).error.code).toBe('SERVER_QUEUE_VERSION_CHANGED');

    const winnerOrder = first.statusCode === 200 ? reversed : ids;
    const after = await queueRuns(app, qa);
    expect(after.queueVersion).toBe(queueVersion + 1);
    expect(
      after.runs
        .filter((run) => run.queuePosition !== null)
        .sort((a, b) => Number(a.queuePosition) - Number(b.queuePosition))
        .map((run) => run.id),
    ).toEqual(winnerOrder);
  });

  it('lifecycle: due/head/busy start gates, block frees lane, requeue, complete propagates to request', async () => {
    let currentNow = new Date('2027-01-02T01:00:00.000Z'); // 08:00 giờ Việt Nam
    await useApp(() => currentNow);
    const { app, member, qa, projectId } = await setupProject('SQ4');

    const first = await createServerRequest(app, member, projectId, 30);
    await acceptServer(app, qa, first.id);
    const second = await createServerRequest(app, member, projectId, 30);
    await acceptServer(app, qa, second.id);
    const firstRun = await findRun(app, qa, first.id);
    const secondRun = await findRun(app, qa, second.id);
    expect(firstRun.plannedStartAt).toBe('2027-01-02T02:00:00.000Z'); // 09:00 VN

    const tooEarly = await call(app, qa, 'POST', `/api/v1/server-runs/${firstRun.id}/start`, {
      expectedRevision: firstRun.revision,
    });
    expect(tooEarly.statusCode).toBe(409);
    expect(apiErrorSchema.parse(tooEarly.json()).error.code).toBe('SERVER_RUN_NOT_DUE');

    const memberStart = await call(
      app,
      member,
      'POST',
      `/api/v1/server-runs/${firstRun.id}/start`,
      {
        expectedRevision: firstRun.revision,
      },
    );
    expect(memberStart.statusCode).toBe(403);

    currentNow = new Date('2027-01-02T02:00:00.000Z'); // 09:00 VN — đúng giờ bắt đầu
    const staleRevision = await call(app, qa, 'POST', `/api/v1/server-runs/${firstRun.id}/start`, {
      expectedRevision: 99,
    });
    expect(staleRevision.statusCode).toBe(409);
    expect(apiErrorSchema.parse(staleRevision.json()).error.code).toBe(
      'SERVER_RUN_REVISION_CONFLICT',
    );

    const started = await call(app, qa, 'POST', `/api/v1/server-runs/${firstRun.id}/start`, {
      expectedRevision: firstRun.revision,
    });
    expect(started.statusCode).toBe(200);
    const startedRun = (started.json() as { run: RunJson }).run;
    expect(startedRun.status).toBe('in_progress');
    expect(startedRun.revision).toBe(firstRun.revision + 1);

    // Sửa yêu cầu khi lượt đang chạy bị chặn (D5-11).
    const requestNow = (await call(app, qa, 'GET', `/api/v1/requests/${first.id}`)).json() as {
      revision: number;
    };
    const editWhileRunning = await call(app, qa, 'PATCH', `/api/v1/requests/${first.id}`, {
      expectedRevision: requestNow.revision,
      title: 'Đổi tiêu đề khi đang chạy',
    });
    expect(editWhileRunning.statusCode).toBe(409);
    expect(apiErrorSchema.parse(editWhileRunning.json()).error.code).toBe('REQUEST_STATE_CONFLICT');

    currentNow = new Date('2027-01-02T02:10:00.000Z');
    const blocked = await call(app, qa, 'POST', `/api/v1/server-runs/${firstRun.id}/block`, {
      expectedRevision: startedRun.revision,
      reason: 'Dev chưa trả hàng',
    });
    expect(blocked.statusCode).toBe(200);
    const blockedRun = (blocked.json() as { run: RunJson }).run;
    expect(blockedRun.status).toBe('blocked');

    const requeued = await call(app, qa, 'POST', `/api/v1/server-runs/${firstRun.id}/requeue`, {
      expectedRevision: blockedRun.revision,
    });
    expect(requeued.statusCode).toBe(200);
    const requeuedRun = (requeued.json() as { run: RunJson }).run;
    expect(requeuedRun.status).toBe('scheduled');
    expect(requeuedRun.queuePosition).toBeGreaterThan(secondRun.queuePosition ?? 0);

    // Gửi lại requeue với cùng revision (mất kết nối sau lần gửi đầu): 409, không tạo vị trí trùng.
    const requeueReplay = await call(
      app,
      qa,
      'POST',
      `/api/v1/server-runs/${firstRun.id}/requeue`,
      {
        expectedRevision: blockedRun.revision,
      },
    );
    expect(requeueReplay.statusCode).toBe(409);
    expect(apiErrorSchema.parse(requeueReplay.json()).error.code).toBe(
      'SERVER_RUN_REVISION_CONFLICT',
    );
    const runAfterReplay = await findRun(app, qa, first.id);
    expect(runAfterReplay.queuePosition).toBe(requeuedRun.queuePosition);

    // Scheduler tính lại toàn bộ lượt chờ sau khi đưa lại: lượt được xếp theo vị trí cuối
    // nhưng vẫn có thể đủ điều kiện chạy tại giờ dự kiến của chính nó.
    currentNow = new Date(requeuedRun.plannedStartAt!);
    const startedAgain = await call(app, qa, 'POST', `/api/v1/server-runs/${firstRun.id}/start`, {
      expectedRevision: requeuedRun.revision,
    });
    expect(startedAgain.statusCode).toBe(200);

    const completed = await call(app, qa, 'POST', `/api/v1/server-runs/${firstRun.id}/complete`, {
      expectedRevision: (startedAgain.json() as { run: RunJson }).run.revision,
    });
    expect(completed.statusCode).toBe(200);
    const requestAfter = await call(app, qa, 'GET', `/api/v1/requests/${first.id}`);
    expect((requestAfter.json() as { status: string }).status).toBe('completed');

    // Lịch sử lượt và thông báo đã ghi cho người tạo yêu cầu.
    const history = await call(app, qa, 'GET', `/api/v1/server-runs/${firstRun.id}/history`);
    expect(history.statusCode).toBe(200);
    const actions = (history.json() as { items: { action: string }[] }).items.map(
      (item) => item.action,
    );
    expect(actions).toContain('created');
    expect(actions).toContain('started');
    expect(actions).toContain('blocked');
    expect(actions).toContain('requeued');
    expect(actions).toContain('completed');

    const memberMe = await call(app, member, 'GET', '/api/v1/me');
    const memberId = (memberMe.json() as { user: { id: string } }).user.id;
    const memberNotifications = await ctx!.connection.db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, memberId));
    const kinds = memberNotifications.map((row) => row.kind);
    expect(kinds).toContain('server_run_started');
    expect(kinds).toContain('server_run_completed');
  });

  it('start gates report LANE_BUSY and NOT_HEAD with queue positions intact', async () => {
    let currentNow = new Date('2027-01-02T01:00:00.000Z'); // 08:00 VN
    await useApp(() => currentNow);
    const { app, member, qa, projectId } = await setupProject('SQ6');

    // Hai lượt dài chiếm cả hai làn 09:00–15:00; hai lượt ngắn nối đuôi cùng làn lúc 15:15.
    const longAReq = await createServerRequest(app, member, projectId, 360);
    await acceptServer(app, qa, longAReq.id);
    const longBReq = await createServerRequest(app, member, projectId, 360);
    await acceptServer(app, qa, longBReq.id);
    const shortBReq = await createServerRequest(app, member, projectId, 30);
    await acceptServer(app, qa, shortBReq.id);
    const shortCReq = await createServerRequest(app, member, projectId, 30);
    await acceptServer(app, qa, shortCReq.id);

    const longA = await findRun(app, qa, longAReq.id);
    const shortB = await findRun(app, qa, shortBReq.id);
    expect(longA.plannedLane).toBe(1);
    expect(shortB.plannedLane).toBe(1);
    expect(shortB.plannedStartAt).toBe('2027-01-02T08:15:00.000Z'); // 15:15 VN

    currentNow = new Date('2027-01-02T02:00:00.000Z'); // 09:00 VN
    const startedLong = await call(app, qa, 'POST', `/api/v1/server-runs/${longA.id}/start`, {
      expectedRevision: longA.revision,
    });
    expect(startedLong.statusCode).toBe(200);

    // 15:15 VN: lượt dài làn 1 vẫn đang chạy (quá giờ dự kiến) → LANE_BUSY.
    currentNow = new Date('2027-01-02T08:15:00.000Z');
    const busy = await call(app, qa, 'POST', `/api/v1/server-runs/${shortB.id}/start`, {
      expectedRevision: shortB.revision,
    });
    expect(busy.statusCode).toBe(409);
    expect(apiErrorSchema.parse(busy.json()).error.code).toBe('SERVER_LANE_BUSY');

    // Chặn lượt dài để giải phóng làn, scheduler tính lại toàn bộ lượt chờ; tới giờ của
    // lượt ngắn cuối hàng, nó vẫn chưa phải đầu làn của mình → NOT_HEAD.
    const blockedLong = await call(app, qa, 'POST', `/api/v1/server-runs/${longA.id}/block`, {
      expectedRevision: (startedLong.json() as { run: RunJson }).run.revision,
      reason: 'Dừng lượt dài để kiểm tra cổng đầu làn',
    });
    expect(blockedLong.statusCode).toBe(200);
    const shortC = await findRun(app, qa, shortCReq.id);
    currentNow = new Date(shortC.plannedStartAt!);
    const notHead = await call(app, qa, 'POST', `/api/v1/server-runs/${shortC.id}/start`, {
      expectedRevision: shortC.revision,
    });
    expect(notHead.statusCode).toBe(409);
    expect(apiErrorSchema.parse(notHead.json()).error.code).toBe('SERVER_RUN_NOT_HEAD');
  });

  it('schedule carries redacted server frames and run-by-request respects visibility', async () => {
    await useApp();
    const { app, member, qa, projectId } = await setupProject('SQ7');
    const request = await createServerRequest(app, member, projectId, 60);
    await acceptServer(app, qa, request.id);
    const run = await findRun(app, qa, request.id);

    const from = vnTime(-1, 0).toISOString();
    const to = vnTime(4, 0).toISOString();
    const memberSchedule = await call(app, member, 'GET', `/api/v1/schedule?from=${from}&to=${to}`);
    expect(memberSchedule.statusCode).toBe(200);
    const memberItems = (memberSchedule.json() as { items: Record<string, unknown>[] }).items;
    const frame = memberItems.find((item) => item.kind === 'server');
    expect(frame).toMatchObject({ runId: run.id, mode: 'draft', status: 'scheduled' });
    expect(frame).not.toHaveProperty('plannedLane');
    expect(frame).not.toHaveProperty('queuePosition');
    expect(frame).not.toHaveProperty('lane');

    const qaSchedule = await call(app, qa, 'GET', `/api/v1/schedule?from=${from}&to=${to}`);
    const qaFrame = (qaSchedule.json() as { items: Record<string, unknown>[] }).items.find(
      (item) => item.kind === 'server',
    );
    expect(qaFrame).not.toHaveProperty('plannedLane');

    const byRequestQa = await call(app, qa, 'GET', `/api/v1/requests/${request.id}/server-run`);
    expect(byRequestQa.statusCode).toBe(200);
    expect(serverRunSchema.parse(byRequestQa.json()).plannedLane).not.toBeNull();

    const byRequestMember = await call(
      app,
      member,
      'GET',
      `/api/v1/requests/${request.id}/server-run`,
    );
    expect(byRequestMember.statusCode).toBe(200);
    expect(byRequestMember.json()).not.toHaveProperty('plannedLane');

    const outsider = await devLogin(app, 'viewer@garena.vn');
    const byRequestOutsider = await call(
      app,
      outsider,
      'GET',
      `/api/v1/requests/${request.id}/server-run`,
    );
    expect(byRequestOutsider.statusCode).toBe(404);
  });

  it('cross-surface redaction: member sees no lane/position/version anywhere, QA only via the queue board', async () => {
    await useApp();
    const { app, member, qa, projectId } = await setupProject('SQ8');
    const request = await createServerRequest(app, member, projectId, 60);
    await acceptServer(app, qa, request.id);
    const run = await findRun(app, qa, request.id);

    const from = vnTime(-1, 0).toISOString();
    const to = vnTime(4, 0).toISOString();

    // /server-queue và reorder: member 403, QA thấy lane (đối chứng dương).
    const memberQueue = await call(
      app,
      member,
      'GET',
      `/api/v1/server-queue?from=${from}&to=${to}`,
    );
    expect(memberQueue.statusCode).toBe(403);
    const memberPreview = await call(app, member, 'POST', '/api/v1/server-queue/reorder/preview', {
      orderedRunIds: [run.id],
    });
    expect(memberPreview.statusCode).toBe(403);
    const memberConfirm = await call(app, member, 'POST', '/api/v1/server-queue/reorder', {
      orderedRunIds: [run.id],
      expectedQueueVersion: 1,
      reason: 'Đổi thứ tự thử',
    });
    expect(memberConfirm.statusCode).toBe(403);

    const qaQueue = await call(app, qa, 'GET', `/api/v1/server-queue?from=${from}&to=${to}`);
    expect(qaQueue.statusCode).toBe(200);
    expect(qaQueue.body).toContain('"plannedLane"');
    expect(qaQueue.body).toContain('"queueVersion"');

    // /schedule: cả member lẫn QA đều không thấy trường hàng đợi trong toàn bộ body.
    for (const token of [member, qa]) {
      const schedule = await call(app, token, 'GET', `/api/v1/schedule?from=${from}&to=${to}`);
      expect(schedule.statusCode).toBe(200);
      expect(schedule.body).not.toContain('"plannedLane"');
      expect(schedule.body).not.toContain('"queuePosition"');
      expect(schedule.body).not.toContain('"queueVersion"');
      const frames = (schedule.json() as { items: Record<string, unknown>[] }).items.filter(
        (item) => item.kind === 'server',
      );
      expect(frames).toHaveLength(1);
      expect(frames[0]).not.toHaveProperty('assignee');
    }

    // Lịch sử lượt: snapshot của QA có làn, của member bị lược bỏ cả lane lẫn queuePosition.
    const qaHistory = await call(app, qa, 'GET', `/api/v1/server-runs/${run.id}/history`);
    expect(qaHistory.statusCode).toBe(200);
    expect(qaHistory.body).toContain('"lane"');
    const memberHistory = await call(app, member, 'GET', `/api/v1/server-runs/${run.id}/history`);
    expect(memberHistory.statusCode).toBe(200);
    expect(memberHistory.body).not.toContain('"lane"');
    expect(memberHistory.body).not.toContain('queuePosition');
    expect(memberHistory.body).not.toContain('plannedLane');

    // Ngoài phạm vi dự án: history trả 404 như chi tiết.
    const outsider = await devLogin(app, 'viewer@garena.vn');
    const outsiderHistory = await call(
      app,
      outsider,
      'GET',
      `/api/v1/server-runs/${run.id}/history`,
    );
    expect(outsiderHistory.statusCode).toBe(404);
  });

  it('cancel is blocked while running and works from queued/scheduled in both directions', async () => {
    let currentNow = new Date('2027-01-02T01:00:00.000Z');
    await useApp(() => currentNow);
    const { app, member, qa, projectId } = await setupProject('SQ5');

    const first = await createServerRequest(app, member, projectId, 30);
    await acceptServer(app, qa, first.id);
    const firstRun = await findRun(app, qa, first.id);

    currentNow = new Date('2027-01-02T02:00:00.000Z');
    const started = await call(app, qa, 'POST', `/api/v1/server-runs/${firstRun.id}/start`, {
      expectedRevision: firstRun.revision,
    });
    expect(started.statusCode).toBe(200);
    const runningRevision = (started.json() as { run: RunJson }).run.revision;

    const cancelRunning = await call(app, qa, 'POST', `/api/v1/server-runs/${firstRun.id}/cancel`, {
      expectedRevision: runningRevision,
      reason: 'Không chạy nữa',
    });
    expect(cancelRunning.statusCode).toBe(409);
    expect(apiErrorSchema.parse(cancelRunning.json()).error.code).toBe('REQUEST_CANCEL_BLOCKED');

    const blocked = await call(app, qa, 'POST', `/api/v1/server-runs/${firstRun.id}/block`, {
      expectedRevision: runningRevision,
      reason: 'Dừng để kiểm tra',
    });
    expect(blocked.statusCode).toBe(200);
    const cancelled = await call(app, qa, 'POST', `/api/v1/server-runs/${firstRun.id}/cancel`, {
      expectedRevision: (blocked.json() as { run: RunJson }).run.revision,
      reason: 'Không còn nhu cầu',
    });
    expect(cancelled.statusCode).toBe(200);
    expect((cancelled.json() as { run: RunJson }).run.status).toBe('cancelled');
    const requestAfter = await call(app, qa, 'GET', `/api/v1/requests/${first.id}`);
    expect((requestAfter.json() as { status: string }).status).toBe('cancelled');

    // Hủy qua endpoint yêu cầu cũng hủy lượt đang chờ.
    const second = await createServerRequest(app, member, projectId, 30);
    await acceptServer(app, qa, second.id);
    const secondRun = await findRun(app, qa, second.id);
    const cancelRequest = await call(app, qa, 'POST', `/api/v1/requests/${second.id}/cancel`, {
      expectedRevision: 2,
      reason: 'Hủy từ chi tiết yêu cầu',
    });
    expect(cancelRequest.statusCode).toBe(200);
    const secondRunAfter = await call(app, qa, 'GET', `/api/v1/server-runs/${secondRun.id}`);
    expect((secondRunAfter.json() as RunJson).status).toBe('cancelled');
  });
});
