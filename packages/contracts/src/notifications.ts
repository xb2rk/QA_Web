import { z } from 'zod';

export const notificationKindSchema = z.enum([
  'request_created',
  'request_accepted',
  'request_completed',
  'request_cancelled',
  'session_assigned',
  'session_rescheduled',
  'session_cancelled',
  'server_run_placed',
  'server_run_moved',
  'server_run_unplaced',
  'server_run_started',
  'server_run_blocked',
  'server_run_requeued',
  'server_run_completed',
  'server_run_cancelled',
  'access_request_pending',
]);
export type NotificationKind = z.infer<typeof notificationKindSchema>;

export const notificationTargetTypeSchema = z.enum([
  'request',
  'qa_session',
  'server_run',
  'access_request',
]);
export type NotificationTargetType = z.infer<typeof notificationTargetTypeSchema>;

export const notificationSchema = z.object({
  id: z.string().min(1),
  kind: notificationKindSchema,
  title: z.string().min(1),
  body: z.string().nullable(),
  targetType: notificationTargetTypeSchema,
  targetId: z.string().min(1),
  readAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export type NotificationItem = z.infer<typeof notificationSchema>;

export const notificationListResponseSchema = z.object({
  items: z.array(notificationSchema),
  unreadCount: z.number().int().min(0),
});
export type NotificationListResponse = z.infer<typeof notificationListResponseSchema>;

export const notificationReadResponseSchema = z.object({
  ok: z.literal(true),
});
export type NotificationReadResponse = z.infer<typeof notificationReadResponseSchema>;
