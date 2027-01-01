import { apiErrorSchema, meResponseSchema } from '@aether/contracts';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { IdentityService } from '../identity/index.js';
import type { AccessService } from './service.js';

export interface AccessRouteDeps {
  identityService: IdentityService;
  accessService: AccessService;
}

export function registerAccessRoutes(app: FastifyInstance, deps: AccessRouteDeps): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get(
    '/api/v1/me',
    {
      schema: {
        tags: ['identity'],
        summary: 'Current user and effective permissions',
        response: {
          200: meResponseSchema,
          401: apiErrorSchema,
        },
      },
    },
    async (request) => {
      const user = await deps.identityService.authenticateSessionFromCookieHeader(
        request.headers.cookie,
      );
      return deps.accessService.getMe(user);
    },
  );
}
