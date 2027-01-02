import { describe, expect, it } from 'vitest';
import {
  ApiRequestError,
  getApiErrorCode,
  getApiErrorDetails,
  getApiErrorMessage,
  throwOnApiError,
} from './client';

const errorBody = {
  error: {
    code: 'REQUEST_REVISION_CONFLICT',
    message: 'Yêu cầu đã được cập nhật bởi người khác.',
    requestId: 'req-1',
    details: { currentRevision: 3, currentStatus: 'accepted' },
  },
};

describe('ApiRequestError', () => {
  it('carries status, code and details', () => {
    const error = new ApiRequestError('Xung đột', 409, 'REQUEST_REVISION_CONFLICT', {
      currentRevision: 3,
    });

    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(409);
    expect(error.code).toBe('REQUEST_REVISION_CONFLICT');
    expect(error.details).toEqual({ currentRevision: 3 });
  });

  it('details mặc định là undefined khi không truyền', () => {
    expect(new ApiRequestError('Lỗi', 500).details).toBeUndefined();
  });
});

describe('getApiErrorDetails', () => {
  it('trả details object từ envelope lỗi', () => {
    expect(getApiErrorDetails(errorBody)).toEqual({
      currentRevision: 3,
      currentStatus: 'accepted',
    });
  });

  it('trả undefined khi thiếu details hoặc details không phải object thuần', () => {
    expect(getApiErrorDetails({ error: { code: 'NOT_FOUND' } })).toBeUndefined();
    expect(getApiErrorDetails({ error: { details: 'oops' } })).toBeUndefined();
    expect(getApiErrorDetails({ error: { details: [1, 2] } })).toBeUndefined();
    expect(getApiErrorDetails(null)).toBeUndefined();
    expect(getApiErrorDetails(undefined)).toBeUndefined();
  });
});

describe('getApiErrorCode / getApiErrorMessage', () => {
  it('đọc code và message từ envelope', () => {
    expect(getApiErrorCode(errorBody)).toBe('REQUEST_REVISION_CONFLICT');
    expect(getApiErrorMessage(errorBody, 'Dự phòng')).toBe(
      'Yêu cầu đã được cập nhật bởi người khác.',
    );
  });

  it('dùng fallback khi envelope thiếu message', () => {
    expect(getApiErrorMessage({}, 'Dự phòng')).toBe('Dự phòng');
    expect(getApiErrorCode({})).toBeNull();
  });
});

describe('throwOnApiError', () => {
  it('không ném gì khi response ok', () => {
    expect(() => throwOnApiError({ ok: true, status: 200 }, errorBody, 'Dự phòng')).not.toThrow();
  });

  it('ném ApiRequestError mang cả code và details khi response lỗi', () => {
    let caught: unknown;
    try {
      throwOnApiError({ ok: false, status: 409 }, errorBody, 'Dự phòng');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiRequestError);
    const apiError = caught as InstanceType<typeof ApiRequestError>;
    expect(apiError.status).toBe(409);
    expect(apiError.code).toBe('REQUEST_REVISION_CONFLICT');
    expect(apiError.message).toBe('Yêu cầu đã được cập nhật bởi người khác.');
    expect(apiError.details).toEqual({ currentRevision: 3, currentStatus: 'accepted' });
  });

  it('dùng thông điệp dự phòng khi body lỗi không đúng khuôn', () => {
    expect(() => throwOnApiError({ ok: false, status: 500 }, undefined, 'Máy chủ lỗi')).toThrow(
      'Máy chủ lỗi',
    );
  });
});
