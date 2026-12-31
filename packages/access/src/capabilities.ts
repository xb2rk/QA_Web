export const CAPABILITIES = [
  'project:read',
  'project:create',
  'project:update',
  'project:link:manage',
  'project:member:manage',
  'project:archive',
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
  'user:manage',
  'audit:read',
  'settings:manage',
] as const;

export type Capability = (typeof CAPABILITIES)[number];
