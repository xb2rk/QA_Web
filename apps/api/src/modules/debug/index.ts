import type { ApiEnv } from '@aether/config';
import { apiErrorSchema, devLoginRequestSchema, devLoginResponseSchema } from '@aether/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { authError } from '../../lib/errors.js';
import type { FixedWindowRateLimiter } from '../../lib/rate-limit.js';
import { setSessionCookie, type IdentityService } from '../identity/index.js';

export interface DebugRouteDeps {
  env: ApiEnv;
  service: IdentityService;
  rateLimiter: FixedWindowRateLimiter;
}

export function registerDebugRoutes(app: FastifyInstance, deps: DebugRouteDeps): void {
  if (deps.env.APP_ENV === 'production' || !deps.env.DEBUG_TOOLS_ENABLED) {
    return;
  }

  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  const authRateLimit = async (request: FastifyRequest) => {
    if (!deps.rateLimiter.check(`auth:${request.ip}`)) {
      throw authError('RATE_LIMITED', 429);
    }
  };

  if (deps.env.DEV_AUTH_ENABLED) {
    typedApp.post(
      '/api/v1/debug/auth/login',
      {
        preHandler: authRateLimit,
        schema: {
          tags: ['debug'],
          summary: 'Sign in as a provisioned user in dev/test',
          body: devLoginRequestSchema,
          response: {
            200: devLoginResponseSchema,
            400: apiErrorSchema,
            403: apiErrorSchema,
            404: apiErrorSchema,
            429: apiErrorSchema,
          },
        },
      },
      async (request, reply) => {
        const result = await deps.service.loginWithDev({
          email: request.body.email,
          userAgent: request.headers['user-agent'],
          requestId: request.id,
        });
        setSessionCookie(reply, result.sessionToken, deps.env);
        return reply.status(200).send({ user: result.user });
      },
    );
  }
}
