import { CAPABILITIES, type Capability } from './capabilities.js';
import {
  PROJECT_ROLE_CAPABILITIES,
  PROJECT_GRANTS,
  SYSTEM_ROLE_CAPABILITIES,
  type ProjectGrant,
  type ProjectRole,
  type SystemRole,
} from './roles.js';

export type RequestStatus = 'submitted' | 'accepted' | 'completed' | 'cancelled';

export interface ProjectMembership {
  projectId: string;
  role: ProjectRole;
  grants: readonly ProjectGrant[];
}

export interface AccessActor {
  userId: string;
  systemRole: SystemRole;
  memberships: readonly ProjectMembership[];
}

export type AccessTarget =
  | { scope: 'global' }
  | { scope: 'project'; projectId: string }
  | {
      scope: 'request';
      projectId: string;
      ownerId: string;
      status: RequestStatus;
    };

type TargetScope = 'global' | 'project' | 'record' | 'any';

const CAPABILITY_TARGET_SCOPES: Record<Capability, TargetScope> = {
  'project:read': 'any',
  'project:create': 'global',
  'project:update': 'project',
  'project:link:manage': 'project',
  'project:member:manage': 'project',
  'project:archive': 'global',
  'request:read': 'any',
  'request:create': 'project',
  'request:update': 'record',
  'request:cancel': 'record',
  'request:accept': 'record',
  'schedule:read': 'any',
  'schedule:manage': 'any',
  'server_queue:read': 'global',
  'server_queue:manage': 'global',
  'member:read': 'global',
  'user:manage': 'global',
  'audit:read': 'global',
  'settings:manage': 'global',
};

function targetMatchesScope(required: TargetScope, target: AccessTarget): boolean {
  switch (required) {
    case 'global':
      return target.scope === 'global';
    case 'record':
      return target.scope === 'request';
    case 'project':
      return target.scope === 'project' || target.scope === 'request';
    case 'any':
      return true;
  }
}

function sortedCapabilities(capabilities: Set<Capability>): Capability[] {
  return CAPABILITIES.filter((capability) => capabilities.has(capability));
}

export function getActorCapabilities(actor: AccessActor): Capability[] {
  const granted = new Set<Capability>(SYSTEM_ROLE_CAPABILITIES[actor.systemRole]);

  for (const membership of actor.memberships) {
    for (const capability of PROJECT_ROLE_CAPABILITIES[membership.role]) {
      granted.add(capability);
    }
    for (const grant of membership.grants) {
      if ((PROJECT_GRANTS as readonly string[]).includes(grant)) {
        granted.add(grant as ProjectGrant);
      }
    }
  }

  return sortedCapabilities(granted);
}

export function getProjectCapabilities(actor: AccessActor, projectId: string): Capability[] {
  const granted = new Set<Capability>(SYSTEM_ROLE_CAPABILITIES[actor.systemRole]);
  const membership = actor.memberships.find((item) => item.projectId === projectId);

  if (membership) {
    for (const capability of PROJECT_ROLE_CAPABILITIES[membership.role]) {
      granted.add(capability);
    }
    for (const grant of membership.grants) {
      if ((PROJECT_GRANTS as readonly string[]).includes(grant)) {
        granted.add(grant as ProjectGrant);
      }
    }
  }

  return sortedCapabilities(granted);
}

/** Admin/QA hệ thống có phạm vi đọc toàn workspace; membership dự án không tạo phạm vi toàn cục. */
export function hasGlobalScope(actor: AccessActor): boolean {
  return actor.systemRole === 'admin' || actor.systemRole === 'qa';
}

/** Admin hệ thống là vai trò duy nhất được miễn một số chốt bảo vệ (vd quản lý cuối cùng). */
export function isSystemAdmin(actor: AccessActor): boolean {
  return actor.systemRole === 'admin';
}

/** Dự án archived chỉ Admin hệ thống còn đọc được (mọi mutation vẫn bị chặn ở tầng nghiệp vụ). */
export function canReadArchivedProject(actor: AccessActor): boolean {
  return isSystemAdmin(actor);
}

export function can(actor: AccessActor, capability: Capability, target: AccessTarget): boolean {
  if (!targetMatchesScope(CAPABILITY_TARGET_SCOPES[capability], target)) {
    return false;
  }

  if (SYSTEM_ROLE_CAPABILITIES[actor.systemRole].includes(capability)) {
    return true;
  }

  if (target.scope === 'global') {
    return false;
  }

  const membership = actor.memberships.find((item) => item.projectId === target.projectId);
  if (!membership) {
    return false;
  }

  if (capability === 'schedule:read' && membership.grants.includes('schedule:read')) {
    return true;
  }

  if (!PROJECT_ROLE_CAPABILITIES[membership.role].includes(capability)) {
    return false;
  }

  if (capability === 'request:update' || capability === 'request:cancel') {
    if (membership.role === 'member') {
      return (
        target.scope === 'request' &&
        target.ownerId === actor.userId &&
        target.status === 'submitted'
      );
    }
  }

  return true;
}
