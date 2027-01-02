export {
  clearAssignmentsForUser,
  findUserSummariesByIds,
  type UserSummary,
} from './assignment-queries.js';
export { listVisibleProjectsForMember } from './member-queries.js';
export type { MemberDetailProjectRow } from './member-queries.js';
export { loadAccessibleProjects } from './project-queries.js';
export { registerProjectsRoutes } from './routes.js';
export type { ProjectsRouteDeps } from './routes.js';
export { ProjectsService } from './service.js';
export type { ListProjectsQuery } from './service.js';
