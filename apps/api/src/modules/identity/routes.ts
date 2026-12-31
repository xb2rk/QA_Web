import type { ApiEnv } from '@aether/config';
import {
  apiErrorSchema,
  authConfigResponseSchema,
  googleCallbackQuerySchema,
  googleStartQuerySchema,
} from '@aether/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { AppError, authError } from '../../lib/errors.js';
import type { FixedWindowRateLimiter } from '../../lib/rate-limit.js';
import {
  OIDC_STATE_COOKIE,
  SESSION_COOKIE,
  clearOidcStateCookie,
  clearSessionCookie,
  setOidcStateCookie,
  setSessionCookie,
} from './cookies.js';
import type { IdentityService } from './service.js';

export interface IdentityRouteDeps {
  env: ApiEnv;
  service: IdentityService;
  rateLimiter: FixedWindowRateLimiter;
}

export function registerIdentityRoutes(app: FastifyInstance, deps: IdentityRouteDeps): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  const authRateLimit = async (request: FastifyRequest) => {
    if (!deps.rateLimiter.check(`auth:${request.ip}`)) {
      throw authError('RATE_LIMITED', 429);
    }
  };

  typedApp.get(
    '/api/v1/auth/config',
    {
      schema: {
        tags: ['auth'],
        summary: 'Public auth capability flags',
        response: {
          200: authConfigResponseSchema,
        },
      },
    },
    async () => deps.service.getAuthConfig(),
  );

  typedApp.get(
    '/api/v1/auth/google/start',
    {
      preHandler: authRateLimit,
      schema: {
        tags: ['auth'],
        summary: 'Start Google OIDC login',
        querystring: googleStartQuerySchema,
        response: {
          429: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const result = await deps.service.startGoogleLogin({
          returnTo: request.query.returnTo,
        });
        setOidcStateCookie(reply, result.state, deps.env);
        return reply.redirect(result.url);
      } catch (error) {
        if (error instanceof AppError) {
          return reply.redirect(`/login?error=${encodeURIComponent(error.code)}`);
        }
        throw error;
      }
    },
  );

  typedApp.get(
    '/api/v1/auth/google/callback',
    {
      preHandler: authRateLimit,
      schema: {
        tags: ['auth'],
        summary: 'Handle Google OIDC callback',
        querystring: googleCallbackQuerySchema,
        response: {
          429: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const result = await deps.service.handleGoogleCallback({
          code: request.query.code,
          state: request.query.state,
          stateCookie: request.cookies[OIDC_STATE_COOKIE],
          currentUrl: new URL(request.url, deps.env.PUBLIC_APP_URL),
          userAgent: request.headers['user-agent'],
          requestId: request.id,
        });
        setSessionCookie(reply, result.sessionToken, deps.env);
        clearOidcStateCookie(reply, deps.env);
        return reply.redirect(result.returnTo);
      } catch (error) {
        clearOidcStateCookie(reply, deps.env);
        if (error instanceof AppError) {
          return reply.redirect(`/login?error=${encodeURIComponent(error.code)}`);
        }
        throw error;
      }
    },
  );

  typedApp.post(
    '/api/v1/auth/logout',
    {
      schema: {
        tags: ['auth'],
        summary: 'Revoke the current session and clear the cookie',
      },
    },
    async (request, reply) => {
      await deps.service.logout(request.cookies[SESSION_COOKIE], request.id);
      clearSessionCookie(reply, deps.env);
      return reply.status(204).send();
    },
  );
}
