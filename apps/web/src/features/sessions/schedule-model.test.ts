import type { ScheduleItem } from '@aether/contracts';
import { describe, expect, it } from 'vitest';
import {
  buildMonthGrid,
  buildRange,
  formatVnTime,
  isValidDateKey,
  shiftAnchorKey,
  startOfWeekKey,
  vietnamDateKey,
  vnDayStartISO,
} from './schedule-model';

function item(overrides: Partial<ScheduleItem> = {}): ScheduleItem {
  return {
    id: 'session-1',
    kind: 'qa',
    requestId: 'request-1',
    requestTitle: 'Kiểm thử thanh toán',
    project: { id: 'project-1', code: 'ONE1', name: 'Dự án Một' },
    assignee: { id: 'user-qa', email: 'qa@garena.vn', displayName: 'QA' },
    startsAt: '2027-02-01T02:00:00.000Z',
    endsAt: '2027-02-01T04:00:00.000Z',
    status: 'scheduled',
    note: null,
    ...overrides,
  };
}

describe('vietnamDateKey', () => {
  it('dùng ngày theo giờ Việt Nam kể cả khi UTC còn ngày trước', () => {
    // 18:30 UTC ngày 31/01 = 01:30 ngày 01/02 giờ Việt Nam.
    expect(vietnamDateKey(new Date('2027-01-31T18:30:00.000Z'))).toBe('2027-02-01');
    expect(vietnamDateKey(new Date('2027-02-01T16:00:00.000Z'))).toBe('2027-02-01');
  });
});

describe('buildMonthGrid', () => {
  it('tháng 2/2027 bắt đầu thứ Hai nên đúng 4 hàng, ô đầu là ngày mùng 1', () => {
    const grid = buildMonthGrid('2027-02-15', []);
    expect(grid).toHaveLength(4);
    expect(grid[0]?.[0]).toMatchObject({ key: '2027-02-01', inMonth: true });
    expect(grid.flat().every((cell) => cell.key.length === 10)).toBe(true);
  });

  it('tháng 1/2027 có 5 hàng và ô đệm thuộc tháng trước', () => {
    const grid = buildMonthGrid('2027-01-15', []);
    expect(grid).toHaveLength(5);
    expect(grid[0]?.[0]).toMatchObject({ key: '2026-12-28', inMonth: false });
    expect(grid.at(-1)?.at(-1)?.key).toBe('2027-01-31');
  });

  it('gán phiên vào ô theo ngày bắt đầu giờ Việt Nam', () => {
    const early = item({
      startsAt: '2027-01-31T18:30:00.000Z',
      endsAt: '2027-01-31T20:00:00.000Z',
    });
    const grid = buildMonthGrid('2027-02-15', [early]);
    const feb1 = grid.flat().find((cell) => cell.key === '2027-02-01');
    expect(feb1?.sessions).toEqual([early]);
  });

  it('đánh dấu cuối tuần theo thứ Bảy/Chủ nhật', () => {
    const grid = buildMonthGrid('2027-02-15', []);
    const byKey = new Map(grid.flat().map((cell) => [cell.key, cell]));
    expect(byKey.get('2027-02-06')?.isWeekend).toBe(true); // thứ Bảy
    expect(byKey.get('2027-02-07')?.isWeekend).toBe(true); // Chủ nhật
    expect(byKey.get('2027-02-08')?.isWeekend).toBe(false); // thứ Hai
  });
});

describe('shiftAnchorKey / startOfWeekKey', () => {
  it('chuyển tháng kẹp ngày cuối tháng đích', () => {
    expect(shiftAnchorKey('2027-01-31', 'month', 1)).toBe('2027-02-28');
    expect(shiftAnchorKey('2027-02-15', 'month', -1)).toBe('2027-01-15');
    expect(shiftAnchorKey('2027-02-15', 'week', 1)).toBe('2027-02-22');
    expect(shiftAnchorKey('2027-02-15', 'day', -1)).toBe('2027-02-14');
  });

  it('đầu tuần là thứ Hai', () => {
    expect(startOfWeekKey('2027-02-03')).toBe('2027-02-01'); // thứ Tư
    expect(startOfWeekKey('2027-02-07')).toBe('2027-02-01'); // Chủ nhật thuộc tuần trước
    expect(startOfWeekKey('2027-02-08')).toBe('2027-02-08'); // thứ Hai
  });
});

describe('buildRange', () => {
  it('khoảng tháng phủ đúng lưới hiển thị theo nửa đêm Việt Nam', () => {
    const range = buildRange('month', '2027-02-15');
    expect(range.fromKey).toBe('2027-02-01');
    expect(range.toKey).toBe('2027-03-01');
    expect(range.fromISO).toBe('2027-01-31T17:00:00.000Z');
    expect(range.toISO).toBe('2027-02-28T17:00:00.000Z');
  });

  it('khoảng tuần từ thứ Hai đến thứ Hai kế tiếp', () => {
    const range = buildRange('week', '2027-02-03');
    expect(range.fromKey).toBe('2027-02-01');
    expect(range.toKey).toBe('2027-02-08');
  });

  it('khoảng ngày là một ngày Việt Nam', () => {
    const range = buildRange('day', '2027-02-03');
    expect(range.fromKey).toBe('2027-02-03');
    expect(range.toKey).toBe('2027-02-04');
  });
});

describe('vnDayStartISO / formatVnTime / isValidDateKey', () => {
  it('nửa đêm Việt Nam là 17:00 UTC hôm trước', () => {
    expect(vnDayStartISO('2027-02-01')).toBe('2027-01-31T17:00:00.000Z');
  });

  it('định dạng giờ theo Việt Nam bất kể múi giờ máy', () => {
    expect(formatVnTime('2027-02-01T02:00:00.000Z')).toBe('09:00');
    expect(formatVnTime('2027-01-31T18:30:00.000Z')).toBe('01:30');
  });

  it('chỉ chấp nhận khóa ngày thật đúng định dạng', () => {
    expect(isValidDateKey('2027-02-28')).toBe(true);
    expect(isValidDateKey('2027-02-30')).toBe(false);
    expect(isValidDateKey('2027/02/01')).toBe(false);
    expect(isValidDateKey('2027-2-1')).toBe(false);
  });
});
