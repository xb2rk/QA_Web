import type { ApiEnv } from '@aether/config';
import type { FastifyInstance } from 'fastify';
import { authError } from './errors.js';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function registerOriginGuard(app: FastifyInstance, env: ApiEnv): void {
  const expectedOrigin = new URL(env.PUBLIC_APP_URL).origin;

  app.addHook('onRequest', async (request) => {
    if (!UNSAFE_METHODS.has(request.method)) {
      return;
    }

    const origin = request.headers.origin;
    if (!origin || origin !== expectedOrigin) {
      throw authError('AUTH_ORIGIN_INVALID', 403);
    }
  });
}
