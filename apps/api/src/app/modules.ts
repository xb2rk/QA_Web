import type { ApiEnv } from '@aether/config';
import type { Database } from '@aether/db';
import type { FastifyInstance } from 'fastify';
import { FixedWindowRateLimiter } from '../lib/rate-limit.js';
import { LocalFileStorage } from '../lib/storage.js';
import { AccessService, registerAccessRoutes } from '../modules/access/index.js';
import {
  AuditService,
  registerAuditRoutes,
  registerUserAdminRoutes,
  UserAdminService,
} from '../modules/admin/index.js';
import { registerDebugRoutes } from '../modules/debug/index.js';
import {
  IdentityService,
  registerIdentityRoutes,
  type IdentityProvider,
} from '../modules/identity/index.js';
import {
  NotificationsService,
  registerNotificationsRoutes,
} from '../modules/notifications/index.js';
import {
  loadAccessibleProjects,
  ProjectsService,
  registerProjectsRoutes,
} from '../modules/projects/index.js';
import { registerRequestsRoutes, RequestsService } from '../modules/requests/index.js';
import { registerServerQueueRoutes, ServerQueueService } from '../modules/server-queue/index.js';
import { registerSessionsRoutes, SessionsService } from '../modules/sessions/index.js';

export interface ApiModuleDeps {
  env: ApiEnv;
  db: Database;
  identityProvider: IdentityProvider | null;
  now: () => Date;
  loadProjects?: ConstructorParameters<typeof AccessService>[0] | undefined;
}

export function registerApiModules(app: FastifyInstance, deps: ApiModuleDeps): void {
  const rateLimiter = new FixedWindowRateLimiter(30, 5 * 60 * 1000, () => deps.now().getTime());
  const identityService = new IdentityService({
    db: deps.db,
    env: deps.env,
    identityProvider: deps.identityProvider,
    now: deps.now,
  });
  const loadProjects =
    deps.loadProjects ?? ((userId: string) => loadAccessibleProjects(deps.db, userId));
  const accessService = new AccessService(loadProjects);

  registerIdentityRoutes(app, {
    env: deps.env,
    service: identityService,
    rateLimiter,
  });
  registerProjectsRoutes(app, {
    identityService,
    service: new ProjectsService(deps.db, deps.now),
  });
  const serverQueueService = new ServerQueueService(
    deps.db,
    deps.now,
    new LocalFileStorage(deps.env.STORAGE_LOCAL_DIR),
  );
  registerRequestsRoutes(app, {
    identityService,
    service: new RequestsService(deps.db, deps.now, serverQueueService),
  });
  registerSessionsRoutes(app, {
    identityService,
    service: new SessionsService(deps.db, deps.now),
  });
  registerServerQueueRoutes(app, {
    identityService,
    service: serverQueueService,
  });
  registerUserAdminRoutes(app, {
    identityService,
    service: new UserAdminService(deps.db, deps.env, deps.now),
  });
  registerAuditRoutes(app, {
    identityService,
    service: new AuditService(deps.db),
  });
  registerAccessRoutes(app, {
    identityService,
    accessService,
  });
  registerNotificationsRoutes(app, {
    identityService,
    service: new NotificationsService(deps.db, deps.now),
  });
  registerDebugRoutes(app, {
    env: deps.env,
    service: identityService,
    rateLimiter,
  });
}
