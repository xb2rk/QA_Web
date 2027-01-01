import type { ApiEnv } from '@aether/config';
import type { FastifyReply } from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import {
  LEGACY_SESSION_COOKIE_PATHS,
  clearSessionCookie,
  getSessionTokens,
  setSessionCookie,
} from './cookies.js';

function makeEnv(): ApiEnv {
  return { AUTH_COOKIE_SECURE: false, SESSION_TTL_HOURS: 168 } as ApiEnv;
}

function makeReply() {
  const reply = {
    setCookie: vi.fn(),
    clearCookie: vi.fn(),
  };
  return { reply: reply as unknown as FastifyReply, calls: reply };
}

describe('getSessionTokens', () => {
  it('returns every qa_session value in sending order, deduplicated', () => {
    expect(
      getSessionTokens('qa_session=stale; other=1; qa_session=fresh; qa_session=stale'),
    ).toEqual(['stale', 'fresh']);
  });

  it('decodes percent-encoded values and skips empty or malformed parts', () => {
    expect(getSessionTokens('qa_session=; broken; qa_session=a%3Db%20c')).toEqual(['a=b c']);
    expect(getSessionTokens(undefined)).toEqual([]);
    expect(getSessionTokens('')).toEqual([]);
  });
});

describe('session cookie issuance', () => {
  it('clears legacy qa_session cookies on other paths when issuing a session', () => {
    const { reply, calls } = makeReply();

    setSessionCookie(reply, 'token-value', makeEnv());

    expect(calls.setCookie).toHaveBeenCalledTimes(1);
    expect(calls.setCookie).toHaveBeenCalledWith('qa_session', 'token-value', {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: false,
      maxAge: 168 * 60 * 60,
    });
    const clearedPaths = calls.clearCookie.mock.calls.map(
      (call: unknown[]) => (call[1] as { path: string }).path,
    );
    expect(clearedPaths).toEqual([...LEGACY_SESSION_COOKIE_PATHS]);
  });

  it('clears the main and legacy session cookies on logout', () => {
    const { reply, calls } = makeReply();

    clearSessionCookie(reply, makeEnv());

    const clearedPaths = calls.clearCookie.mock.calls.map(
      (call: unknown[]) => (call[1] as { path: string }).path,
    );
    expect(clearedPaths).toEqual(['/', ...LEGACY_SESSION_COOKIE_PATHS]);
  });
});
