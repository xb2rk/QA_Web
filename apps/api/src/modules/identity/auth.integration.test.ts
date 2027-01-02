import { randomUUID } from 'node:crypto';
import { accessRequests, auditEvents, userIdentities, users } from '@aether/db';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestApp,
  getCookieLine,
  getCookieValue,
  getSetCookies,
  hasTestDb,
  makeProductionEnv,
  type TestAppContext,
  type TestAppOptions,
} from '../../test/support.js';

const APP_ORIGIN = 'http://localhost:3000';
const START_TIME = Date.parse('2026-12-31T00:00:00.000Z');

function parseStateFromLocation(location: string): string {
  const state = new URL(location).searchParams.get('state');
  if (!state) throw new Error('Missing state in authorization URL');
  return state;
}

async function startGoogleLogin(app: TestAppContext['app'], returnTo = '/') {
  const response = await app.inject({
    method: 'GET',
    url: `/api/v1/auth/google/start?returnTo=${encodeURIComponent(returnTo)}`,
  });
  expect(response.statusCode).toBe(302);
  const location = String(response.headers.location);
  const state = parseStateFromLocation(location);
  const stateCookie = getCookieValue(response.headers, 'qa_oidc_state');
  expect(stateCookie).toBe(state);
  return { response, location, state, stateCookie: stateCookie ?? '' };
}

async function finishGoogleLogin(
  app: TestAppContext['app'],
  state: string,
  stateCookie: string,
  code = 'valid-code',
) {
  return app.inject({
    method: 'GET',
    url: `/api/v1/auth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`,
    cookies: { qa_oidc_state: stateCookie },
  });
}

async function loginQa(app: TestAppContext['app']): Promise<string> {
  const { state, stateCookie } = await startGoogleLogin(app, '/');
  const callback = await finishGoogleLogin(app, state, stateCookie);
  expect(callback.statusCode).toBe(302);
  const sessionToken = getCookieValue(callback.headers, 'qa_session');
  expect(sessionToken).toBeTruthy();
  return sessionToken ?? '';
}

describe.skipIf(!hasTestDb)('identity auth integration', () => {
  let currentTime = START_TIME;
  let ctx: TestAppContext | null = null;

  const now = () => new Date(currentTime);

  beforeEach(() => {
    currentTime = START_TIME;
  });

  afterEach(async () => {
    if (ctx) {
      await ctx.close();
      ctx = null;
    }
  });

  async function useApp(options: TestAppOptions = {}): Promise<TestAppContext> {
    if (ctx) {
      await ctx.close();
      ctx = null;
    }
    ctx = await createTestApp({ now, ...options });
    return ctx;
  }

  it('logs in through OIDC, keeps the session across /me, and revokes it on logout', async () => {
    const { app, connection } = await useApp();

    const start = await startGoogleLogin(app, '/requests?status=open');
    const startCookieLine = getCookieLine(start.response.headers, 'qa_oidc_state');
    expect(startCookieLine).toMatch(/HttpOnly/i);
    expect(startCookieLine).toMatch(/SameSite=Lax/i);
    expect(startCookieLine).toMatch(/Path=\/api\/v1\/auth/);
    expect(startCookieLine).toMatch(/Max-Age=600/);
    expect(startCookieLine).not.toMatch(/Secure/i);
    expect(start.location).toContain('http://fake-idp.local/authorize');
    expect(start.location).toContain('code_challenge=');

    const callback = await finishGoogleLogin(app, start.state, start.stateCookie);
    expect(callback.statusCode).toBe(302);
    expect(callback.headers.location).toBe('/requests?status=open');

    // Phản hồi có thêm các cookie xóa phiên cũ ở path /api, /v1... — chọn đúng dòng phiên chính.
    const sessionCookieLine = getSetCookies(callback.headers).find((line) =>
      /Max-Age=3600/.test(line),
    );
    expect(sessionCookieLine).toMatch(/HttpOnly/i);
    expect(sessionCookieLine).toMatch(/SameSite=Lax/i);
    expect(sessionCookieLine).toMatch(/Path=\//);
    expect(sessionCookieLine).toMatch(/Max-Age=3600/);
    expect(sessionCookieLine).not.toMatch(/Domain=/i);
    expect(sessionCookieLine).not.toMatch(/Secure/i);

    const sessionToken = getCookieValue(callback.headers, 'qa_session') ?? '';
    expect(sessionToken).toBeTruthy();
    expect(sessionToken.length).toBeGreaterThan(30);

    const me = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      cookies: { qa_session: sessionToken },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({
      user: {
        email: 'qa@garena.vn',
        displayName: 'QA Aether',
        systemRole: 'qa',
        status: 'active',
      },
    });
    expect(me.json().user).not.toHaveProperty('password');

    const reload = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      cookies: { qa_session: sessionToken },
    });
    expect(reload.statusCode).toBe(200);

    const logout = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      cookies: { qa_session: sessionToken },
      headers: { origin: APP_ORIGIN },
    });
    expect(logout.statusCode).toBe(204);
    expect(getCookieLine(logout.headers, 'qa_session')).toBeDefined();

    const afterLogout = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      cookies: { qa_session: sessionToken },
    });
    expect(afterLogout.statusCode).toBe(401);
    expect(afterLogout.json()).toMatchObject({
      error: { code: 'AUTH_REQUIRED', requestId: expect.any(String) },
    });

    const audits = await connection.db.select().from(auditEvents);
    expect(audits.map((event) => event.action)).toEqual(
      expect.arrayContaining(['auth.login_succeeded', 'auth.logout']),
    );
  });

  it('creates a pending access request instead of an account for an unprovisioned email', async () => {
    const { app, provider, connection } = await useApp();
    provider!.claims = {
      issuer: 'https://accounts.google.com',
      subject: 'sub-stranger',
      email: 'stranger@garena.vn',
      emailVerified: true,
    };

    const start = await startGoogleLogin(app);
    const callback = await finishGoogleLogin(app, start.state, start.stateCookie);

    expect(callback.statusCode).toBe(302);
    expect(callback.headers.location).toBe('/login?error=ACCESS_REQUEST_PENDING');
    expect(getCookieValue(callback.headers, 'qa_session')).toBeNull();

    const storedUsers = await connection.db.select().from(users);
    expect(storedUsers.some((user) => user.email === 'stranger@garena.vn')).toBe(false);

    const requests = await connection.db.select().from(accessRequests);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ email: 'stranger@garena.vn', status: 'pending' });

    const audits = await connection.db.select().from(auditEvents);
    expect(audits.map((event) => event.action)).toContain('user.access_requested');
  });

  it('rejects wrong, expired, and reused OIDC state', async () => {
    const { app } = await useApp();

    const first = await startGoogleLogin(app);
    const wrongCookie = await finishGoogleLogin(app, first.state, 'wrong-cookie');
    expect(wrongCookie.headers.location).toBe('/login?error=AUTH_STATE_INVALID');

    const second = await startGoogleLogin(app);
    currentTime += 11 * 60 * 1000;
    const expired = await finishGoogleLogin(app, second.state, second.stateCookie);
    expect(expired.headers.location).toBe('/login?error=AUTH_STATE_INVALID');

    currentTime = START_TIME + 20 * 60 * 1000;
    const third = await startGoogleLogin(app);
    const valid = await finishGoogleLogin(app, third.state, third.stateCookie);
    expect(valid.statusCode).toBe(302);
    expect(getCookieValue(valid.headers, 'qa_session')).toBeTruthy();

    const reused = await finishGoogleLogin(app, third.state, third.stateCookie);
    expect(reused.headers.location).toBe('/login?error=AUTH_STATE_INVALID');
  });

  it('locks out an account and invalidates its existing session immediately', async () => {
    const { app, connection } = await useApp();
    const sessionToken = await loginQa(app);

    await connection.pool.execute('UPDATE users SET status = ? WHERE email = ?', [
      'locked',
      'qa@garena.vn',
    ]);

    const me = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      cookies: { qa_session: sessionToken },
    });
    expect(me.statusCode).toBe(401);
    expect(me.json()).toMatchObject({ error: { code: 'AUTH_ACCOUNT_LOCKED' } });

    const start = await startGoogleLogin(app);
    const callback = await finishGoogleLogin(app, start.state, start.stateCookie);
    expect(callback.headers.location).toBe('/login?error=AUTH_ACCOUNT_LOCKED');
  });

  it('rejects an expired session', async () => {
    const { app } = await useApp();
    const sessionToken = await loginQa(app);

    currentTime += 2 * 60 * 60 * 1000;
    const me = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      cookies: { qa_session: sessionToken },
    });

    expect(me.statusCode).toBe(401);
    expect(me.json()).toMatchObject({ error: { code: 'AUTH_REQUIRED' } });
  });

  it('validates Origin on writes and supports dev login only for provisioned active users', async () => {
    const { app } = await useApp();

    const badOrigin = await app.inject({
      method: 'POST',
      url: '/api/v1/debug/auth/login',
      payload: { email: 'member@garena.vn' },
      headers: { origin: 'http://evil.example' },
    });
    expect(badOrigin.statusCode).toBe(403);
    expect(badOrigin.json()).toMatchObject({ error: { code: 'AUTH_ORIGIN_INVALID' } });

    const missingOrigin = await app.inject({
      method: 'POST',
      url: '/api/v1/debug/auth/login',
      payload: { email: 'member@garena.vn' },
    });
    expect(missingOrigin.statusCode).toBe(403);

    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/debug/auth/login',
      payload: { email: 'member@garena.vn' },
      headers: { origin: APP_ORIGIN },
    });
    expect(login.statusCode).toBe(200);
    const devSession = getCookieValue(login.headers, 'qa_session');
    expect(devSession).toBeTruthy();

    const me = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      cookies: { qa_session: devSession ?? '' },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().user.email).toBe('member@garena.vn');

    const unknown = await app.inject({
      method: 'POST',
      url: '/api/v1/debug/auth/login',
      payload: { email: 'unknown@garena.vn' },
      headers: { origin: APP_ORIGIN },
    });
    expect(unknown.statusCode).toBe(403);
    expect(unknown.json()).toMatchObject({ error: { code: 'AUTH_ACCOUNT_NOT_PROVISIONED' } });
  });

  it('does not expose dev login when disabled or in production', async () => {
    const disabled = await useApp({
      envOverrides: { DEV_AUTH_ENABLED: 'false', DEBUG_TOOLS_ENABLED: 'false' },
    });
    const disabledLogin = await disabled.app.inject({
      method: 'POST',
      url: '/api/v1/debug/auth/login',
      payload: { email: 'member@garena.vn' },
      headers: { origin: APP_ORIGIN },
    });
    expect(disabledLogin.statusCode).toBe(404);

    const prod = await useApp({ env: makeProductionEnv(), resetDb: false, seed: false });
    const prodLogin = await prod.app.inject({
      method: 'POST',
      url: '/api/v1/debug/auth/login',
      payload: { email: 'member@garena.vn' },
      headers: { origin: 'https://aether.example.com' },
    });
    expect(prodLogin.statusCode).toBe(404);

    const prodDebug = await prod.app.inject({ method: 'GET', url: '/api/v1/debug/personas' });
    expect(prodDebug.statusCode).toBe(404);
  });

  it('rejects unverified email and domains outside the allowed domain', async () => {
    const first = await useApp();
    first.provider!.claims = {
      issuer: 'https://accounts.google.com',
      subject: 'sub-qa',
      email: 'qa@garena.vn',
      emailVerified: false,
    };
    const unverifiedStart = await startGoogleLogin(first.app);
    const unverified = await finishGoogleLogin(
      first.app,
      unverifiedStart.state,
      unverifiedStart.stateCookie,
    );
    expect(unverified.headers.location).toBe('/login?error=AUTH_EMAIL_NOT_VERIFIED');

    const second = await useApp();
    second.provider!.claims = {
      issuer: 'https://accounts.google.com',
      subject: 'sub-outsider',
      email: 'someone@gmail.com',
      emailVerified: true,
    };
    const outsiderStart = await startGoogleLogin(second.app);
    const outsider = await finishGoogleLogin(
      second.app,
      outsiderStart.state,
      outsiderStart.stateCookie,
    );
    expect(outsider.headers.location).toBe('/login?error=AUTH_EMAIL_DOMAIN_NOT_ALLOWED');
  });

  it('rejects linking a second Google identity to an existing account', async () => {
    const { app, provider, connection } = await useApp();
    const qaUser = (await connection.db.select().from(users)).find(
      (user) => user.email === 'qa@garena.vn',
    );
    expect(qaUser).toBeDefined();

    await connection.db.insert(userIdentities).values({
      id: randomUUID(),
      userId: qaUser!.id,
      provider: 'google',
      issuer: 'https://accounts.google.com',
      subject: 'old-subject',
      emailAtLink: qaUser!.email,
      createdAt: new Date(),
    });
    provider!.claims = {
      issuer: 'https://accounts.google.com',
      subject: 'new-subject',
      email: 'qa@garena.vn',
      emailVerified: true,
    };

    const start = await startGoogleLogin(app);
    const callback = await finishGoogleLogin(app, start.state, start.stateCookie);
    expect(callback.headers.location).toBe('/login?error=AUTH_IDENTITY_MISMATCH');
  });

  it('redirects to login when Google OIDC is not configured', async () => {
    const { app } = await useApp({ provider: null });
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/google/start',
    });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe('/login?error=AUTH_NOT_CONFIGURED');
  });

  it('reports readiness when the database is reachable', async () => {
    const { app } = await useApp();
    const response = await app.inject({ method: 'GET', url: '/health/ready' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
  });

  it('reports public auth config flags according to the environment', async () => {
    const configured = await useApp();
    const first = await configured.app.inject({ method: 'GET', url: '/api/v1/auth/config' });
    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual({ googleLoginEnabled: true, devLoginEnabled: true });

    const noGoogle = await useApp({ provider: null });
    const second = await noGoogle.app.inject({ method: 'GET', url: '/api/v1/auth/config' });
    expect(second.statusCode).toBe(200);
    expect(second.json()).toEqual({ googleLoginEnabled: false, devLoginEnabled: true });

    const noDev = await useApp({
      envOverrides: { DEV_AUTH_ENABLED: 'false', DEBUG_TOOLS_ENABLED: 'false' },
    });
    const third = await noDev.app.inject({ method: 'GET', url: '/api/v1/auth/config' });
    expect(third.statusCode).toBe(200);
    expect(third.json()).toEqual({ googleLoginEnabled: true, devLoginEnabled: false });

    const prod = await useApp({ env: makeProductionEnv(), resetDb: false, seed: false });
    const fourth = await prod.app.inject({ method: 'GET', url: '/api/v1/auth/config' });
    expect(fourth.statusCode).toBe(200);
    expect(fourth.json()).toEqual({ googleLoginEnabled: true, devLoginEnabled: false });
  });
});
