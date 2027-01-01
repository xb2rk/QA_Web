import {
  getActorCapabilities,
  getProjectCapabilities,
  type AccessActor,
  type ProjectGrant,
  type ProjectRole,
} from '@aether/access';
import type { MeResponse, ProjectQaPosition, ProjectStatus } from '@aether/contracts';
import type { AuthUser } from '../identity/index.js';

export interface AccessibleProject {
  id: string;
  code: string;
  name: string;
  status: ProjectStatus;
  title: string | null;
  role: ProjectRole;
  grants: readonly ProjectGrant[];
  isPic: boolean;
  qaPosition: ProjectQaPosition | null;
}

export type AccessibleProjectLoader = (userId: string) => Promise<AccessibleProject[]>;

export class AccessService {
  constructor(private readonly loadProjects: AccessibleProjectLoader) {}

  async getMe(user: AuthUser): Promise<MeResponse> {
    const projects = await this.loadProjects(user.id);
    const actor: AccessActor = {
      userId: user.id,
      systemRole: user.systemRole,
      memberships: projects.map((project) => ({
        projectId: project.id,
        role: project.role,
        grants: project.grants,
      })),
    };

    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        systemRole: user.systemRole,
        status: user.status,
      },
      permissions: getActorCapabilities(actor),
      projects: projects.map((project) => ({
        id: project.id,
        code: project.code,
        name: project.name,
        status: project.status,
        title: project.title,
        role: project.role,
        grants: [...project.grants],
        isPic: project.isPic,
        qaPosition: project.qaPosition,
        permissions: getProjectCapabilities(actor, project.id),
      })),
    };
  }
}
