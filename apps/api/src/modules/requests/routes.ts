import {
  acceptRequestSchema,
  apiErrorSchema,
  cancelRequestSchema,
  completeRequestSchema,
  createRequestSchema,
  listRequestsQuerySchema,
  paginationQuerySchema,
  projectListRequestsQuerySchema,
  requestDetailSchema,
  requestHistoryResponseSchema,
  requestListResponseSchema,
  updateRequestSchema,
} from '@aether/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AuthUser, IdentityService } from '../identity/index.js';
import type { RequestsService } from './service.js';

export interface RequestsRouteDeps {
  identityService: IdentityService;
  service: RequestsService;
}

const requestIdParamsSchema = z.object({ requestId: z.string().min(1) });
const projectIdParamsSchema = z.object({ projectId: z.string().min(1) });

const errorResponses = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
  409: apiErrorSchema,
} as const;

export function registerRequestsRoutes(app: FastifyInstance, deps: RequestsRouteDeps): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  async function requireUser(request: FastifyRequest): Promise<AuthUser> {
    return deps.identityService.authenticateSessionFromCookieHeader(request.headers.cookie);
  }

  typedApp.get(
    '/api/v1/requests',
    {
      schema: {
        tags: ['requests'],
        summary: 'List requests across all projects (QA/Admin)',
        querystring: listRequestsQuerySchema,
        response: { 200: requestListResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.listGlobal(user, request.query);
    },
  );

  typedApp.post(
    '/api/v1/requests',
    {
      schema: {
        tags: ['requests'],
        summary: 'Create a QA or Server request',
        body: createRequestSchema,
        response: { 201: requestDetailSchema, ...errorResponses },
      },
    },
    async (request, reply) => {
      const user = await requireUser(request);
      const created = await deps.service.createRequest(user, request.body, request.id);
      return reply.status(201).send(created);
    },
  );

  typedApp.get(
    '/api/v1/requests/:requestId',
    {
      schema: {
        tags: ['requests'],
        summary: 'Get a request visible to the current user',
        params: requestIdParamsSchema,
        response: { 200: requestDetailSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.getRequest(user, request.params.requestId);
    },
  );

  typedApp.patch(
    '/api/v1/requests/:requestId',
    {
      schema: {
        tags: ['requests'],
        summary: 'Update a request (revision-checked)',
        params: requestIdParamsSchema,
        body: updateRequestSchema,
        response: { 200: requestDetailSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.updateRequest(user, request.params.requestId, request.body, request.id);
    },
  );

  typedApp.post(
    '/api/v1/requests/:requestId/accept',
    {
      schema: {
        tags: ['requests'],
        summary: 'Accept a QA request (QA/Admin)',
        params: requestIdParamsSchema,
        body: acceptRequestSchema,
        response: { 200: requestDetailSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.acceptRequest(user, request.params.requestId, request.body, request.id);
    },
  );

  typedApp.post(
    '/api/v1/requests/:requestId/complete',
    {
      schema: {
        tags: ['requests'],
        summary: 'Complete a QA request with completed sessions',
        params: requestIdParamsSchema,
        body: completeRequestSchema,
        response: { 200: requestDetailSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.completeRequest(user, request.params.requestId, request.body, request.id);
    },
  );

  typedApp.post(
    '/api/v1/requests/:requestId/cancel',
    {
      schema: {
        tags: ['requests'],
        summary: 'Cancel a request with a required reason',
        params: requestIdParamsSchema,
        body: cancelRequestSchema,
        response: { 200: requestDetailSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.cancelRequest(user, request.params.requestId, request.body, request.id);
    },
  );

  typedApp.get(
    '/api/v1/requests/:requestId/history',
    {
      schema: {
        tags: ['requests'],
        summary: 'List request history events',
        params: requestIdParamsSchema,
        querystring: paginationQuerySchema,
        response: { 200: requestHistoryResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.getHistory(
        user,
        request.params.requestId,
        request.query.page,
        request.query.pageSize,
      );
    },
  );

  typedApp.get(
    '/api/v1/projects/:projectId/requests',
    {
      schema: {
        tags: ['requests'],
        summary: 'List requests of a project',
        params: projectIdParamsSchema,
        querystring: projectListRequestsQuerySchema,
        response: { 200: requestListResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.listForProject(user, request.params.projectId, request.query);
    },
  );
}
