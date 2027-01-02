import {
  apiErrorSchema,
  notificationListResponseSchema,
  notificationReadResponseSchema,
} from '@aether/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AuthUser, IdentityService } from '../identity/index.js';
import type { NotificationsService } from './service.js';

export interface NotificationsRouteDeps {
  identityService: IdentityService;
  service: NotificationsService;
}

const notificationIdParamsSchema = z.object({ id: z.string().min(1) });

const errorResponses = {
  401: apiErrorSchema,
  404: apiErrorSchema,
} as const;

export function registerNotificationsRoutes(
  app: FastifyInstance,
  deps: NotificationsRouteDeps,
): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  async function requireUser(request: FastifyRequest): Promise<AuthUser> {
    return deps.identityService.authenticateSessionFromCookieHeader(request.headers.cookie);
  }

  typedApp.get(
    '/api/v1/notifications',
    {
      schema: {
        tags: ['notifications'],
        summary: 'List my notifications with unread count (newest 50)',
        response: { 200: notificationListResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.list(user);
    },
  );

  typedApp.post(
    '/api/v1/notifications/read-all',
    {
      schema: {
        tags: ['notifications'],
        summary: 'Mark all my notifications as read',
        body: z.object({}).strict(),
        response: { 200: notificationReadResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.markAllRead(user);
    },
  );

  typedApp.post(
    '/api/v1/notifications/:id/read',
    {
      schema: {
        tags: ['notifications'],
        summary: 'Mark one of my notifications as read',
        params: notificationIdParamsSchema,
        body: z.object({}).strict(),
        response: { 200: notificationReadResponseSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.markRead(user, request.params.id);
    },
  );
}
