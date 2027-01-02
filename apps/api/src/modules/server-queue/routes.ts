import multipart from '@fastify/multipart';
import {
  apiErrorSchema,
  blockServerRunSchema,
  cancelServerRunSchema,
  completeServerRunSchema,
  evidenceFileSchema,
  evidenceListResponseSchema,
  paginationQuerySchema,
  queueReorderResultSchema,
  reorderConfirmSchema,
  reorderPreviewSchema,
  requeueServerRunSchema,
  serverQueueQuerySchema,
  serverQueueResponseSchema,
  serverRunActionResponseSchema,
  serverRunDetailSchema,
  serverRunHistoryResponseSchema,
  startServerRunSchema,
} from '@aether/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { apiError } from '../../lib/errors.js';
import type { AuthUser, IdentityService } from '../identity/index.js';
import { EVIDENCE_MAX_BYTES, type ServerQueueService } from './service.js';

export interface ServerQueueRouteDeps {
  identityService: IdentityService;
  service: ServerQueueService;
}

const runIdParamsSchema = z.object({ id: z.string().min(1) });
const evidenceIdParamsSchema = z.object({ id: z.string().min(1) });

const errorResponses = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
  409: apiErrorSchema,
} as const;

export function registerServerQueueRoutes(app: FastifyInstance, deps: ServerQueueRouteDeps): void {
  void app.register(multipart, {
    // Đặt cao hơn giới hạn nghiệp vụ 1 byte: tầng đếm trong service chặn >MAX trước
    // khi plugin kịp cắt âm thầm đúng tại MAX (xem uploadEvidence).
    limits: { fileSize: EVIDENCE_MAX_BYTES + 1, files: 1 },
  });
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  async function requireUser(request: FastifyRequest): Promise<AuthUser> {
    return deps.identityService.authenticateSessionFromCookieHeader(request.headers.cookie);
  }

  typedApp.get(
    '/api/v1/server-queue',
    {
      schema: {
        tags: ['server-queue'],
        summary: 'View the server queue in a time range (server_queue:read)',
        querystring: serverQueueQuerySchema,
        response: { 200: serverQueueResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.getQueue(user, request.query);
    },
  );

  typedApp.post(
    '/api/v1/server-queue/reorder/preview',
    {
      schema: {
        tags: ['server-queue'],
        summary: 'Preview a queue reorder without writing (server_queue:manage)',
        body: reorderPreviewSchema,
        response: { 200: queueReorderResultSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.reorderPreview(user, request.body);
    },
  );

  typedApp.post(
    '/api/v1/server-queue/reorder',
    {
      schema: {
        tags: ['server-queue'],
        summary: 'Confirm a queue reorder with expected queue version (server_queue:manage)',
        body: reorderConfirmSchema,
        response: { 200: queueReorderResultSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.reorder(user, request.body, request.id);
    },
  );

  typedApp.get(
    '/api/v1/server-runs/:id',
    {
      schema: {
        tags: ['server-queue'],
        summary: 'Server run detail; queue fields stripped without server_queue:read',
        params: runIdParamsSchema,
        response: { 200: serverRunDetailSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.getRun(user, request.params.id);
    },
  );

  typedApp.get(
    '/api/v1/requests/:id/server-run',
    {
      schema: {
        tags: ['server-queue'],
        summary: 'Server run of a request; queue fields stripped without server_queue:read',
        params: runIdParamsSchema,
        response: { 200: serverRunDetailSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.getRunByRequest(user, request.params.id);
    },
  );

  typedApp.get(
    '/api/v1/server-runs/:id/history',
    {
      schema: {
        tags: ['server-queue'],
        summary: 'Server run event history',
        params: runIdParamsSchema,
        querystring: paginationQuerySchema,
        response: { 200: serverRunHistoryResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.getRunHistory(user, request.params.id, request.query);
    },
  );

  typedApp.post(
    '/api/v1/server-runs/:id/start',
    {
      schema: {
        tags: ['server-queue'],
        summary: 'Start a due head-of-lane server run (server_queue:manage)',
        params: runIdParamsSchema,
        body: startServerRunSchema,
        response: { 200: serverRunActionResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.startRun(user, request.params.id, request.body, request.id);
    },
  );

  typedApp.post(
    '/api/v1/server-runs/:id/block',
    {
      schema: {
        tags: ['server-queue'],
        summary: 'Block a running server run with a reason (server_queue:manage)',
        params: runIdParamsSchema,
        body: blockServerRunSchema,
        response: { 200: serverRunActionResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.blockRun(user, request.params.id, request.body, request.id);
    },
  );

  typedApp.post(
    '/api/v1/server-runs/:id/requeue',
    {
      schema: {
        tags: ['server-queue'],
        summary: 'Return a blocked run to the end of the queue (server_queue:manage)',
        params: runIdParamsSchema,
        body: requeueServerRunSchema,
        response: { 200: serverRunActionResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.requeueRun(user, request.params.id, request.body, request.id);
    },
  );

  typedApp.post(
    '/api/v1/server-runs/:id/complete',
    {
      schema: {
        tags: ['server-queue'],
        summary: 'Complete a running server run (server_queue:manage)',
        params: runIdParamsSchema,
        body: completeServerRunSchema,
        response: { 200: serverRunActionResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.completeRun(user, request.params.id, request.body, request.id);
    },
  );

  typedApp.get(
    '/api/v1/server-runs/:id/evidence',
    {
      schema: {
        tags: ['server-queue'],
        summary: 'List evidence files of a server run',
        params: runIdParamsSchema,
        response: { 200: evidenceListResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.listEvidence(user, request.params.id);
    },
  );

  typedApp.post(
    '/api/v1/server-runs/:id/evidence',
    {
      schema: {
        tags: ['server-queue'],
        summary: 'Upload an evidence file (multipart, server_queue:manage)',
        params: runIdParamsSchema,
        response: { 201: evidenceFileSchema, ...errorResponses },
      },
    },
    async (request, reply) => {
      const user = await requireUser(request);
      const data = await request.file();
      if (!data) {
        throw apiError('VALIDATION_ERROR', 400, {
          fieldErrors: { file: ['Vui lòng chọn tệp bằng chứng.'] },
        });
      }
      let truncated = false;
      data.file.on('limit', () => {
        truncated = true;
      });
      const created = await deps.service.uploadEvidence(
        user,
        request.params.id,
        { filename: data.filename, stream: data.file, wasTruncated: () => truncated },
        request.id,
      );
      return reply.status(201).send(created);
    },
  );

  typedApp.get(
    '/api/v1/evidence/:id/download',
    {
      schema: {
        tags: ['server-queue'],
        summary: 'Download an evidence file through the authenticated API',
        params: evidenceIdParamsSchema,
        response: { ...errorResponses },
      },
    },
    async (request, reply) => {
      const user = await requireUser(request);
      const { stream, filename, mimeType, sizeBytes } = await deps.service.downloadEvidence(
        user,
        request.params.id,
      );
      // Tải nhị phân ngoài schema JSON của route có kiểu.
      reply.hijack();
      reply.raw.writeHead(200, {
        'content-type': mimeType,
        'content-length': sizeBytes,
        'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      });
      stream.pipe(reply.raw);
      return reply;
    },
  );

  typedApp.post(
    '/api/v1/server-runs/:id/cancel',
    {
      schema: {
        tags: ['server-queue'],
        summary: 'Cancel a queued/scheduled/blocked run and its request (request:cancel)',
        params: runIdParamsSchema,
        body: cancelServerRunSchema,
        response: { 200: serverRunActionResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.cancelRun(user, request.params.id, request.body, request.id);
    },
  );
}
