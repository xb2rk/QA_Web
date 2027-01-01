import {
  apiErrorSchema,
  auditListQuerySchema,
  auditLogEntrySchema,
  listResponseSchema,
} from '@aether/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { AuthUser, IdentityService } from '../identity/index.js';
import type { AuditService } from './service.js';

export interface AuditRouteDeps {
  identityService: IdentityService;
  service: AuditService;
}

export function registerAuditRoutes(app: FastifyInstance, deps: AuditRouteDeps): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  async function requireUser(request: FastifyRequest): Promise<AuthUser> {
    return deps.identityService.authenticateSessionFromCookieHeader(request.headers.cookie);
  }

  typedApp.get(
    '/api/v1/admin/audit',
    {
      schema: {
        tags: ['audit'],
        summary: 'List audit events (Admin only)',
        querystring: auditListQuerySchema,
        response: {
          200: listResponseSchema(auditLogEntrySchema),
          401: apiErrorSchema,
          403: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(request);
      return deps.service.listAudit(user, request.query);
    },
  );
}
