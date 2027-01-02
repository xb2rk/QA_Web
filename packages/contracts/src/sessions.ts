import { z } from 'zod';
import { auditActorSummarySchema } from './audit.js';
import { systemRoleSchema } from './identity.js';
import { serverModeSchema } from './requests.js';
import { serverRunStatusSchema } from './server-queue.js';

export const qaSessionStatusSchema = z.enum(['scheduled', 'completed', 'cancelled']);
export type QaSessionStatus = z.infer<typeof qaSessionStatusSchema>;

const noteSchema = z.string().trim().max(1000);
const revisionBodySchema = z.object({ expectedRevision: z.number().int().min(1) }).strict();

export const createQaSessionSchema = z
  .object({
    assigneeId: z.uuid(),
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
    note: noteSchema.optional(),
    idempotencyKey: z.string().trim().min(8).max(80),
  })
  .strict()
  .refine((value) => new Date(value.endsAt).getTime() > new Date(value.startsAt).getTime(), {
    message: 'Giờ kết thúc phải sau giờ bắt đầu.',
    path: ['endsAt'],
  });
export type CreateQaSession = z.infer<typeof createQaSessionSchema>;

export const updateQaSessionSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    assigneeId: z.uuid().optional(),
    startsAt: z.iso.datetime().optional(),
    endsAt: z.iso.datetime().optional(),
    note: noteSchema.nullable().optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.assigneeId !== undefined ||
      value.startsAt !== undefined ||
      value.endsAt !== undefined ||
      value.note !== undefined,
    { message: 'Cần ít nhất một trường để cập nhật.' },
  );
export type UpdateQaSession = z.infer<typeof updateQaSessionSchema>;

export const completeQaSessionSchema = revisionBodySchema;
export type CompleteQaSession = z.infer<typeof completeQaSessionSchema>;

export const cancelQaSessionSchema = revisionBodySchema.extend({
  reason: z.string().trim().min(3, 'Lý do hủy cần ít nhất 3 ký tự.').max(500),
});
export type CancelQaSession = z.infer<typeof cancelQaSessionSchema>;

export const qaAssigneeSchema = z.object({
  id: z.string().min(1),
  email: z.email(),
  displayName: z.string().min(1),
  systemRole: systemRoleSchema,
});
export type QaAssignee = z.infer<typeof qaAssigneeSchema>;

export const qaAssigneeListResponseSchema = z.object({
  items: z.array(qaAssigneeSchema),
});
export type QaAssigneeListResponse = z.infer<typeof qaAssigneeListResponseSchema>;

export const qaSessionSchema = z.object({
  id: z.string().min(1),
  requestId: z.string().min(1),
  projectId: z.string().min(1),
  assignee: auditActorSummarySchema,
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  status: qaSessionStatusSchema,
  note: z.string().nullable(),
  revision: z.number().int().min(1),
  createdBy: auditActorSummarySchema,
  completedAt: z.iso.datetime().nullable(),
  completedBy: auditActorSummarySchema.nullable(),
  cancelledAt: z.iso.datetime().nullable(),
  cancelledBy: auditActorSummarySchema.nullable(),
  cancelReason: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type QaSession = z.infer<typeof qaSessionSchema>;

export const qaSessionListResponseSchema = z.object({
  items: z.array(qaSessionSchema),
});
export type QaSessionListResponse = z.infer<typeof qaSessionListResponseSchema>;

const MAX_SCHEDULE_RANGE_MS = 93 * 24 * 60 * 60 * 1000;

export const scheduleQuerySchema = z
  .object({
    from: z.iso.datetime(),
    to: z.iso.datetime(),
    projectId: z.uuid().optional(),
    assigneeId: z.uuid().optional(),
  })
  .strict()
  .refine(
    (value) => {
      const from = new Date(value.from).getTime();
      const to = new Date(value.to).getTime();
      return to > from && to - from <= MAX_SCHEDULE_RANGE_MS;
    },
    {
      message: 'Khoảng thời gian lịch phải dương và tối đa 93 ngày.',
      path: ['to'],
    },
  );
export type ScheduleQuery = z.infer<typeof scheduleQuerySchema>;

const scheduleProjectSummarySchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
});

export const qaScheduleItemSchema = z.object({
  id: z.string().min(1),
  kind: z.literal('qa'),
  requestId: z.string().min(1),
  requestTitle: z.string().min(1),
  project: scheduleProjectSummarySchema,
  assignee: auditActorSummarySchema,
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  status: qaSessionStatusSchema,
  note: z.string().nullable(),
});
export type QaScheduleItem = z.infer<typeof qaScheduleItemSchema>;

/**
 * Khung lượt Server trên lịch: chỉ giờ, mode, trạng thái rút gọn — không làn/vị trí/phiên bản
 * hàng đợi với bất kỳ người xem lịch nào (bất biến I11); làn chỉ qua `GET /server-queue`.
 */
export const serverScheduleItemSchema = z.object({
  id: z.string().min(1),
  kind: z.literal('server'),
  runId: z.string().min(1),
  requestId: z.string().min(1),
  requestTitle: z.string().min(1),
  project: scheduleProjectSummarySchema,
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  mode: serverModeSchema,
  status: serverRunStatusSchema,
});
export type ServerScheduleItem = z.infer<typeof serverScheduleItemSchema>;

export const scheduleItemSchema = z.discriminatedUnion('kind', [
  qaScheduleItemSchema,
  serverScheduleItemSchema,
]);
export type ScheduleItem = z.infer<typeof scheduleItemSchema>;

export const scheduleResponseSchema = z.object({
  from: z.iso.datetime(),
  to: z.iso.datetime(),
  items: z.array(scheduleItemSchema),
});
export type ScheduleResponse = z.infer<typeof scheduleResponseSchema>;
