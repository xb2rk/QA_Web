import {
  accessRequestListQuerySchema,
  accessRequestSchema,
  adminUserSchema,
  apiErrorSchema,
  approveAccessRequestRequestSchema,
  listResponseSchema,
  rejectAccessRequestRequestSchema,
  memberDirectoryDetailSchema,
  memberDirectoryEntrySchema,
  memberDirectoryListQuerySchema,
  paginationQuerySchema,
  provisionUserRequestSchema,
  systemRoleSchema,
  updateAdminUserRequestSchema,
  userStatusSchema,
} from '@aether/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AuthUser, IdentityService } from '../identity/index.js';
import type { UserAdminService } from './user-service.js';

export interface UserAdminRouteDeps {
  identityService: IdentityService;
  service: UserAdminService;
}

const userIdParamsSchema = z.object({ userId: z.string().min(1) });
const accessRequestIdParamsSchema = z.object({ requestId: z.string().min(1) });

const adminUserListQuerySchema = paginationQuerySchema.extend({
  status: userStatusSchema.optional(),
  systemRole: systemRoleSchema.optional(),
});

export function registerUserAdminRoutes(app: FastifyInstance, deps: UserAdminRouteDeps): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  async function requireUser(request: FastifyRequest): Promise<AuthUser> {
    return deps.identityService.authenticateSessionFromCookieHeader(request.headers.cookie);
  }

  typedApp.get(
    '/api/v1/members',
    {
      schema: {
        tags: ['users'],
        summary: 'List active workspace members (directory)',
        querystring: memberDirectoryListQuerySchema,
        response: {
          200: listResponseSchema(memberDirectoryEntrySchema),
          401: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.listDirectory(user, request.query);
    },
  );

  typedApp.get(
    '/api/v1/members/:userId',
    {
      schema: {
        tags: ['users'],
        summary: 'Get a member profile visible to the current user',
        params: userIdParamsSchema,
        response: {
          200: memberDirectoryDetailSchema,
          401: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.getMemberDetail(user, request.params.userId);
    },
  );

  typedApp.get(
    '/api/v1/admin/access-requests',
    {
      schema: {
        tags: ['users'],
        summary: 'List self-service access requests (Admin only)',
        querystring: accessRequestListQuerySchema,
        response: {
          200: listResponseSchema(accessRequestSchema),
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.listAccessRequests(user, request.query);
    },
  );

  typedApp.post(
    '/api/v1/admin/access-requests/:requestId/approve',
    {
      schema: {
        tags: ['users'],
        summary: 'Approve an access request and provision the account (Admin only)',
        params: accessRequestIdParamsSchema,
        body: approveAccessRequestRequestSchema,
        response: {
          200: accessRequestSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.approveAccessRequest(
        user,
        request.params.requestId,
        request.body,
        request.id,
      );
    },
  );

  typedApp.post(
    '/api/v1/admin/access-requests/:requestId/reject',
    {
      schema: {
        tags: ['users'],
        summary: 'Reject an access request (Admin only)',
        params: accessRequestIdParamsSchema,
        body: rejectAccessRequestRequestSchema,
        response: {
          200: accessRequestSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.rejectAccessRequest(
        user,
        request.params.requestId,
        request.body,
        request.id,
      );
    },
  );

  typedApp.post(
    '/api/v1/admin/users',
    {
      schema: {
        tags: ['users'],
        summary: 'Provision a user account by email (Admin only)',
        body: provisionUserRequestSchema,
        response: {
          201: adminUserSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(request);
      const created = await deps.service.provisionUser(user, request.body, request.id);
      return reply.status(201).send(created);
    },
  );

  typedApp.get(
    '/api/v1/admin/users',
    {
      schema: {
        tags: ['users'],
        summary: 'List workspace users (Admin only)',
        querystring: adminUserListQuerySchema,
        response: {
          200: listResponseSchema(adminUserSchema),
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.listUsers(user, request.query);
    },
  );

  typedApp.patch(
    '/api/v1/admin/users/:userId',
    {
      schema: {
        tags: ['users'],
        summary: 'Update a user display name or system role (Admin only)',
        params: userIdParamsSchema,
        body: updateAdminUserRequestSchema,
        response: {
          200: adminUserSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.updateUser(user, request.params.userId, request.body, request.id);
    },
  );

  typedApp.post(
    '/api/v1/admin/users/:userId/lock',
    {
      schema: {
        tags: ['users'],
        summary: 'Lock a user and revoke all sessions (Admin only)',
        params: userIdParamsSchema,
        response: {
          200: adminUserSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.lockUser(user, request.params.userId, request.id);
    },
  );

  typedApp.post(
    '/api/v1/admin/users/:userId/unlock',
    {
      schema: {
        tags: ['users'],
        summary: 'Unlock a user account (Admin only)',
        params: userIdParamsSchema,
        response: {
          200: adminUserSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.unlockUser(user, request.params.userId, request.id);
    },
  );
}
