import { randomUUID } from 'node:crypto';
import type { ApiEnv } from '@aether/config';
import { apiErrorMessages, healthResponseSchema } from '@aether/contracts';
import { checkDatabase, type Database } from '@aether/db';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { registerApiModules, type ApiModuleDeps } from './app/modules.js';
import { registerOpenApi } from './app/openapi.js';
import { registerSpaFallback } from './app/spa.js';
import { AppError, toErrorEnvelope } from './lib/errors.js';
import { registerOriginGuard } from './lib/origin.js';
import type { AccessService } from './modules/access/index.js';

export interface BuildServerDeps {
  env: ApiEnv;
  db: Database;
  identityProvider: ApiModuleDeps['identityProvider'];
  now?: () => Date;
  loadProjects?: ConstructorParameters<typeof AccessService>[0];
  logger?: boolean;
}

export function createBaseServer(options?: { logger?: boolean }): FastifyInstance {
  const logger = options?.logger
    ? {
        level: process.env.LOG_LEVEL ?? 'info',
        redact: {
          paths: [
            'req.headers.authorization',
            'req.headers.cookie',
            'req.headers["set-cookie"]',
            'req.body.password',
            'req.body.token',
            'req.body.secret',
          ],
          censor: '[REDACTED]',
        },
      }
    : false;

  const app = Fastify({
    logger,
    genReqId: () => randomUUID(),
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // Đăng ký đầu tiên để mọi response (kể cả health) đều có security headers.
  // Hàm này đồng bộ nên không await; Fastify xếp hàng plugin theo thứ tự gọi
  // và chỉ boot khi listen/inject/ready.
  app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'same-origin' },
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

    return reply.status(statusCode).send({
      error: { code, message: apiErrorMessages[code], requestId: request.id },
    });
  });

  // Not-found handler do buildServer đặt đúng một lần (app/spa.ts):
  // Fastify cấm gọi setNotFoundHandler hai lần cùng một prefix.
  app.get('/health/live', async () => ({ status: 'ok' }));

  return app;
}

export async function buildServer(deps: BuildServerDeps): Promise<FastifyInstance> {
  const app = createBaseServer({ logger: deps.logger ?? false });
  const now = deps.now ?? (() => new Date());

  await app.register(cookie);
  registerOriginGuard(app, deps.env);
  await registerOpenApi(app, deps.env);

  app.get(
    '/health/ready',
    {
      schema: {
        tags: ['health'],
        summary: 'Check database readiness',
        response: {
          200: healthResponseSchema,
          503: healthResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      try {
        await checkDatabase(deps.db);
        return { status: 'ok' };
      } catch {
        return reply.status(503).send({ status: 'unavailable' });
      }
    },
  );

  registerApiModules(app, {
    env: deps.env,
    db: deps.db,
    identityProvider: deps.identityProvider,
    now,
    loadProjects: deps.loadProjects,
  });
  await registerSpaFallback(app, deps.env);

  return app;
}
