import { describe, expect, it } from 'vitest';
import {
  cancelQaSessionSchema,
  createQaSessionSchema,
  qaSessionSchema,
  scheduleQuerySchema,
  updateQaSessionSchema,
} from './sessions.js';

const validCreate = {
  assigneeId: '11111111-1111-4111-8111-111111111111',
  startsAt: '2027-01-03T02:00:00.000Z',
  endsAt: '2027-01-03T04:00:00.000Z',
  idempotencyKey: 'session-create-0001',
};

describe('createQaSessionSchema', () => {
  it('chấp nhận payload hợp lệ', () => {
    expect(createQaSessionSchema.parse(validCreate).assigneeId).toBe(validCreate.assigneeId);
  });

  it('từ chối trường lạ, khóa idempotency quá ngắn, khoảng giờ không dương', () => {
    expect(() => createQaSessionSchema.parse({ ...validCreate, foo: 1 })).toThrow();
    expect(() =>
      createQaSessionSchema.parse({ ...validCreate, idempotencyKey: 'short' }),
    ).toThrow();
    expect(() =>
      createQaSessionSchema.parse({ ...validCreate, endsAt: validCreate.startsAt }),
    ).toThrow();
  });
});

describe('updateQaSessionSchema', () => {
  it('bắt buộc expectedRevision và ít nhất một trường thay đổi', () => {
    expect(updateQaSessionSchema.parse({ expectedRevision: 2, note: 'x' }).expectedRevision).toBe(
      2,
    );
    expect(() => updateQaSessionSchema.parse({ expectedRevision: 2 })).toThrow();
    expect(() => updateQaSessionSchema.parse({ note: 'x' })).toThrow();
  });
});

describe('cancelQaSessionSchema', () => {
  it('yêu cầu lý do 3–500 ký tự', () => {
    expect(() =>
      cancelQaSessionSchema.parse({ expectedRevision: 1, reason: 'Không còn cần nữa' }),
    ).not.toThrow();
    expect(() => cancelQaSessionSchema.parse({ expectedRevision: 1, reason: 'ab' })).toThrow();
  });
});

describe('scheduleQuerySchema', () => {
  it('chấp nhận khoảng tối đa 93 ngày', () => {
    expect(() =>
      scheduleQuerySchema.parse({
        from: '2027-01-01T00:00:00.000Z',
        to: '2027-04-04T00:00:00.000Z',
      }),
    ).not.toThrow();
  });

  it('từ chối khoảng quá 93 ngày, khoảng không dương và trường lạ', () => {
    expect(() =>
      scheduleQuerySchema.parse({
        from: '2027-01-01T00:00:00.000Z',
        to: '2027-04-05T00:00:00.000Z',
      }),
    ).toThrow();
    expect(() =>
      scheduleQuerySchema.parse({
        from: '2027-01-02T00:00:00.000Z',
        to: '2027-01-01T00:00:00.000Z',
      }),
    ).toThrow();
    expect(() =>
      scheduleQuerySchema.parse({
        from: '2027-01-01T00:00:00.000Z',
        to: '2027-01-02T00:00:00.000Z',
        bogus: true,
      }),
    ).toThrow();
  });
});

describe('qaSessionSchema', () => {
  it('parse một phiên hoàn chỉnh', () => {
    const parsed = qaSessionSchema.parse({
      id: '22222222-2222-4222-8222-222222222222',
      requestId: '33333333-3333-4333-8333-333333333333',
      projectId: '11111111-1111-4111-8111-111111111111',
      assignee: {
        id: '44444444-4444-4444-8444-444444444444',
        email: 'qa@garena.vn',
        displayName: 'QA',
      },
      startsAt: '2027-01-03T02:00:00.000Z',
      endsAt: '2027-01-03T04:00:00.000Z',
      status: 'scheduled',
      note: null,
      revision: 1,
      createdBy: {
        id: '44444444-4444-4444-8444-444444444444',
        email: 'qa@garena.vn',
        displayName: 'QA',
      },
      completedAt: null,
      completedBy: null,
      cancelledAt: null,
      cancelledBy: null,
      cancelReason: null,
      createdAt: '2027-01-02T00:00:00.000Z',
      updatedAt: '2027-01-02T00:00:00.000Z',
    });
    expect(parsed.status).toBe('scheduled');
  });
});
