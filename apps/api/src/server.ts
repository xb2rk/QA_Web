import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ApiEnv } from '@aether/config';
import { apiErrorMessages, healthResponseSchema } from '@aether/contracts';
import { checkDatabase, type Database } from '@aether/db';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import fastifySwagger from '@fastify/swagger';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import {
  createJsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import { AppError, toErrorEnvelope } from './lib/errors.js';
import { registerOriginGuard } from './lib/origin.js';
import { FixedWindowRateLimiter } from './lib/rate-limit.js';
import { AccessService, registerAccessRoutes } from './modules/access/index.js';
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

  app.setNotFoundHandler((request, reply) => {
    const error = new AppError('NOT_FOUND', apiErrorMessages.NOT_FOUND, 404);
    return reply.status(404).send(toErrorEnvelope(error, request.id));
  });

  app.get('/health/live', async () => ({ status: 'ok' }));

  return app;
}

function resolveWebDistDir(env: ApiEnv): string | null {
  if (!env.WEB_DIST_DIR) return null;
  const dir = resolve(env.WEB_DIST_DIR);
  return existsSync(resolve(dir, 'index.html')) ? dir : null;
}

export async function buildServer(deps: BuildServerDeps): Promise<FastifyInstance> {
  const app = createBaseServer({ logger: deps.logger ?? false });
  const now = deps.now ?? (() => new Date());
  const webDistDir = resolveWebDistDir(deps.env);

  await app.register(cookie);
  registerOriginGuard(app, deps.env);

  const openApiEnabled = deps.env.APP_ENV !== 'production' && deps.env.OPENAPI_ENABLED;
  if (openApiEnabled) {
    const transform = createJsonSchemaTransform({ skipList: ['/health/ready'] });
    await app.register(fastifySwagger, {
      openapi: {
        info: {
          title: 'Aether API',
          version: '0.1.0',
          description: 'API nội bộ Aether theo hợp đồng Zod dùng chung FE/BE.',
        },
        servers: [{ url: '/api/v1' }],
        tags: [
          { name: 'auth', description: 'Đăng nhập, đăng xuất và phiên' },
          { name: 'identity', description: 'Người dùng hiện tại và quyền hiệu lực' },
          { name: 'debug', description: 'Công cụ phát triển ngoài production' },
        ],
      },
      transform: (data) => {
        const result = transform(data);
        if (result.url.startsWith('/api/v1/')) {
          return { ...result, url: result.url.slice('/api/v1'.length) };
        }
        return result;
      },
    });

    app.get('/api/v1/openapi.json', { schema: { hide: true } }, async () => app.swagger());
  }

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

  const rateLimiter = new FixedWindowRateLimiter(30, 5 * 60 * 1000, () => now().getTime());
  const identityService = new IdentityService({
    db: deps.db,
    env: deps.env,
    identityProvider: deps.identityProvider,
    now,
  });
  const accessService = new AccessService(deps.loadProjects);

  registerIdentityRoutes(app, {
    env: deps.env,
    service: identityService,
    rateLimiter,
  });
  registerAccessRoutes(app, {
    identityService,
    accessService,
  });
  registerDebugRoutes(app, {
    env: deps.env,
    service: identityService,
    rateLimiter,
  });

  if (webDistDir) {
    await app.register(fastifyStatic, { root: webDistDir, wildcard: false });

    app.setNotFoundHandler((request, reply) => {
      const path = request.url.split('?')[0] ?? '/';
      const isApiOrHealth =
        path === '/api' ||
        path.startsWith('/api/') ||
        path === '/health' ||
        path.startsWith('/health/');
      const acceptsHtml = (request.headers.accept ?? '').includes('text/html');
      const looksLikeAsset = /\.[a-zA-Z0-9]+$/.test(path);

      if (
        (request.method === 'GET' || request.method === 'HEAD') &&
        !isApiOrHealth &&
        !looksLikeAsset &&
        acceptsHtml
      ) {
        return reply.type('text/html; charset=utf-8').sendFile('index.html');
      }

      const error = new AppError('NOT_FOUND', apiErrorMessages.NOT_FOUND, 404);
      return reply.status(404).send(toErrorEnvelope(error, request.id));
    });
  }

  return app;
}
