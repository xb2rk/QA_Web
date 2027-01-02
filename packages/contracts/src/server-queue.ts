import { z } from 'zod';
import { auditActorSummarySchema } from './audit.js';
import { serverModeSchema } from './requests.js';

export const serverRunStatusSchema = z.enum([
  'queued',
  'scheduled',
  'in_progress',
  'blocked',
  'completed',
  'cancelled',
]);
export type ServerRunStatus = z.infer<typeof serverRunStatusSchema>;

const laneSchema = z.union([z.literal(1), z.literal(2)]);
const nullableDateTime = z.iso.datetime().nullable();

const serverRunProjectSummarySchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
});

/** DTO lượt đầy đủ — chỉ cho người có `server_queue:read`. */
export const serverRunSchema = z.object({
  id: z.string().min(1),
  requestId: z.string().min(1),
  requestTitle: z.string().min(1),
  project: serverRunProjectSummarySchema,
  mode: serverModeSchema,
  durationMinutes: z.number().int().min(1),
  status: serverRunStatusSchema,
  queuePosition: z.number().int().min(1).nullable(),
  plannedLane: laneSchema.nullable(),
  plannedStartAt: nullableDateTime,
  plannedEndAt: nullableDateTime,
  actualStartAt: nullableDateTime,
  actualEndAt: nullableDateTime,
  blockedAt: nullableDateTime,
  blockedReason: z.string().nullable(),
  revision: z.number().int().min(1),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type ServerRun = z.infer<typeof serverRunSchema>;

/** Bản lược bỏ trường hàng đợi cho người chỉ có `request:read` trong phạm vi. */
export const serverRunPublicSchema = z.object({
  id: z.string().min(1),
  requestId: z.string().min(1),
  requestTitle: z.string().min(1),
  project: serverRunProjectSummarySchema,
  mode: serverModeSchema,
  durationMinutes: z.number().int().min(1),
  status: serverRunStatusSchema,
  plannedStartAt: nullableDateTime,
  plannedEndAt: nullableDateTime,
  actualStartAt: nullableDateTime,
  actualEndAt: nullableDateTime,
  blockedAt: nullableDateTime,
  blockedReason: z.string().nullable(),
  revision: z.number().int().min(1),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type ServerRunPublic = z.infer<typeof serverRunPublicSchema>;

/** Chi tiết lượt: bản đầy đủ hoặc bản lược bỏ tùy quyền (route chọn schema theo quyền). */
export const serverRunDetailSchema = z.union([serverRunSchema, serverRunPublicSchema]);
export type ServerRunDetail = z.infer<typeof serverRunDetailSchema>;

const MAX_QUEUE_RANGE_MS = 93 * 24 * 60 * 60 * 1000;

export const serverQueueQuerySchema = z
  .object({
    from: z.iso.datetime(),
    to: z.iso.datetime(),
  })
  .strict()
  .refine(
    (value) => {
      const from = new Date(value.from).getTime();
      const to = new Date(value.to).getTime();
      return to > from && to - from <= MAX_QUEUE_RANGE_MS;
    },
    {
      message: 'Khoảng thời gian hàng đợi phải dương và tối đa 93 ngày.',
      path: ['to'],
    },
  );
export type ServerQueueQuery = z.infer<typeof serverQueueQuerySchema>;

export const serverQueueResponseSchema = z.object({
  queueVersion: z.number().int().min(1),
  from: z.iso.datetime(),
  to: z.iso.datetime(),
  computedAt: z.iso.datetime(),
  runs: z.array(serverRunSchema),
});
export type ServerQueueResponse = z.infer<typeof serverQueueResponseSchema>;

export const reorderPreviewSchema = z
  .object({
    orderedRunIds: z.array(z.uuid()).min(1),
  })
  .strict();
export type ReorderPreview = z.infer<typeof reorderPreviewSchema>;

const reasonSchema = z.string().trim().min(3).max(500);

export const reorderConfirmSchema = z
  .object({
    orderedRunIds: z.array(z.uuid()).min(1),
    expectedQueueVersion: z.number().int().min(1),
    reason: reasonSchema,
  })
  .strict();
export type ReorderConfirm = z.infer<typeof reorderConfirmSchema>;

export const serverRunPlacementSchema = z.object({
  runId: z.string().min(1),
  lane: laneSchema,
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
});
export type ServerRunPlacement = z.infer<typeof serverRunPlacementSchema>;

const placementSnapshotSchema = z.object({
  lane: laneSchema.nullable(),
  startsAt: nullableDateTime,
  endsAt: nullableDateTime,
});

export const queueReorderChangeSchema = z.object({
  runId: z.string().min(1),
  kind: z.enum(['moved', 'unchanged', 'placed', 'unplaced']),
  before: placementSnapshotSchema,
  after: placementSnapshotSchema,
});
export type QueueReorderChange = z.infer<typeof queueReorderChangeSchema>;

export const queueReorderResultSchema = z.object({
  baseVersion: z.number().int().min(1),
  resultVersion: z.number().int().min(1),
  computedAt: z.iso.datetime(),
  placements: z.array(serverRunPlacementSchema),
  changes: z.array(queueReorderChangeSchema),
  unplacedRunIds: z.array(z.string().min(1)),
});
export type QueueReorderResult = z.infer<typeof queueReorderResultSchema>;

const revisionBodySchema = z.object({ expectedRevision: z.number().int().min(1) }).strict();

export const startServerRunSchema = revisionBodySchema;
export type StartServerRun = z.infer<typeof startServerRunSchema>;

export const blockServerRunSchema = revisionBodySchema.extend({
  reason: reasonSchema,
});
export type BlockServerRun = z.infer<typeof blockServerRunSchema>;

export const requeueServerRunSchema = revisionBodySchema;
export type RequeueServerRun = z.infer<typeof requeueServerRunSchema>;

export const completeServerRunSchema = revisionBodySchema;
export type CompleteServerRun = z.infer<typeof completeServerRunSchema>;

export const cancelServerRunSchema = revisionBodySchema.extend({
  reason: reasonSchema,
});
export type CancelServerRun = z.infer<typeof cancelServerRunSchema>;

/** Response của mọi thao tác ghi lượt: lượt sau cập nhật kèm kế hoạch mới để UI khỏi tải lại toàn bộ. */
export const serverRunActionResponseSchema = z.object({
  run: serverRunSchema,
  queueVersion: z.number().int().min(1),
  placements: z.array(serverRunPlacementSchema),
});
export type ServerRunActionResponse = z.infer<typeof serverRunActionResponseSchema>;

export const evidenceFileSchema = z.object({
  id: z.string().min(1),
  runId: z.string().min(1),
  requestId: z.string().min(1),
  projectId: z.string().min(1),
  filename: z.string().min(1),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().min(0),
  sha256: z.string().min(1),
  uploadedBy: auditActorSummarySchema,
  createdAt: z.iso.datetime(),
});
export type EvidenceFile = z.infer<typeof evidenceFileSchema>;

export const evidenceListResponseSchema = z.object({
  items: z.array(evidenceFileSchema),
});
export type EvidenceListResponse = z.infer<typeof evidenceListResponseSchema>;

export const serverRunHistoryItemSchema = z.object({
  id: z.string().min(1),
  action: z.enum([
    'created',
    'placed',
    'rescheduled',
    'unplaced',
    'reordered',
    'started',
    'blocked',
    'requeued',
    'completed',
    'cancelled',
  ]),
  fromStatus: serverRunStatusSchema.nullable(),
  toStatus: serverRunStatusSchema,
  actor: auditActorSummarySchema.nullable(),
  reason: z.string().nullable(),
  snapshot: z.record(z.string(), z.unknown()).nullable(),
  createdAt: z.iso.datetime(),
});
export type ServerRunHistoryItem = z.infer<typeof serverRunHistoryItemSchema>;

export const serverRunHistoryResponseSchema = z.object({
  items: z.array(serverRunHistoryItemSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
});
export type ServerRunHistoryResponse = z.infer<typeof serverRunHistoryResponseSchema>;
