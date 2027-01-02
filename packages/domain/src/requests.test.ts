import { describe, expect, it } from 'vitest';
import {
  canEditServerFields,
  canTransitionRequest,
  getServerDurationError,
  isRequestEditable,
  normalizeSearchText,
} from './requests.js';

describe('request state machine', () => {
  it('allows accept only from submitted requests of either kind (Phase 5 opens server)', () => {
    expect(canTransitionRequest('qa', 'submitted', 'accept')).toBe(true);
    expect(canTransitionRequest('server', 'submitted', 'accept')).toBe(true);
    expect(canTransitionRequest('qa', 'accepted', 'accept')).toBe(false);
  });

  it('allows complete only for accepted qa requests', () => {
    expect(canTransitionRequest('qa', 'accepted', 'complete')).toBe(true);
    expect(canTransitionRequest('server', 'accepted', 'complete')).toBe(false);
    expect(canTransitionRequest('qa', 'submitted', 'complete')).toBe(false);
  });

  it('allows cancel from submitted and accepted', () => {
    expect(canTransitionRequest('qa', 'submitted', 'cancel')).toBe(true);
    expect(canTransitionRequest('server', 'accepted', 'cancel')).toBe(true);
    expect(canTransitionRequest('qa', 'completed', 'cancel')).toBe(false);
    expect(canTransitionRequest('qa', 'cancelled', 'cancel')).toBe(false);
  });
});

describe('server duration rules', () => {
  it('requires exactly 360 minutes for test mode', () => {
    expect(getServerDurationError('test', 360)).toBeNull();
    expect(getServerDurationError('test', 359)).toBe('SERVER_DURATION_INVALID');
  });

  it('requires draft duration in 30..360 step 30', () => {
    expect(getServerDurationError('draft', 30)).toBeNull();
    expect(getServerDurationError('draft', 360)).toBeNull();
    expect(getServerDurationError('draft', 31)).toBe('SERVER_DURATION_INVALID');
    expect(getServerDurationError('draft', 390)).toBe('SERVER_DURATION_INVALID');
  });
});

describe('request editability', () => {
  it('allows server mode edits only while submitted', () => {
    expect(canEditServerFields('submitted')).toBe(true);
    expect(canEditServerFields('accepted')).toBe(false);
    // Field chung (tiêu đề/mô tả/ưu tiên) vẫn sửa được khi accepted.
    expect(isRequestEditable('server', 'accepted', false)).toBe(true);
  });

  it('blocks edits while a server run is in progress', () => {
    expect(isRequestEditable('qa', 'accepted', true)).toBe(false);
  });

  it('blocks edits on terminal requests', () => {
    expect(isRequestEditable('qa', 'completed', false)).toBe(false);
    expect(isRequestEditable('qa', 'cancelled', false)).toBe(false);
  });
});

describe('normalizeSearchText', () => {
  it('strips Vietnamese diacritics and lowercases', () => {
    expect(normalizeSearchText('  Kiểm Thử Đăng Nhập Đẹp ')).toBe('kiem thu dang nhap dep');
  });
});
