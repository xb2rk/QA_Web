import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { apiErrorSchema } from '@aether/contracts';
import { describe, expect, it } from 'vitest';
import { createTestApp, devLogin, hasTestDb, type TestAppContext } from '../../test/support.js';

const APP_ORIGIN = 'http://localhost:3000';
const BOUNDARY = '----aether-evidence-test-boundary';
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
);

function multipartPayload(filename: string, contentType: string, data: Buffer): Buffer {
  const head = Buffer.from(
    `--${BOUNDARY}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`,
    'utf8',
  );
  const tail = Buffer.from(`\r\n--${BOUNDARY}--\r\n`, 'utf8');
  return Buffer.concat([head, data, tail]);
}

describe.skipIf(!hasTestDb)('server run evidence API integration', () => {
  let ctx: TestAppContext | null = null;
  let currentNow = new Date('2027-01-02T01:00:00.000Z'); // 08:00 giờ Việt Nam

  async function useApp(): Promise<TestAppContext> {
    currentNow = new Date('2027-01-02T01:00:00.000Z');
    ctx = await createTestApp({
      now: () => currentNow,
      envOverrides: {
        SESSION_TTL_HOURS: '24',
        STORAGE_LOCAL_DIR: mkdtempSync(join(tmpdir(), 'aether-evidence-test-')),
      },
    });
    return ctx;
  }

  async function call(
    app: TestAppContext['app'],
    token: string,
    method: 'GET' | 'POST' | 'PATCH',
    url: string,
    payload?: object,
  ) {
    const headers = { origin: APP_ORIGIN };
    const cookies = { qa_session: token };
    return payload === undefined
      ? app.inject({ method, url, headers, cookies })
      : app.inject({ method, url, headers, cookies, payload });
  }

  async function upload(
    app: TestAppContext['app'],
    token: string,
    runId: string,
    filename: string,
    contentType: string,
    data: Buffer,
  ) {
    return app.inject({
      method: 'POST',
      url: `/api/v1/server-runs/${runId}/evidence`,
      headers: {
        origin: APP_ORIGIN,
        'content-type': `multipart/form-data; boundary=${BOUNDARY}`,
      },
      cookies: { qa_session: token },
      payload: multipartPayload(filename, contentType, data),
    });
  }

  async function setupStartedRun(code: string) {
    const { app } = ctx!;
    const admin = await devLogin(app, 'admin@garena.vn');
    const projectRes = await call(app, admin, 'POST', '/api/v1/projects', {
      name: `Dự án ${code}`,
      code,
    });
    expect(projectRes.statusCode).toBe(201);
    const projectId = (projectRes.json() as { id: string }).id;
    await call(app, admin, 'POST', `/api/v1/projects/${projectId}/members`, {
      email: 'member@garena.vn',
      role: 'member',
    });
    const member = await devLogin(app, 'member@garena.vn');
    const qa = await devLogin(app, 'qa@garena.vn');
    const created = await call(app, member, 'POST', '/api/v1/requests', {
      kind: 'server',
      projectId,
      title: `Evidence run ${code}`,
      mode: 'draft',
      durationMinutes: 30,
    });
    expect(created.statusCode).toBe(201);
    const accepted = await call(
      app,
      qa,
      'POST',
      `/api/v1/requests/${(created.json() as { id: string }).id}/accept`,
      {
        expectedRevision: 1,
      },
    );
    expect(accepted.statusCode).toBe(200);
    const from = '2027-01-01T17:00:00.000Z';
    const to = '2027-01-05T17:00:00.000Z';
    const queue = await call(app, qa, 'GET', `/api/v1/server-queue?from=${from}&to=${to}`);
    const runs = (queue.json() as { runs: { id: string; status: string; revision: number }[] })
      .runs;
    const run = runs[0]!;
    currentNow = new Date('2027-01-02T02:00:00.000Z'); // 09:00 VN — đúng giờ dự kiến
    const started = await call(app, qa, 'POST', `/api/v1/server-runs/${run.id}/start`, {
      expectedRevision: run.revision,
    });
    expect(started.statusCode).toBe(200);
    return {
      app,
      admin,
      member,
      qa,
      runId: run.id,
      startedRun: (started.json() as { run: { revision: number } }).run,
    };
  }

  it('uploads a valid PNG, lists it without storageKey and downloads identical bytes', async () => {
    await useApp();
    const { app, member, qa, runId } = await setupStartedRun('EV1');

    const uploaded = await upload(app, qa, runId, 'screen.png', 'image/png', PNG_1X1);
    expect(uploaded.statusCode).toBe(201);
    const body = uploaded.json() as Record<string, unknown>;
    expect(body).toMatchObject({
      runId,
      filename: 'screen.png',
      mimeType: 'image/png',
      sizeBytes: PNG_1X1.length,
      sha256: createHash('sha256').update(PNG_1X1).digest('hex'),
    });
    expect(body).not.toHaveProperty('storageKey');

    const list = await call(app, member, 'GET', `/api/v1/server-runs/${runId}/evidence`);
    expect(list.statusCode).toBe(200);
    const items = (list.json() as { items: Record<string, unknown>[] }).items;
    expect(items).toHaveLength(1);
    expect(items[0]).not.toHaveProperty('storageKey');

    const downloaded = await call(
      app,
      member,
      'GET',
      `/api/v1/evidence/${body.id as string}/download`,
    );
    expect(downloaded.statusCode).toBe(200);
    expect(downloaded.headers['content-type']).toContain('image/png');
    expect(downloaded.headers['content-disposition']).toContain('screen.png');
    expect(Buffer.compare(downloaded.rawPayload, PNG_1X1)).toBe(0);
  });

  it('rejects wrong magic bytes and member uploads; cancelled runs accept no evidence', async () => {
    await useApp();
    const { app, member, qa, runId, startedRun } = await setupStartedRun('EV2');

    const fakePng = await upload(
      app,
      qa,
      runId,
      'fake.png',
      'image/png',
      Buffer.from('hello world'),
    );
    expect(fakePng.statusCode).toBe(400);
    expect(apiErrorSchema.parse(fakePng.json()).error.code).toBe('EVIDENCE_TYPE_NOT_ALLOWED');

    const memberUpload = await upload(app, member, runId, 'screen.png', 'image/png', PNG_1X1);
    expect(memberUpload.statusCode).toBe(403);

    const list = await call(app, qa, 'GET', `/api/v1/server-runs/${runId}/evidence`);
    expect((list.json() as { items: unknown[] }).items).toHaveLength(0);

    // Tạm dừng rồi hủy lượt: trạng thái cancelled không còn nhận bằng chứng.
    const blocked = await call(app, qa, 'POST', `/api/v1/server-runs/${runId}/block`, {
      expectedRevision: startedRun.revision,
      reason: 'Dừng để kiểm tra cổng bằng chứng',
    });
    expect(blocked.statusCode).toBe(200);
    const cancelled = await call(app, qa, 'POST', `/api/v1/server-runs/${runId}/cancel`, {
      expectedRevision: (blocked.json() as { run: { revision: number } }).run.revision,
      reason: 'Hủy lượt kiểm tra bằng chứng',
    });
    expect(cancelled.statusCode).toBe(200);
    const afterCancel = await upload(app, qa, runId, 'screen.png', 'image/png', PNG_1X1);
    expect(afterCancel.statusCode).toBe(409);
    expect(apiErrorSchema.parse(afterCancel.json()).error.code).toBe('SERVER_RUN_STATE_CONFLICT');
  });

  it('rejects uploads over 15 MiB with EVIDENCE_TOO_LARGE', async () => {
    await useApp();
    const { app, qa, runId } = await setupStartedRun('EV3');
    const oversized = Buffer.alloc(15 * 1024 * 1024 + 1);
    PNG_1X1.copy(oversized, 0);
    const uploaded = await upload(app, qa, runId, 'big.png', 'image/png', oversized);
    expect(uploaded.statusCode).toBe(400);
    expect(apiErrorSchema.parse(uploaded.json()).error.code).toBe('EVIDENCE_TOO_LARGE');
    const list = await call(app, qa, 'GET', `/api/v1/server-runs/${runId}/evidence`);
    expect((list.json() as { items: unknown[] }).items).toHaveLength(0);
  });

  it('enforces the 20-files-per-run limit', async () => {
    await useApp();
    const { app, qa, runId } = await setupStartedRun('EV4');
    for (let i = 0; i < 20; i += 1) {
      const uploaded = await upload(
        app,
        qa,
        runId,
        `shot-${i}-${randomUUID().slice(0, 4)}.png`,
        'image/png',
        PNG_1X1,
      );
      expect(uploaded.statusCode).toBe(201);
    }
    const twentyFirst = await upload(app, qa, runId, 'one-too-many.png', 'image/png', PNG_1X1);
    expect(twentyFirst.statusCode).toBe(409);
    expect(apiErrorSchema.parse(twentyFirst.json()).error.code).toBe('EVIDENCE_LIMIT_REACHED');
  });

  it('outsider cannot list or download evidence (404)', async () => {
    await useApp();
    const { app, qa, runId } = await setupStartedRun('EV5');
    const uploaded = await upload(app, qa, runId, 'screen.png', 'image/png', PNG_1X1);
    expect(uploaded.statusCode).toBe(201);
    const outsider = await devLogin(app, 'viewer@garena.vn');

    const list = await call(app, outsider, 'GET', `/api/v1/server-runs/${runId}/evidence`);
    expect(list.statusCode).toBe(404);
    const download = await call(
      app,
      outsider,
      'GET',
      `/api/v1/evidence/${(uploaded.json() as { id: string }).id}/download`,
    );
    expect(download.statusCode).toBe(404);
    expect(download.rawPayload.toString('utf8')).not.toContain('storageKey');
  });
});
