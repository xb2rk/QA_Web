import {
  getActorCapabilities,
  getProjectCapabilities,
  type AccessActor,
  type ProjectGrant,
  type ProjectRole,
} from '@aether/access';
import type { MeResponse } from '@aether/contracts';
import type { AuthUser } from '../identity/index.js';

export interface AccessibleProject {
  id: string;
  name: string;
  role: ProjectRole;
  grants: readonly ProjectGrant[];
}

export type AccessibleProjectLoader = (userId: string) => Promise<AccessibleProject[]>;

const emptyProjectLoader: AccessibleProjectLoader = async () => [];

export class AccessService {
  constructor(private readonly loadProjects: AccessibleProjectLoader = emptyProjectLoader) {}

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
        name: project.name,
        role: project.role,
        grants: [...project.grants],
        permissions: getProjectCapabilities(actor, project.id),
      })),
    };
  }
}
