import { CAPABILITIES, type Capability } from './capabilities.js';

export const SYSTEM_ROLES = ['admin', 'qa', 'member'] as const;
export type SystemRole = (typeof SYSTEM_ROLES)[number];

export const PROJECT_ROLES = ['manager', 'member', 'viewer'] as const;
export type ProjectRole = (typeof PROJECT_ROLES)[number];

export const PROJECT_GRANTS = ['schedule:read'] as const;
export type ProjectGrant = (typeof PROJECT_GRANTS)[number];

export const SYSTEM_ROLE_CAPABILITIES: Record<SystemRole, readonly Capability[]> = {
  admin: CAPABILITIES,
  qa: [
    'project:read',
    'request:read',
    'request:create',
    'request:update',
    'request:cancel',
    'request:accept',
    'schedule:read',
    'schedule:manage',
    'server_queue:read',
    'server_queue:manage',
    'member:read',
  ],
  member: ['member:read'],
};

export const PROJECT_ROLE_CAPABILITIES: Record<ProjectRole, readonly Capability[]> = {
  manager: [
    'project:read',
    'project:update',
    'project:link:manage',
    'project:member:manage',
    'request:read',
    'request:create',
    'request:update',
    'request:cancel',
    'schedule:read',
  ],
  member: [
    'project:read',
    'request:read',
    'request:create',
    'request:update',
    'request:cancel',
    'schedule:read',
  ],
  viewer: ['project:read', 'request:read', 'schedule:read'],
};
