import { describe, expect, it } from 'vitest';
import {
  canEditQaSessionNote,
  canTransitionQaSession,
  getQaSessionTimeError,
  qaSessionTimesOverlap,
} from './sessions.js';

const NOW = new Date('2027-01-02T00:00:00.000Z'); // 07:00 giờ Việt Nam

function at(iso: string): Date {
  return new Date(iso);
}

describe('getQaSessionTimeError', () => {
  it('chấp nhận phiên hợp lệ trong tương lai', () => {
    expect(
      getQaSessionTimeError(at('2027-01-03T02:00:00.000Z'), at('2027-01-03T04:00:00.000Z'), NOW),
    ).toBeNull();
  });

  it('từ chối giờ bắt đầu không ở tương lai', () => {
    expect(
      getQaSessionTimeError(at('2027-01-01T02:00:00.000Z'), at('2027-01-01T04:00:00.000Z'), NOW),
    ).not.toBeNull();
    expect(getQaSessionTimeError(NOW, at('2027-01-02T02:00:00.000Z'), NOW)).not.toBeNull();
  });

  it('từ chối thời lượng dưới 15 phút hoặc trên 8 giờ, chấp nhận đúng biên', () => {
    expect(
      getQaSessionTimeError(at('2027-01-03T02:00:00.000Z'), at('2027-01-03T02:14:00.000Z'), NOW),
    ).not.toBeNull();
    expect(
      getQaSessionTimeError(at('2027-01-03T02:00:00.000Z'), at('2027-01-03T02:15:00.000Z'), NOW),
    ).toBeNull();
    expect(
      getQaSessionTimeError(at('2027-01-03T02:00:00.000Z'), at('2027-01-03T10:00:00.000Z'), NOW),
    ).toBeNull();
    expect(
      getQaSessionTimeError(at('2027-01-03T02:00:00.000Z'), at('2027-01-03T11:00:00.000Z'), NOW),
    ).not.toBeNull();
  });

  it('từ chối mốc không theo bước 15 phút', () => {
    expect(
      getQaSessionTimeError(at('2027-01-03T02:10:00.000Z'), at('2027-01-03T04:00:00.000Z'), NOW),
    ).not.toBeNull();
    expect(
      getQaSessionTimeError(at('2027-01-03T02:00:30.000Z'), at('2027-01-03T04:00:00.000Z'), NOW),
    ).not.toBeNull();
  });

  it('từ chối phiên vắt qua nửa đêm giờ Việt Nam nhưng chấp nhận kết thúc đúng nửa đêm', () => {
    // 16:00–18:00 UTC = 23:00–01:00 giờ Việt Nam (sang ngày kế tiếp): không hợp lệ.
    expect(
      getQaSessionTimeError(at('2027-01-03T16:00:00.000Z'), at('2027-01-03T18:00:00.000Z'), NOW),
    ).not.toBeNull();
    // 15:00–17:00 UTC = 22:00–24:00 giờ Việt Nam: kết thúc đúng nửa đêm, hợp lệ.
    expect(
      getQaSessionTimeError(at('2027-01-03T15:00:00.000Z'), at('2027-01-03T17:00:00.000Z'), NOW),
    ).toBeNull();
  });

  it('từ chối khoảng không dương và ngày không hợp lệ', () => {
    expect(
      getQaSessionTimeError(at('2027-01-03T04:00:00.000Z'), at('2027-01-03T04:00:00.000Z'), NOW),
    ).not.toBeNull();
    expect(
      getQaSessionTimeError(new Date('x'), at('2027-01-03T04:00:00.000Z'), NOW),
    ).not.toBeNull();
  });
});

describe('qaSessionTimesOverlap', () => {
  it('phát hiện chồng lấn thật', () => {
    expect(
      qaSessionTimesOverlap(
        at('2027-01-03T02:00:00.000Z'),
        at('2027-01-03T04:00:00.000Z'),
        at('2027-01-03T03:00:00.000Z'),
        at('2027-01-03T05:00:00.000Z'),
      ),
    ).toBe(true);
  });

  it('hai phiên chạm đầu-cuối nhau không coi là trùng', () => {
    expect(
      qaSessionTimesOverlap(
        at('2027-01-03T02:00:00.000Z'),
        at('2027-01-03T04:00:00.000Z'),
        at('2027-01-03T04:00:00.000Z'),
        at('2027-01-03T06:00:00.000Z'),
      ),
    ).toBe(false);
    expect(
      qaSessionTimesOverlap(
        at('2027-01-03T05:00:00.000Z'),
        at('2027-01-03T06:00:00.000Z'),
        at('2027-01-03T02:00:00.000Z'),
        at('2027-01-03T04:00:00.000Z'),
      ),
    ).toBe(false);
  });
});

describe('canTransitionQaSession / canEditQaSessionNote', () => {
  it('chỉ phiên scheduled mới đổi lịch/hoàn tất/hủy được', () => {
    expect(canTransitionQaSession('scheduled', 'reschedule')).toBe(true);
    expect(canTransitionQaSession('scheduled', 'complete')).toBe(true);
    expect(canTransitionQaSession('scheduled', 'cancel')).toBe(true);
    expect(canTransitionQaSession('completed', 'reschedule')).toBe(false);
    expect(canTransitionQaSession('completed', 'complete')).toBe(false);
    expect(canTransitionQaSession('cancelled', 'cancel')).toBe(false);
  });

  it('ghi chú sửa được khi scheduled hoặc completed, không khi cancelled', () => {
    expect(canEditQaSessionNote('scheduled')).toBe(true);
    expect(canEditQaSessionNote('completed')).toBe(true);
    expect(canEditQaSessionNote('cancelled')).toBe(false);
  });
});
