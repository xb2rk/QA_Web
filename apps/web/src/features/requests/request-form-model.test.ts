import { describe, expect, it } from 'vitest';
import { ApiRequestError } from '@/lib/api/client';
import {
  buildCreatePayload,
  buildUpdatePayload,
  getCompletionCounts,
  getFieldErrors,
  getRevisionConflict,
  type RequestFormValues,
} from './request-form-model';

const base: RequestFormValues = {
  kind: 'qa',
  projectId: '11111111-1111-4111-8111-111111111111',
  title: '  Kiểm thử thanh toán  ',
  description: '  Mô tả  ',
  priority: 'high',
  estimatedMinutes: 120,
};

describe('buildCreatePayload', () => {
  it('yêu cầu qa không kèm trường của server dù form còn giữ giá trị cũ', () => {
    const payload = buildCreatePayload({ ...base, mode: 'test', durationMinutes: 360 });
    expect(payload).toEqual({
      kind: 'qa',
      projectId: base.projectId,
      title: 'Kiểm thử thanh toán',
      description: 'Mô tả',
      priority: 'high',
      estimatedMinutes: 120,
    });
    expect('mode' in payload).toBe(false);
  });

  it('yêu cầu server không kèm estimatedMinutes; mode test ép duration 360', () => {
    const payload = buildCreatePayload({
      ...base,
      kind: 'server',
      mode: 'test',
      durationMinutes: 300,
    });
    expect(payload).toEqual({
      kind: 'server',
      projectId: base.projectId,
      title: 'Kiểm thử thanh toán',
      description: 'Mô tả',
      priority: 'high',
      mode: 'test',
      durationMinutes: 360,
    });
    expect('estimatedMinutes' in payload).toBe(false);
  });

  it('server draft giữ duration đã chọn', () => {
    const payload = buildCreatePayload({
      ...base,
      kind: 'server',
      mode: 'draft',
      durationMinutes: 90,
    });
    expect(payload).toMatchObject({ mode: 'draft', durationMinutes: 90 });
  });

  it('qa không có ước lượng thì bỏ khóa estimatedMinutes', () => {
    const payload = buildCreatePayload({ ...base, estimatedMinutes: undefined });
    expect('estimatedMinutes' in payload).toBe(false);
  });
});

describe('buildUpdatePayload', () => {
  it('gửi expectedRevision và các trường đã điền, trim chuỗi', () => {
    expect(
      buildUpdatePayload(
        { title: '  Mới  ', description: '', priority: 'low', estimatedMinutes: 45 },
        7,
      ),
    ).toEqual({
      expectedRevision: 7,
      title: 'Mới',
      description: '',
      priority: 'low',
      estimatedMinutes: 45,
    });
  });

  it('xóa ước lượng bằng null được giữ nguyên', () => {
    expect(buildUpdatePayload({ estimatedMinutes: null }, 2)).toEqual({
      expectedRevision: 2,
      estimatedMinutes: null,
    });
  });
});

describe('parser details từ ApiRequestError', () => {
  it('getFieldErrors lấy thông điệp đầu tiên của từng trường, bỏ qua shape lạ', () => {
    const error = new ApiRequestError('Không hợp lệ', 400, 'VALIDATION_ERROR', {
      fieldErrors: { title: ['Ngắn quá', 'chi tiết 2'], durationMinutes: 'Không phải mảng' },
    });
    expect(getFieldErrors(error)).toEqual({ title: 'Ngắn quá' });
    expect(getFieldErrors(new Error('x'))).toEqual({});
    expect(getFieldErrors(null)).toEqual({});
  });

  it('getRevisionConflict chỉ nhận khi đúng mã và có currentRevision số', () => {
    const error = new ApiRequestError('Xung đột', 409, 'REQUEST_REVISION_CONFLICT', {
      currentRevision: 5,
      currentStatus: 'accepted',
    });
    expect(getRevisionConflict(error)).toEqual({ currentRevision: 5, currentStatus: 'accepted' });
    expect(
      getRevisionConflict(
        new ApiRequestError('Xung đột', 409, 'REQUEST_STATE_CONFLICT', { currentRevision: 5 }),
      ),
    ).toBeUndefined();
    expect(
      getRevisionConflict(new ApiRequestError('Xung đột', 409, 'REQUEST_REVISION_CONFLICT', {})),
    ).toBeUndefined();
  });

  it('getCompletionCounts đọc số đếm phiên chặn hoàn tất/hủy', () => {
    const error = new ApiRequestError('Chưa đủ điều kiện', 409, 'REQUEST_COMPLETION_INCOMPLETE', {
      completedSessionCount: 1,
      scheduledSessionCount: 2,
    });
    expect(getCompletionCounts(error)).toEqual({
      completedSessionCount: 1,
      scheduledSessionCount: 2,
    });
    expect(getCompletionCounts(new Error('x'))).toBeUndefined();
  });
});
