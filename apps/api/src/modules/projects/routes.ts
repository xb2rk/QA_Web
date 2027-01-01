import {
  addProjectMemberRequestSchema,
  apiErrorSchema,
  createProjectLinkRequestSchema,
  createProjectRequestSchema,
  listResponseSchema,
  paginationQuerySchema,
  projectLinkSchema,
  projectMemberSchema,
  projectSchema,
  projectSummarySchema,
  setProjectGrantRequestSchema,
  setProjectPicRequestSchema,
  setProjectQaPositionsRequestSchema,
  updateProjectLinkRequestSchema,
  updateProjectMemberRequestSchema,
  updateProjectRequestSchema,
} from '@aether/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AuthUser, IdentityService } from '../identity/index.js';
import type { ProjectsService } from './service.js';

export interface ProjectsRouteDeps {
  identityService: IdentityService;
  service: ProjectsService;
}

const projectIdParamsSchema = z.object({ projectId: z.string().min(1) });
const projectLinkParamsSchema = z.object({
  projectId: z.string().min(1),
  linkId: z.string().min(1),
});
const memberParamsSchema = z.object({
  projectId: z.string().min(1),
  userId: z.string().min(1),
});

const listProjectsQuerySchema = paginationQuerySchema.extend({
  includeArchived: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export function registerProjectsRoutes(app: FastifyInstance, deps: ProjectsRouteDeps): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  async function requireUser(request: FastifyRequest): Promise<AuthUser> {
    return deps.identityService.authenticateSessionFromCookieHeader(request.headers.cookie);
  }

  typedApp.get(
    '/api/v1/projects',
    {
      schema: {
        tags: ['projects'],
        summary: 'List projects visible to the current user',
        querystring: listProjectsQuerySchema,
        response: {
          200: listResponseSchema(projectSummarySchema),
          401: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.listProjects(user, {
        page: request.query.page,
        pageSize: request.query.pageSize,
        search: request.query.search,
        includeArchived: request.query.includeArchived ?? false,
      });
    },
  );

  typedApp.post(
    '/api/v1/projects',
    {
      schema: {
        tags: ['projects'],
        summary: 'Create a project (Admin only)',
        body: createProjectRequestSchema,
        response: {
          201: projectSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(request);
      const project = await deps.service.createProject(user, request.body, request.id);
      return reply.status(201).send(project);
    },
  );

  typedApp.get(
    '/api/v1/projects/:projectId',
    {
      schema: {
        tags: ['projects'],
        summary: 'Get a project visible to the current user',
        params: projectIdParamsSchema,
        response: {
          200: projectSchema,
          401: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.getProject(user, request.params.projectId);
    },
  );

  typedApp.patch(
    '/api/v1/projects/:projectId',
    {
      schema: {
        tags: ['projects'],
        summary: 'Update project information',
        params: projectIdParamsSchema,
        body: updateProjectRequestSchema,
        response: {
          200: projectSchema,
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
      return deps.service.updateProject(user, request.params.projectId, request.body, request.id);
    },
  );

  typedApp.post(
    '/api/v1/projects/:projectId/archive',
    {
      schema: {
        tags: ['projects'],
        summary: 'Archive a project (Admin only)',
        params: projectIdParamsSchema,
        response: {
          200: projectSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.archiveProject(user, request.params.projectId, request.id);
    },
  );

  typedApp.post(
    '/api/v1/projects/:projectId/restore',
    {
      schema: {
        tags: ['projects'],
        summary: 'Restore an archived project (Admin only)',
        params: projectIdParamsSchema,
        response: {
          200: projectSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.restoreProject(user, request.params.projectId, request.id);
    },
  );

  typedApp.get(
    '/api/v1/projects/:projectId/links',
    {
      schema: {
        tags: ['projects'],
        summary: 'List project links',
        params: projectIdParamsSchema,
        querystring: paginationQuerySchema,
        response: {
          200: listResponseSchema(projectLinkSchema),
          401: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.listLinks(user, request.params.projectId, request.query);
    },
  );

  typedApp.post(
    '/api/v1/projects/:projectId/links',
    {
      schema: {
        tags: ['projects'],
        summary: 'Add a project link',
        params: projectIdParamsSchema,
        body: createProjectLinkRequestSchema,
        response: {
          201: projectLinkSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(request);
      const link = await deps.service.createLink(
        user,
        request.params.projectId,
        request.body,
        request.id,
      );
      return reply.status(201).send(link);
    },
  );

  typedApp.patch(
    '/api/v1/projects/:projectId/links/:linkId',
    {
      schema: {
        tags: ['projects'],
        summary: 'Update a project link',
        params: projectLinkParamsSchema,
        body: updateProjectLinkRequestSchema,
        response: {
          200: projectLinkSchema,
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
      return deps.service.updateLink(
        user,
        request.params.projectId,
        request.params.linkId,
        request.body,
        request.id,
      );
    },
  );

  typedApp.delete(
    '/api/v1/projects/:projectId/links/:linkId',
    {
      schema: {
        tags: ['projects'],
        summary: 'Delete a project link (soft)',
        params: projectLinkParamsSchema,
        response: {
          204: z.null(),
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(request);
      await deps.service.deleteLink(
        user,
        request.params.projectId,
        request.params.linkId,
        request.id,
      );
      return reply.status(204).send(null);
    },
  );

  typedApp.get(
    '/api/v1/projects/:projectId/members',
    {
      schema: {
        tags: ['projects'],
        summary: 'List project members',
        params: projectIdParamsSchema,
        querystring: paginationQuerySchema,
        response: {
          200: listResponseSchema(projectMemberSchema),
          401: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.listMembers(user, request.params.projectId, request.query);
    },
  );

  typedApp.post(
    '/api/v1/projects/:projectId/members',
    {
      schema: {
        tags: ['projects'],
        summary: 'Add a user to the project by email',
        params: projectIdParamsSchema,
        body: addProjectMemberRequestSchema,
        response: {
          201: projectMemberSchema,
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(request);
      const member = await deps.service.addMember(
        user,
        request.params.projectId,
        request.body,
        request.id,
      );
      return reply.status(201).send(member);
    },
  );

  typedApp.patch(
    '/api/v1/projects/:projectId/members/:userId',
    {
      schema: {
        tags: ['projects'],
        summary: 'Change a project member role',
        params: memberParamsSchema,
        body: updateProjectMemberRequestSchema,
        response: {
          200: projectMemberSchema,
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
      return deps.service.updateMemberRole(
        user,
        request.params.projectId,
        request.params.userId,
        request.body.role,
        request.id,
      );
    },
  );

  typedApp.delete(
    '/api/v1/projects/:projectId/members/:userId',
    {
      schema: {
        tags: ['projects'],
        summary: 'Remove a user from the project',
        params: memberParamsSchema,
        response: {
          204: z.null(),
          400: apiErrorSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
          409: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(request);
      await deps.service.removeMember(
        user,
        request.params.projectId,
        request.params.userId,
        request.id,
      );
      return reply.status(204).send(null);
    },
  );

  typedApp.put(
    '/api/v1/projects/:projectId/members/:userId/grants',
    {
      schema: {
        tags: ['projects'],
        summary: 'Grant or revoke a project member grant',
        params: memberParamsSchema,
        body: setProjectGrantRequestSchema,
        response: {
          200: projectMemberSchema,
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
      return deps.service.setMemberGrant(
        user,
        request.params.projectId,
        request.params.userId,
        request.body,
        request.id,
      );
    },
  );

  typedApp.put(
    '/api/v1/projects/:projectId/pic',
    {
      schema: {
        tags: ['projects'],
        summary: 'Assign or clear the project PIC',
        params: projectIdParamsSchema,
        body: setProjectPicRequestSchema,
        response: {
          200: projectSchema,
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
      return deps.service.setPic(user, request.params.projectId, request.body, request.id);
    },
  );

  typedApp.put(
    '/api/v1/projects/:projectId/qa-positions',
    {
      schema: {
        tags: ['projects'],
        summary: 'Assign primary and secondary QA for the project',
        params: projectIdParamsSchema,
        body: setProjectQaPositionsRequestSchema,
        response: {
          200: projectSchema,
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
      return deps.service.setQaPositions(user, request.params.projectId, request.body, request.id);
    },
  );
}
