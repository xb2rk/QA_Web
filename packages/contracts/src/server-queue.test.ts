import { describe, expect, it } from 'vitest';
import { notificationListResponseSchema } from './notifications.js';
import { serverModeSchema } from './requests.js';
import {
  reorderConfirmSchema,
  reorderPreviewSchema,
  serverQueueQuerySchema,
  serverRunSchema,
} from './server-queue.js';
import { qaScheduleItemSchema, scheduleItemSchema } from './sessions.js';

const uuid = '11111111-1111-4111-8111-111111111111';
const uuid2 = '22222222-2222-4222-8222-222222222222';

describe('serverQueueQuerySchema', () => {
  it('chấp nhận khoảng tối đa 93 ngày, từ chối khoảng lớn hơn hoặc âm', () => {
    const from = '2027-01-01T00:00:00.000Z';
    expect(serverQueueQuerySchema.safeParse({ from, to: '2027-04-04T00:00:00.000Z' }).success).toBe(
      true,
    );
    expect(serverQueueQuerySchema.safeParse({ from, to: '2027-04-05T00:00:00.000Z' }).success).toBe(
      false,
    );
    expect(
      serverQueueQuerySchema.safeParse({ from: '2027-01-02T00:00:00.000Z', to: from }).success,
    ).toBe(false);
  });

  it('từ chối trường lạ', () => {
    expect(
      serverQueueQuerySchema.safeParse({
        from: '2027-01-01T00:00:00.000Z',
        to: '2027-01-02T00:00:00.000Z',
        lane: 1,
      }).success,
    ).toBe(false);
  });
});

describe('reorder schemas', () => {
  it('preview chỉ nhận orderedRunIds; confirm bắt buộc version và lý do 3–500 ký tự', () => {
    expect(reorderPreviewSchema.safeParse({ orderedRunIds: [uuid] }).success).toBe(true);
    expect(reorderPreviewSchema.safeParse({ orderedRunIds: [] }).success).toBe(false);
    expect(
      reorderConfirmSchema.safeParse({
        orderedRunIds: [uuid, uuid2],
        expectedQueueVersion: 3,
        reason: 'Đổi ưu tiên',
      }).success,
    ).toBe(true);
    expect(
      reorderConfirmSchema.safeParse({
        orderedRunIds: [uuid],
        expectedQueueVersion: 3,
        reason: 'ab',
      }).success,
    ).toBe(false);
    expect(
      reorderConfirmSchema.safeParse({
        orderedRunIds: [uuid],
        reason: 'Thiếu version',
      }).success,
    ).toBe(false);
  });
});

describe('serverRunSchema', () => {
  const baseRun = {
    id: uuid,
    requestId: uuid2,
    requestTitle: 'Perf test thanh toán',
    project: { id: uuid, code: 'ONE1', name: 'Dự án Một' },
    mode: 'draft' as const,
    durationMinutes: 60,
    status: 'scheduled' as const,
    queuePosition: 1,
    plannedLane: 1 as const,
    plannedStartAt: '2027-01-02T02:00:00.000Z',
    plannedEndAt: '2027-01-02T03:00:00.000Z',
    actualStartAt: null,
    actualEndAt: null,
    blockedAt: null,
    blockedReason: null,
    revision: 2,
    createdAt: '2027-01-02T01:00:00.000Z',
    updatedAt: '2027-01-02T01:05:00.000Z',
  };

  it('chấp nhận lượt đã xếp lịch và lượt hoàn tất', () => {
    expect(serverRunSchema.safeParse(baseRun).success).toBe(true);
    expect(
      serverRunSchema.safeParse({
        ...baseRun,
        status: 'completed',
        queuePosition: null,
        plannedLane: null,
        plannedStartAt: null,
        plannedEndAt: null,
        actualEndAt: '2027-01-02T03:30:00.000Z',
      }).success,
    ).toBe(true);
  });

  it('mode dùng chung schema với yêu cầu Server', () => {
    expect(serverModeSchema.parse('test')).toBe('test');
  });
});

describe('scheduleItemSchema union', () => {
  const project = { id: uuid, code: 'ONE1', name: 'Dự án Một' };

  it('phân biệt item qa và server theo kind', () => {
    const qa = qaScheduleItemSchema.parse({
      id: uuid,
      kind: 'qa',
      requestId: uuid2,
      requestTitle: 'Kiểm thử',
      project,
      assignee: { id: uuid2, email: 'qa@garena.vn', displayName: 'QA' },
      startsAt: '2027-01-02T02:00:00.000Z',
      endsAt: '2027-01-02T03:00:00.000Z',
      status: 'scheduled',
      note: null,
    });
    expect(qa.kind).toBe('qa');

    const server = scheduleItemSchema.parse({
      id: uuid,
      kind: 'server',
      runId: uuid2,
      requestId: uuid2,
      requestTitle: 'Perf test',
      project,
      startsAt: '2027-01-02T02:00:00.000Z',
      endsAt: '2027-01-02T08:00:00.000Z',
      mode: 'test',
      status: 'scheduled',
    });
    expect(server.kind).toBe('server');
    expect(server).not.toHaveProperty('plannedLane');
  });

  it('item server không chứa trường assignee', () => {
    const parsed = scheduleItemSchema.parse({
      id: uuid,
      kind: 'server',
      runId: uuid2,
      requestId: uuid2,
      requestTitle: 'Perf test',
      project,
      startsAt: '2027-01-02T02:00:00.000Z',
      endsAt: '2027-01-02T08:00:00.000Z',
      mode: 'draft',
      status: 'queued',
    });
    expect(parsed).not.toHaveProperty('assignee');
  });
});

describe('notificationListResponseSchema', () => {
  it('chấp nhận danh sách rỗng với unreadCount 0', () => {
    expect(notificationListResponseSchema.parse({ items: [], unreadCount: 0 })).toEqual({
      items: [],
      unreadCount: 0,
    });
  });
});
