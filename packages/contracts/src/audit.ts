import { z } from 'zod';

export const auditActionSchema = z.enum([
  'user.provisioned',
  'user.updated',
  'user.system_role_changed',
  'user.locked',
  'user.unlocked',
  'project.created',
  'project.updated',
  'project.archived',
  'project.restored',
  'project_link.created',
  'project_link.updated',
  'project_link.deleted',
  'project_member.added',
  'project_member.role_changed',
  'project_member.removed',
  'project_member_grant.granted',
  'project_member_grant.revoked',
]);

export type AuditAction = z.infer<typeof auditActionSchema>;
