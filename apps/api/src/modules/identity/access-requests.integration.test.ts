import { accessRequestSchema, apiErrorSchema, listResponseSchema } from '@aether/contracts';
import { accessRequests } from '@aether/db';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createTestApp,
  devLogin,
  FakeIdentityProvider,
  getCookieValue,
  hasTestDb,
  type TestAppContext,
} from '../../test/support.js';

describe.skipIf(!hasTestDb)('access request self-service integration', () => {
  let ctx: TestAppContext | null = null;

  afterEach(async () => {
    if (ctx) {
      await ctx.close();
      ctx = null;
    }
  });

  async function useAppWithClaims(claims: {
    email: string;
    name: string;
    subject: string;
  }): Promise<TestAppContext> {
    const provider = new FakeIdentityProvider();
    provider.claims = {
      issuer: 'https://accounts.google.com',
      subject: claims.subject,
      email: claims.email,
      emailVerified: true,
      name: claims.name,
    };
    ctx = await createTestApp({ provider });
    return ctx;
  }

  async function attemptGoogleLogin(app: TestAppContext['app']): Promise<string> {
    const start = await app.inject({ method: 'GET', url: '/api/v1/auth/google/start' });
    expect(start.statusCode).toBe(302);
    const location = String(start.headers.location);
    const state = new URL(location).searchParams.get('state') ?? '';
    const stateCookie = getCookieValue(start.headers, 'qa_oidc_state') ?? '';
    const callback = await app.inject({
      method: 'GET',
      url: `/api/v1/auth/google/callback?code=valid-code&state=${encodeURIComponent(state)}`,
      cookies: { qa_oidc_state: stateCookie },
    });
    expect(callback.statusCode).toBe(302);
    return String(callback.headers.location);
  }

  it('creates a pending request on Google login and approves it into a provisioned account', async () => {
    const { app, connection } = await useAppWithClaims({
      email: 'newcomer@garena.vn',
      name: 'Người Mới',
      subject: 'sub-newcomer',
    });

    const firstLocation = await attemptGoogleLogin(app);
    expect(firstLocation).toContain('error=ACCESS_REQUEST_PENDING');

    const [pending] = await connection.db
      .select()
      .from(accessRequests)
      .where(eq(accessRequests.email, 'newcomer@garena.vn'));
    expect(pending).toMatchObject({ status: 'pending', requestCount: 1, displayName: 'Người Mới' });

    const secondLocation = await attemptGoogleLogin(app);
    expect(secondLocation).toContain('error=ACCESS_REQUEST_PENDING');
    const [afterSecond] = await connection.db
      .select()
      .from(accessRequests)
      .where(eq(accessRequests.email, 'newcomer@garena.vn'));
    expect(afterSecond?.requestCount).toBe(2);

    const admin = await devLogin(app, 'admin@garena.vn');
    const approved = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/access-requests/${pending!.id}/approve`,
      payload: { systemRole: 'qa' },
      headers: { origin: 'http://localhost:3000' },
      cookies: { qa_session: admin },
    });
    expect(approved.statusCode).toBe(200);
    expect(accessRequestSchema.parse(approved.json())).toMatchObject({
      status: 'approved',
      decidedBy: { email: 'admin@garena.vn' },
    });

    const approveAgain = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/access-requests/${pending!.id}/approve`,
      payload: {},
      headers: { origin: 'http://localhost:3000' },
      cookies: { qa_session: admin },
    });
    expect(approveAgain.statusCode).toBe(409);
    expect(apiErrorSchema.parse(approveAgain.json()).error.code).toBe('ACCESS_REQUEST_NOT_PENDING');

    const newcomerToken = await devLogin(app, 'newcomer@garena.vn');
    const me = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      cookies: { qa_session: newcomerToken },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ user: { email: 'newcomer@garena.vn', systemRole: 'qa' } });
  });

  it('rejects requests and blocks immediate re-requests', async () => {
    const { app, connection } = await useAppWithClaims({
      email: 'rejected@garena.vn',
      name: 'Người Bị Từ Chối',
      subject: 'sub-rejected',
    });

    await attemptGoogleLogin(app);
    const [pending] = await connection.db
      .select()
      .from(accessRequests)
      .where(eq(accessRequests.email, 'rejected@garena.vn'));

    const admin = await devLogin(app, 'admin@garena.vn');
    const member = await devLogin(app, 'member@garena.vn');

    const memberList = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/access-requests',
      cookies: { qa_session: member },
    });
    expect(memberList.statusCode).toBe(403);

    const rejected = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/access-requests/${pending!.id}/reject`,
      payload: { reason: 'Chưa đúng đối tượng' },
      headers: { origin: 'http://localhost:3000' },
      cookies: { qa_session: admin },
    });
    expect(rejected.statusCode).toBe(200);
    expect(accessRequestSchema.parse(rejected.json()).status).toBe('rejected');

    const againLocation = await attemptGoogleLogin(app);
    expect(againLocation).toContain('error=ACCESS_REQUEST_REJECTED');

    const list = listResponseSchema(accessRequestSchema).parse(
      (
        await app.inject({
          method: 'GET',
          url: '/api/v1/admin/access-requests?status=rejected',
          cookies: { qa_session: admin },
        })
      ).json(),
    );
    expect(list.items.map((item) => item.email)).toContain('rejected@garena.vn');
  });
});
