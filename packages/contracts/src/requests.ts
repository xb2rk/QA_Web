import { z } from 'zod';
import { auditActorSummarySchema } from './audit.js';
import { projectStatusSchema } from './identity.js';

export const requestKindSchema = z.enum(['qa', 'server']);
export type RequestKind = z.infer<typeof requestKindSchema>;

export const requestStatusSchema = z.enum(['submitted', 'accepted', 'completed', 'cancelled']);
export type RequestStatus = z.infer<typeof requestStatusSchema>;

export const requestPrioritySchema = z.enum(['low', 'normal', 'high', 'urgent']);
export type RequestPriority = z.infer<typeof requestPrioritySchema>;

export const serverModeSchema = z.enum(['test', 'draft']);
export type ServerMode = z.infer<typeof serverModeSchema>;

const titleSchema = z.string().trim().min(3, 'Tiêu đề cần ít nhất 3 ký tự.').max(160);
const descriptionSchema = z.string().trim().max(5000);
const prioritySchema = requestPrioritySchema.default('normal');

const estimatedMinutesSchema = z
  .number()
  .int()
  .min(15)
  .max(4800)
  .refine((value) => value % 15 === 0, 'Ước lượng phải chia hết cho 15 phút.');

const serverDurationSchema = z.number().int().min(30).max(360);

const createQaRequestObject = z
  .object({
    kind: z.literal('qa'),
    projectId: z.uuid(),
    title: titleSchema,
    description: descriptionSchema.optional().default(''),
    priority: prioritySchema,
    estimatedMinutes: estimatedMinutesSchema.optional(),
  })
  .strict();

const createServerRequestObject = z
  .object({
    kind: z.literal('server'),
    projectId: z.uuid(),
    title: titleSchema,
    description: descriptionSchema.optional().default(''),
    priority: prioritySchema,
    mode: serverModeSchema,
    durationMinutes: serverDurationSchema,
  })
  .strict();

export const createRequestSchema = z
  .discriminatedUnion('kind', [createQaRequestObject, createServerRequestObject])
  .superRefine((value, ctx) => {
    if (value.kind !== 'server') return;
    const valid =
      value.mode === 'test' ? value.durationMinutes === 360 : value.durationMinutes % 30 === 0;
    if (!valid) {
      ctx.addIssue({
        code: 'custom',
        path: ['durationMinutes'],
        message:
          value.mode === 'test'
            ? 'Loại test cố định 360 phút.'
            : 'Draft phải từ 30 đến 360 phút, chia hết cho 30.',
      });
    }
  });
export type CreateRequest = z.infer<typeof createRequestSchema>;

export const updateRequestSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    title: titleSchema.optional(),
    description: descriptionSchema.optional(),
    priority: requestPrioritySchema.optional(),
    estimatedMinutes: estimatedMinutesSchema.nullable().optional(),
    mode: serverModeSchema.optional(),
    durationMinutes: serverDurationSchema.optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.title !== undefined ||
      value.description !== undefined ||
      value.priority !== undefined ||
      value.estimatedMinutes !== undefined ||
      value.mode !== undefined ||
      value.durationMinutes !== undefined,
    { message: 'Cần ít nhất một trường để cập nhật.' },
  );
export type UpdateRequest = z.infer<typeof updateRequestSchema>;

const revisionBodySchema = z.object({ expectedRevision: z.number().int().min(1) }).strict();

export const acceptRequestSchema = revisionBodySchema;
export type AcceptRequest = z.infer<typeof acceptRequestSchema>;

export const completeRequestSchema = revisionBodySchema;
export type CompleteRequest = z.infer<typeof completeRequestSchema>;

export const cancelRequestSchema = revisionBodySchema.extend({
  reason: z.string().trim().min(3, 'Lý do hủy cần ít nhất 3 ký tự.').max(500),
});
export type CancelRequest = z.infer<typeof cancelRequestSchema>;

const booleanQuerySchema = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional()
  .default(false);

export const requestSortSchema = z.enum(['priority', 'oldest', 'newest', 'updated']);
export type RequestSort = z.infer<typeof requestSortSchema>;

const listRequestsQueryObject = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    q: z.string().trim().max(120).optional(),
    kind: requestKindSchema.optional(),
    status: requestStatusSchema.optional(),
    priority: requestPrioritySchema.optional(),
    projectId: z.uuid().optional(),
    mine: booleanQuerySchema,
    openOnly: booleanQuerySchema,
    sort: requestSortSchema.default('priority'),
  })
  .strict();

function refineListQuery<T extends z.ZodObject<z.ZodRawShape>>(schema: T) {
  return schema.refine((value) => !('status' in value && value.status && value.openOnly), {
    message: 'Chọn một trong hai cách lọc trạng thái: trạng thái cụ thể hoặc đang mở.',
    path: ['status'],
  });
}

export const listRequestsQuerySchema = refineListQuery(listRequestsQueryObject);
export type ListRequestsQuery = z.infer<typeof listRequestsQuerySchema>;

export const projectListRequestsQuerySchema = refineListQuery(
  listRequestsQueryObject.omit({ projectId: true }),
);
export type ProjectListRequestsQuery = z.infer<typeof projectListRequestsQuerySchema>;

const requestProjectSummarySchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
  status: projectStatusSchema,
});

export const requestListItemSchema = z.object({
  id: z.string().min(1),
  project: requestProjectSummarySchema,
  kind: requestKindSchema,
  title: z.string().min(1),
  priority: requestPrioritySchema,
  status: requestStatusSchema,
  requester: auditActorSummarySchema,
  estimatedMinutes: z.number().int().nullable(),
  mode: serverModeSchema.nullable(),
  durationMinutes: z.number().int().nullable(),
  revision: z.number().int().min(1),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type RequestListItem = z.infer<typeof requestListItemSchema>;

export const requestDetailSchema = requestListItemSchema.extend({
  description: z.string(),
  acceptedAt: z.iso.datetime().nullable(),
  acceptedBy: auditActorSummarySchema.nullable(),
  completedAt: z.iso.datetime().nullable(),
  completedBy: auditActorSummarySchema.nullable(),
  cancelledAt: z.iso.datetime().nullable(),
  cancelledBy: auditActorSummarySchema.nullable(),
  cancelReason: z.string().nullable(),
});
export type RequestDetail = z.infer<typeof requestDetailSchema>;

export const requestFacetsSchema = z.object({
  byStatus: z.object({
    submitted: z.number().int().min(0),
    accepted: z.number().int().min(0),
    completed: z.number().int().min(0),
    cancelled: z.number().int().min(0),
  }),
  byKind: z.object({
    qa: z.number().int().min(0),
    server: z.number().int().min(0),
  }),
});
export type RequestFacets = z.infer<typeof requestFacetsSchema>;

export const requestListResponseSchema = z.object({
  items: z.array(requestListItemSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1).max(100),
  total: z.number().int().min(0),
  facets: requestFacetsSchema,
});
export type RequestListResponse = z.infer<typeof requestListResponseSchema>;

export const requestHistoryActionSchema = z.enum([
  'created',
  'updated',
  'accepted',
  'completed',
  'cancelled',
]);
export type RequestHistoryAction = z.infer<typeof requestHistoryActionSchema>;

export const requestHistoryItemSchema = z.object({
  id: z.string().min(1),
  action: requestHistoryActionSchema,
  fromStatus: requestStatusSchema.nullable(),
  toStatus: requestStatusSchema,
  actor: auditActorSummarySchema.nullable(),
  changedFields: z.array(z.string()),
  reason: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type RequestHistoryItem = z.infer<typeof requestHistoryItemSchema>;

export const requestHistoryResponseSchema = z.object({
  items: z.array(requestHistoryItemSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1).max(100),
  total: z.number().int().min(0),
});
export type RequestHistoryResponse = z.infer<typeof requestHistoryResponseSchema>;
