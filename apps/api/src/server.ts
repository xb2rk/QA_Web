import { randomUUID } from 'node:crypto';
import type { ApiEnv } from '@aether/config';
import { checkDatabase, type Database } from '@aether/db';
import cookie from '@fastify/cookie';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { AppError, authErrorMessages, toErrorEnvelope } from './lib/errors.js';
import { registerOriginGuard } from './lib/origin.js';
import { FixedWindowRateLimiter } from './lib/rate-limit.js';
import { registerDebugRoutes } from './modules/debug/index.js';
import {
  IdentityService,
  registerIdentityRoutes,
  type IdentityProvider,
} from './modules/identity/index.js';

export interface BuildServerDeps {
  env: ApiEnv;
  db: Database;
  identityProvider: IdentityProvider | null;
  now?: () => Date;
}

export function createBaseServer(): FastifyInstance {
  const app = Fastify({
    logger: false,
    genReqId: () => randomUUID(),
  });

  app.addHook('onRequest', async (request, reply) => {
    reply.header('x-request-id', request.id);
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send(toErrorEnvelope(error, request.id));
    }

    const statusCode =
      typeof error.statusCode === 'number' && error.statusCode >= 400 && error.statusCode < 500
        ? error.statusCode
        : 500;
    const code = statusCode === 400 ? 'VALIDATION_ERROR' : 'INTERNAL_ERROR';
    const message = authErrorMessages[code] ?? 'Có lỗi hệ thống.';

    return reply.status(statusCode).send({
      error: { code, message, requestId: request.id },
    });
  });

  app.setNotFoundHandler((request, reply) => {
    const error = new AppError('NOT_FOUND', authErrorMessages.NOT_FOUND ?? 'Not found.', 404);
    return reply.status(404).send(toErrorEnvelope(error, request.id));
  });

  app.get('/health/live', async () => ({ status: 'ok' }));

  return app;
}

export function buildServer(deps: BuildServerDeps): FastifyInstance {
  const app = createBaseServer();
  const now = deps.now ?? (() => new Date());

  app.register(cookie);
  registerOriginGuard(app, deps.env);

  app.get('/health/ready', async (_request, reply) => {
    try {
      await checkDatabase(deps.db);
      return { status: 'ok' };
    } catch {
      return reply.status(503).send({ status: 'unavailable' });
    }
  });

  const rateLimiter = new FixedWindowRateLimiter(30, 5 * 60 * 1000, () => now().getTime());
  const identityService = new IdentityService({
    db: deps.db,
    env: deps.env,
    identityProvider: deps.identityProvider,
    now,
  });

  registerIdentityRoutes(app, {
    env: deps.env,
    service: identityService,
    rateLimiter,
  });
  registerDebugRoutes(app, {
    env: deps.env,
    service: identityService,
    rateLimiter,
  });

  return app;
}
