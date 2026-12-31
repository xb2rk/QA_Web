import type { ApiEnv } from '@aether/config';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { authError } from '../../lib/errors.js';
import type { FixedWindowRateLimiter } from '../../lib/rate-limit.js';
import { setSessionCookie, type IdentityService } from '../identity/index.js';

const devLoginBodySchema = z.object({ email: z.string().min(1) }).strict();

export interface DebugRouteDeps {
  env: ApiEnv;
  service: IdentityService;
  rateLimiter: FixedWindowRateLimiter;
}

export function registerDebugRoutes(app: FastifyInstance, deps: DebugRouteDeps): void {
  if (deps.env.APP_ENV === 'production' || !deps.env.DEBUG_TOOLS_ENABLED) {
    return;
  }

  const authRateLimit = async (request: FastifyRequest) => {
    if (!deps.rateLimiter.check(`auth:${request.ip}`)) {
      throw authError('RATE_LIMITED', 429);
    }
  };

  if (deps.env.DEV_AUTH_ENABLED) {
    app.post('/api/v1/debug/auth/login', { preHandler: authRateLimit }, async (request, reply) => {
      const parsed = devLoginBodySchema.safeParse(request.body);
      if (!parsed.success) {
        throw authError('VALIDATION_ERROR', 400);
      }

      const result = await deps.service.loginWithDev({
        email: parsed.data.email,
        userAgent: request.headers['user-agent'],
        requestId: request.id,
      });
      setSessionCookie(reply, result.sessionToken, deps.env);
      return reply.status(200).send({ user: result.user });
    });
  }
}
