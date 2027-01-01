import type { ApiEnv } from '@aether/config';
import type { FastifyReply } from 'fastify';

export const SESSION_COOKIE = 'qa_session';
export const OIDC_STATE_COOKIE = 'qa_oidc_state';
export const OIDC_STATE_MAX_AGE_SECONDS = 600;

/**
 * Các path mà bản QA_Web cũ từng đặt cookie cùng tên `qa_session` trên
 * cùng host (localhost). Trình duyệt gửi cookie path dài hơn trước và
 * parser chỉ lấy giá trị đầu tiên, nên cookie cũ che token mới khiến
 * đăng nhập lặp vô hạn. Mỗi lần phát hành/thu hồi phiên đều xóa chúng.
 */
export const LEGACY_SESSION_COOKIE_PATHS = ['/api', '/v1', '/api/v1'] as const;

function clearLegacySessionCookies(reply: FastifyReply, env: ApiEnv): void {
  for (const path of LEGACY_SESSION_COOKIE_PATHS) {
    reply.clearCookie(SESSION_COOKIE, {
      httpOnly: true,
      sameSite: 'lax',
      path,
      secure: env.AUTH_COOKIE_SECURE,
    });
  }
}

export function setSessionCookie(reply: FastifyReply, token: string, env: ApiEnv): void {
  clearLegacySessionCookies(reply, env);
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: env.AUTH_COOKIE_SECURE,
    maxAge: env.SESSION_TTL_HOURS * 60 * 60,
  });
}

export function clearSessionCookie(reply: FastifyReply, env: ApiEnv): void {
  reply.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: env.AUTH_COOKIE_SECURE,
  });
  clearLegacySessionCookies(reply, env);
}

/**
 * Mọi giá trị `qa_session` trong header Cookie, theo đúng thứ tự trình
 * duyệt gửi (path dài hơn trước). Cần cho xác thực chịu được nhiều
 * cookie trùng tên khi chuyển đổi từ bản cũ trên cùng host.
 */
export function getSessionTokens(cookieHeader: string | undefined): string[] {
  if (!cookieHeader) return [];
  const tokens: string[] = [];
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    if (part.slice(0, eqIndex).trim() !== SESSION_COOKIE) continue;
    const raw = part.slice(eqIndex + 1).trim();
    if (!raw) continue;
    let value: string;
    try {
      value = decodeURIComponent(raw);
    } catch {
      value = raw;
    }
    if (!tokens.includes(value)) tokens.push(value);
  }
  return tokens;
}

export function setOidcStateCookie(reply: FastifyReply, state: string, env: ApiEnv): void {
  reply.setCookie(OIDC_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/api/v1/auth',
    secure: env.AUTH_COOKIE_SECURE,
    maxAge: OIDC_STATE_MAX_AGE_SECONDS,
  });
}

export function clearOidcStateCookie(reply: FastifyReply, env: ApiEnv): void {
  reply.clearCookie(OIDC_STATE_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/api/v1/auth',
    secure: env.AUTH_COOKIE_SECURE,
  });
}
