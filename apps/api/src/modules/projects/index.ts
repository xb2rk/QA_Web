export {
  findAssignmentConflicts,
  findUserSummariesByIds,
  listVisibleProjectsForMember,
  loadAccessibleProjects,
} from './queries.js';
export { registerProjectsRoutes } from './routes.js';
export type { ProjectsRouteDeps } from './routes.js';
export { ProjectsService } from './service.js';
export type { ListProjectsQuery } from './service.js';
