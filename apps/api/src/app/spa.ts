import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ApiEnv } from '@aether/config';
import { apiErrorMessages } from '@aether/contracts';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { AppError, toErrorEnvelope } from '../lib/errors.js';

function resolveWebDistDir(env: ApiEnv): string | null {
  if (!env.WEB_DIST_DIR) return null;
  const dir = resolve(env.WEB_DIST_DIR);
  return existsSync(resolve(dir, 'index.html')) ? dir : null;
}

function sendApiNotFound(request: FastifyRequest, reply: FastifyReply): FastifyReply {
  const error = new AppError('NOT_FOUND', apiErrorMessages.NOT_FOUND, 404);
  return reply.status(404).send(toErrorEnvelope(error, request.id));
}

/**
 * Đặt not-found handler duy nhất của ứng dụng: SPA fallback khi có
 * WEB_DIST_DIR hợp lệ, ngược lại envelope lỗi API. Không đặt thêm
 * handler ở nơi khác vì Fastify cấm set hai lần cùng một prefix.
 */
export async function registerSpaFallback(app: FastifyInstance, env: ApiEnv): Promise<void> {
  const webDistDir = resolveWebDistDir(env);
  if (!webDistDir) {
    app.setNotFoundHandler(sendApiNotFound);
    return;
  }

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

    return sendApiNotFound(request, reply);
  });
}
