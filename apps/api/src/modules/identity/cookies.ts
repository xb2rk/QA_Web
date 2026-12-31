import type { ApiEnv } from '@aether/config';
import type { FastifyReply } from 'fastify';

export const SESSION_COOKIE = 'qa_session';
export const OIDC_STATE_COOKIE = 'qa_oidc_state';
export const OIDC_STATE_MAX_AGE_SECONDS = 600;

export function setSessionCookie(reply: FastifyReply, token: string, env: ApiEnv): void {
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
