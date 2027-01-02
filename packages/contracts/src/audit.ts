import { z } from 'zod';
import { paginationQuerySchema } from './common.js';

export const auditActionSchema = z.enum([
  'user.provisioned',
  'user.updated',
  'user.system_role_changed',
  'user.locked',
  'user.unlocked',
  'user.profile_updated',
  'user.access_requested',
  'user.access_request_approved',
  'user.access_request_rejected',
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
  'project.pic_changed',
  'project.qa_positions_changed',
  'request.created',
  'request.updated',
  'request.accepted',
  'request.completed',
  'request.cancelled',
  'qa_session.created',
  'qa_session.updated',
  'qa_session.completed',
  'qa_session.cancelled',
  'server_run.created',
  'server_run.placed',
  'server_run.rescheduled',
  'server_run.unplaced',
  'server_run.reordered',
  'server_run.started',
  'server_run.blocked',
  'server_run.requeued',
  'server_run.completed',
  'server_run.cancelled',
  'evidence.uploaded',
]);

export type AuditAction = z.infer<typeof auditActionSchema>;

export const auditActorSummarySchema = z.object({
  id: z.string().min(1),
  email: z.email(),
  displayName: z.string().min(1),
});
export type AuditActorSummary = z.infer<typeof auditActorSummarySchema>;

export const auditLogEntrySchema = z.object({
  id: z.string().min(1),
  actor: auditActorSummarySchema.nullable(),
  action: z.string().min(1),
  targetType: z.string().min(1),
  targetId: z.string().min(1),
  metadata: z.record(z.string(), z.unknown()).nullable(),
  requestId: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type AuditLogEntry = z.infer<typeof auditLogEntrySchema>;

export const auditListQuerySchema = paginationQuerySchema
  .extend({
    actorUserId: z.string().min(1).optional(),
    action: auditActionSchema.optional(),
    targetType: z.string().trim().min(1).max(64).optional(),
    targetId: z.string().min(1).optional(),
    from: z.iso.datetime().optional(),
    to: z.iso.datetime().optional(),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: 'Khoảng thời gian không hợp lệ.',
  });
export type AuditListQuery = z.infer<typeof auditListQuerySchema>;
