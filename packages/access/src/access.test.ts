import { describe, expect, it } from 'vitest';
import {
  CAPABILITIES,
  SYSTEM_ROLE_CAPABILITIES,
  can,
  canReadArchivedProject,
  getActorCapabilities,
  isSystemAdmin,
  getProjectCapabilities,
  hasGlobalScope,
  type AccessActor,
  type ProjectMembership,
} from './index.js';

function actor(
  systemRole: AccessActor['systemRole'],
  memberships: ProjectMembership[] = [],
  userId = 'user-1',
): AccessActor {
  return { userId, systemRole, memberships };
}

const globalTarget = { scope: 'global' } as const;
const projectTarget = (projectId: string) => ({ scope: 'project', projectId }) as const;
const requestTarget = (
  projectId: string,
  ownerId: string,
  status: 'submitted' | 'accepted' | 'completed' | 'cancelled' = 'submitted',
) => ({ scope: 'request', projectId, ownerId, status }) as const;

describe('capability registry and role bundles', () => {
  it('exposes every capability from the matrix once in registry order', () => {
    expect(new Set(CAPABILITIES).size).toBe(CAPABILITIES.length);
    expect(CAPABILITIES).toHaveLength(19);
    expect(CAPABILITIES).toContain('request:accept');
    expect(CAPABILITIES).toContain('settings:manage');
  });

  it('gives admin every capability and qa the workspace QA bundle', () => {
    expect(SYSTEM_ROLE_CAPABILITIES.admin).toEqual(CAPABILITIES);
    expect(SYSTEM_ROLE_CAPABILITIES.qa).not.toContain('project:create');
    expect(SYSTEM_ROLE_CAPABILITIES.qa).not.toContain('project:update');
    expect(SYSTEM_ROLE_CAPABILITIES.qa).not.toContain('user:manage');
    expect(SYSTEM_ROLE_CAPABILITIES.qa).not.toContain('audit:read');
    expect(SYSTEM_ROLE_CAPABILITIES.qa).not.toContain('settings:manage');
    expect(SYSTEM_ROLE_CAPABILITIES.qa).toEqual(
      expect.arrayContaining([
        'request:read',
        'request:accept',
        'schedule:read',
        'schedule:manage',
        'server_queue:read',
        'server_queue:manage',
        'member:read',
      ]),
    );
    expect(SYSTEM_ROLE_CAPABILITIES.member).toEqual(['member:read']);
  });
});

describe('global scope predicates', () => {
  it('hasGlobalScope đúng với Admin/QA hệ thống, sai với member kể cả khi có membership', () => {
    expect(hasGlobalScope(actor('admin'))).toBe(true);
    expect(hasGlobalScope(actor('qa'))).toBe(true);
    expect(hasGlobalScope(actor('member'))).toBe(false);
    expect(
      hasGlobalScope(actor('member', [{ projectId: 'p1', role: 'manager', grants: [] }])),
    ).toBe(false);
  });

  it('isSystemAdmin chỉ đúng với Admin hệ thống', () => {
    expect(isSystemAdmin(actor('admin'))).toBe(true);
    expect(isSystemAdmin(actor('qa'))).toBe(false);
    expect(isSystemAdmin(actor('member'))).toBe(false);
  });

  it('canReadArchivedProject chỉ đúng với Admin hệ thống', () => {
    expect(canReadArchivedProject(actor('admin'))).toBe(true);
    expect(canReadArchivedProject(actor('qa'))).toBe(false);
    expect(canReadArchivedProject(actor('member'))).toBe(false);
  });
});

describe('can() — admin and QA', () => {
  it('allows admin everywhere including global admin capabilities', () => {
    const admin = actor('admin');
    expect(can(admin, 'user:manage', globalTarget)).toBe(true);
    expect(can(admin, 'audit:read', globalTarget)).toBe(true);
    expect(can(admin, 'project:archive', globalTarget)).toBe(true);
    expect(can(admin, 'project:update', projectTarget('p1'))).toBe(true);
    expect(can(admin, 'request:accept', requestTarget('p1', 'someone'))).toBe(true);
    expect(can(admin, 'request:update', requestTarget('p1', 'someone', 'accepted'))).toBe(true);
  });

  it('grants QA workspace-wide request, schedule, queue and member capabilities', () => {
    const qa = actor('qa');
    expect(can(qa, 'request:read', globalTarget)).toBe(true);
    expect(can(qa, 'request:read', projectTarget('p1'))).toBe(true);
    expect(can(qa, 'request:accept', requestTarget('p1', 'someone'))).toBe(true);
    expect(can(qa, 'schedule:manage', globalTarget)).toBe(true);
    expect(can(qa, 'server_queue:read', globalTarget)).toBe(true);
    expect(can(qa, 'member:read', globalTarget)).toBe(true);
    expect(can(qa, 'project:read', projectTarget('p1'))).toBe(true);
  });

  it('denies QA project administration, user administration and audit capabilities', () => {
    const qa = actor('qa');
    expect(can(qa, 'project:create', globalTarget)).toBe(false);
    expect(can(qa, 'project:update', projectTarget('p1'))).toBe(false);
    expect(can(qa, 'project:link:manage', projectTarget('p1'))).toBe(false);
    expect(can(qa, 'project:member:manage', projectTarget('p1'))).toBe(false);
    expect(can(qa, 'project:archive', globalTarget)).toBe(false);
    expect(can(qa, 'user:manage', globalTarget)).toBe(false);
    expect(can(qa, 'audit:read', globalTarget)).toBe(false);
    expect(can(qa, 'settings:manage', globalTarget)).toBe(false);
  });

  it('adds project-role capabilities when QA or admin is also a project manager', () => {
    const qaManager = actor('qa', [{ projectId: 'p1', role: 'manager', grants: [] }]);
    expect(can(qaManager, 'project:update', projectTarget('p1'))).toBe(true);
    expect(can(qaManager, 'project:update', projectTarget('p2'))).toBe(false);
    expect(getProjectCapabilities(qaManager, 'p1')).toContain('project:update');
    expect(getProjectCapabilities(qaManager, 'p2')).not.toContain('project:update');
  });
});

describe('can() — project roles and grants', () => {
  it('lets a member without memberships only read the directory', () => {
    const member = actor('member');
    expect(can(member, 'member:read', globalTarget)).toBe(true);
    expect(can(member, 'project:read', globalTarget)).toBe(false);
    expect(can(member, 'request:read', globalTarget)).toBe(false);
    expect(can(member, 'request:read', projectTarget('p1'))).toBe(false);
    expect(getActorCapabilities(member)).toEqual(['member:read']);
  });

  it('lets a project manager manage project info and requests in their project only', () => {
    const manager = actor('member', [{ projectId: 'p1', role: 'manager', grants: [] }]);
    expect(can(manager, 'project:read', projectTarget('p1'))).toBe(true);
    expect(can(manager, 'project:update', projectTarget('p1'))).toBe(true);
    expect(can(manager, 'project:link:manage', projectTarget('p1'))).toBe(true);
    expect(can(manager, 'project:member:manage', projectTarget('p1'))).toBe(true);
    expect(can(manager, 'request:read', projectTarget('p1'))).toBe(true);
    expect(can(manager, 'request:create', projectTarget('p1'))).toBe(true);
    expect(can(manager, 'request:update', requestTarget('p1', 'someone-else', 'accepted'))).toBe(
      true,
    );
    expect(can(manager, 'request:cancel', requestTarget('p1', 'someone-else'))).toBe(true);

    expect(can(manager, 'project:read', projectTarget('p2'))).toBe(false);
    expect(can(manager, 'request:read', projectTarget('p2'))).toBe(false);
    expect(can(manager, 'request:update', requestTarget('p2', 'someone-else'))).toBe(false);
    expect(can(manager, 'project:create', globalTarget)).toBe(false);
    expect(can(manager, 'project:archive', globalTarget)).toBe(false);
    expect(can(manager, 'request:accept', requestTarget('p1', 'someone-else'))).toBe(false);
    expect(can(manager, 'schedule:read', projectTarget('p1'))).toBe(true);
  });

  it('limits project members to their own submitted requests for edit and cancel', () => {
    const member = actor('member', [{ projectId: 'p1', role: 'member', grants: [] }]);
    expect(can(member, 'project:read', projectTarget('p1'))).toBe(true);
    expect(can(member, 'request:read', projectTarget('p1'))).toBe(true);
    expect(can(member, 'request:create', projectTarget('p1'))).toBe(true);
    expect(can(member, 'request:update', requestTarget('p1', 'user-1', 'submitted'))).toBe(true);
    expect(can(member, 'request:cancel', requestTarget('p1', 'user-1', 'submitted'))).toBe(true);

    expect(can(member, 'request:update', requestTarget('p1', 'other', 'submitted'))).toBe(false);
    expect(can(member, 'request:update', requestTarget('p1', 'user-1', 'accepted'))).toBe(false);
    expect(can(member, 'request:cancel', requestTarget('p1', 'user-1', 'completed'))).toBe(false);
    expect(can(member, 'request:update', requestTarget('p2', 'user-1', 'submitted'))).toBe(false);
    expect(can(member, 'project:update', projectTarget('p1'))).toBe(false);
    expect(can(member, 'request:accept', requestTarget('p1', 'user-1'))).toBe(false);
    expect(can(member, 'schedule:read', projectTarget('p1'))).toBe(true);
  });

  it('lets viewers read only', () => {
    const viewer = actor('member', [{ projectId: 'p1', role: 'viewer', grants: [] }]);
    expect(can(viewer, 'project:read', projectTarget('p1'))).toBe(true);
    expect(can(viewer, 'request:read', projectTarget('p1'))).toBe(true);
    expect(can(viewer, 'request:read', requestTarget('p1', 'other'))).toBe(true);
    expect(can(viewer, 'request:create', projectTarget('p1'))).toBe(false);
    expect(can(viewer, 'request:update', requestTarget('p1', 'user-1'))).toBe(false);
    expect(can(viewer, 'request:cancel', requestTarget('p1', 'user-1'))).toBe(false);
    expect(can(viewer, 'project:update', projectTarget('p1'))).toBe(false);
  });

  it('gives every project role schedule:read inside its projects without queue access', () => {
    const person = actor('member', [
      { projectId: 'p1', role: 'viewer', grants: [] },
      { projectId: 'p2', role: 'member', grants: [] },
      { projectId: 'p3', role: 'manager', grants: [] },
    ]);
    expect(can(person, 'schedule:read', projectTarget('p1'))).toBe(true);
    expect(can(person, 'schedule:read', projectTarget('p2'))).toBe(true);
    expect(can(person, 'schedule:read', projectTarget('p3'))).toBe(true);
    expect(can(person, 'schedule:read', projectTarget('p4'))).toBe(false);
    expect(can(person, 'schedule:read', globalTarget)).toBe(false);
    expect(can(person, 'schedule:manage', projectTarget('p1'))).toBe(false);
    expect(can(person, 'server_queue:read', globalTarget)).toBe(false);
    expect(getProjectCapabilities(person, 'p2')).toContain('schedule:read');
    expect(getProjectCapabilities(person, 'p4')).not.toContain('schedule:read');
  });

  it('enforces target scope compatibility', () => {
    const admin = actor('admin');
    expect(can(admin, 'user:manage', projectTarget('p1'))).toBe(false);
    expect(can(admin, 'project:update', globalTarget)).toBe(false);
    expect(can(admin, 'request:update', projectTarget('p1'))).toBe(false);
    expect(can(admin, 'request:update', requestTarget('p1', 'other'))).toBe(true);
  });

  it('returns actor-wide capabilities in registry order', () => {
    const managerWithGrant = actor('member', [
      { projectId: 'p1', role: 'manager', grants: ['schedule:read'] },
    ]);
    const capabilities = getActorCapabilities(managerWithGrant);
    expect(capabilities).toEqual(
      expect.arrayContaining([
        'project:read',
        'project:update',
        'project:link:manage',
        'project:member:manage',
        'request:read',
        'request:create',
        'request:update',
        'request:cancel',
        'schedule:read',
        'member:read',
      ]),
    );
    expect(capabilities).not.toContain('request:accept');
    expect(capabilities).not.toContain('schedule:manage');
    expect(capabilities).toEqual(CAPABILITIES.filter((item) => capabilities.includes(item)));
  });
});
