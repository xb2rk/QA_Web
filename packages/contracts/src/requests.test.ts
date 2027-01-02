import { describe, expect, it } from 'vitest';
import { cancelRequestSchema, createRequestSchema, listRequestsQuerySchema } from './requests.js';

const projectId = '11111111-1111-4111-8111-111111111111';

describe('createRequestSchema', () => {
  it('accepts a valid qa request with defaults', () => {
    const parsed = createRequestSchema.parse({
      kind: 'qa',
      projectId,
      title: 'Kiểm thử đăng nhập',
    });
    expect(parsed).toMatchObject({ kind: 'qa', priority: 'normal', description: '' });
  });

  it('rejects qa fields on a server request and vice versa', () => {
    expect(
      createRequestSchema.safeParse({
        kind: 'server',
        projectId,
        title: 'Chạy server',
        mode: 'draft',
        durationMinutes: 60,
        estimatedMinutes: 60,
      }).success,
    ).toBe(false);
    expect(
      createRequestSchema.safeParse({
        kind: 'qa',
        projectId,
        title: 'Việc QA',
        estimatedMinutes: 60,
        mode: 'draft',
      }).success,
    ).toBe(false);
  });

  it('enforces server duration rules and title bounds', () => {
    expect(
      createRequestSchema.safeParse({
        kind: 'server',
        projectId,
        title: 'Chạy test',
        mode: 'test',
        durationMinutes: 300,
      }).success,
    ).toBe(false);
    expect(createRequestSchema.safeParse({ kind: 'qa', projectId, title: 'ab' }).success).toBe(
      false,
    );
    expect(
      createRequestSchema.safeParse({ kind: 'qa', projectId, title: 'x'.repeat(161) }).success,
    ).toBe(false);
  });

  it('rejects unknown fields', () => {
    expect(
      createRequestSchema.safeParse({ kind: 'qa', projectId, title: 'Việc QA', status: 'accepted' })
        .success,
    ).toBe(false);
  });
});

describe('listRequestsQuerySchema', () => {
  it('defaults page, pageSize, mine, openOnly and sort', () => {
    const parsed = listRequestsQuerySchema.parse({});
    expect(parsed).toMatchObject({
      page: 1,
      pageSize: 20,
      mine: false,
      openOnly: false,
      sort: 'priority',
    });
  });

  it('rejects status combined with openOnly', () => {
    expect(
      listRequestsQuerySchema.safeParse({ status: 'submitted', openOnly: 'true' }).success,
    ).toBe(false);
  });

  it('rejects pageSize above 100', () => {
    expect(listRequestsQuerySchema.safeParse({ pageSize: '101' }).success).toBe(false);
  });
});

describe('cancelRequestSchema', () => {
  it('requires a reason of at least 3 characters', () => {
    expect(cancelRequestSchema.safeParse({ expectedRevision: 1, reason: 'ab' }).success).toBe(
      false,
    );
    expect(cancelRequestSchema.safeParse({ expectedRevision: 1, reason: 'abc' }).success).toBe(
      true,
    );
  });
});
