import {
  apiErrorSchema,
  blockServerRunSchema,
  cancelServerRunSchema,
  completeServerRunSchema,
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
import type { AuthUser, IdentityService } from '../identity/index.js';
import type { ServerQueueService } from './service.js';

export interface ServerQueueRouteDeps {
  identityService: IdentityService;
  service: ServerQueueService;
}

const runIdParamsSchema = z.object({ id: z.string().min(1) });

const errorResponses = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
  409: apiErrorSchema,
} as const;

export function registerServerQueueRoutes(app: FastifyInstance, deps: ServerQueueRouteDeps): void {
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
