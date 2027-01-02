import {
  apiErrorSchema,
  cancelQaSessionSchema,
  completeQaSessionSchema,
  createQaSessionSchema,
  qaAssigneeListResponseSchema,
  qaSessionListResponseSchema,
  qaSessionSchema,
  scheduleQuerySchema,
  scheduleResponseSchema,
  updateQaSessionSchema,
} from '@aether/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AuthUser, IdentityService } from '../identity/index.js';
import type { SessionsService } from './service.js';

export interface SessionsRouteDeps {
  identityService: IdentityService;
  service: SessionsService;
}

const requestIdParamsSchema = z.object({ requestId: z.string().min(1) });
const sessionIdParamsSchema = z.object({ sessionId: z.string().min(1) });

const errorResponses = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
  409: apiErrorSchema,
} as const;

export function registerSessionsRoutes(app: FastifyInstance, deps: SessionsRouteDeps): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  async function requireUser(request: FastifyRequest): Promise<AuthUser> {
    return deps.identityService.authenticateSessionFromCookieHeader(request.headers.cookie);
  }

  typedApp.get(
    '/api/v1/qa-assignees',
    {
      schema: {
        tags: ['sessions'],
        summary: 'List active QA/Admin users assignable to QA sessions',
        response: { 200: qaAssigneeListResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.listAssignees(user);
    },
  );

  typedApp.get(
    '/api/v1/requests/:requestId/sessions',
    {
      schema: {
        tags: ['sessions'],
        summary: 'List QA sessions of a request',
        params: requestIdParamsSchema,
        response: { 200: qaSessionListResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.listSessions(user, request.params.requestId);
    },
  );

  typedApp.post(
    '/api/v1/requests/:requestId/sessions',
    {
      schema: {
        tags: ['sessions'],
        summary: 'Create a QA session (schedule:manage, idempotent)',
        params: requestIdParamsSchema,
        body: createQaSessionSchema,
        response: { 201: qaSessionSchema, ...errorResponses },
      },
    },
    async (request, reply) => {
      const user = await requireUser(request);
      const created = await deps.service.createSession(
        user,
        request.params.requestId,
        request.body,
        request.id,
      );
      return reply.status(201).send(created);
    },
  );

  typedApp.patch(
    '/api/v1/qa-sessions/:sessionId',
    {
      schema: {
        tags: ['sessions'],
        summary: 'Update a QA session (revision-checked)',
        params: sessionIdParamsSchema,
        body: updateQaSessionSchema,
        response: { 200: qaSessionSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.updateSession(user, request.params.sessionId, request.body, request.id);
    },
  );

  typedApp.post(
    '/api/v1/qa-sessions/:sessionId/complete',
    {
      schema: {
        tags: ['sessions'],
        summary: 'Complete a QA session',
        params: sessionIdParamsSchema,
        body: completeQaSessionSchema,
        response: { 200: qaSessionSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.completeSession(user, request.params.sessionId, request.body, request.id);
    },
  );

  typedApp.post(
    '/api/v1/qa-sessions/:sessionId/cancel',
    {
      schema: {
        tags: ['sessions'],
        summary: 'Cancel a QA session with a required reason',
        params: sessionIdParamsSchema,
        body: cancelQaSessionSchema,
        response: { 200: qaSessionSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.cancelSession(user, request.params.sessionId, request.body, request.id);
    },
  );

  typedApp.get(
    '/api/v1/schedule',
    {
      schema: {
        tags: ['sessions'],
        summary: 'List QA sessions in a time range visible to the current user',
        querystring: scheduleQuerySchema,
        response: { 200: scheduleResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.getSchedule(user, request.query);
    },
  );
}
