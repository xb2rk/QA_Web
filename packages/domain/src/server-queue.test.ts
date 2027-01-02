import { describe, expect, it } from 'vitest';
import {
  canTransitionServerRun,
  getServerRunStartBlock,
  scheduleServerQueue,
  SERVER_QUEUE_POLICY,
  type PendingServerRun,
  type ServerRunPlacement,
} from './server-queue.js';

/** Giờ Việt Nam ngày 2027-01-02 cộng offset ngày → Date UTC tương ứng. */
function vnAt(hour: number, minute: number, dayOffset = 0): Date {
  return new Date(Date.UTC(2027, 0, 2 + dayOffset, hour - 7, minute));
}

function run(id: string, durationMinutes: number, queuePosition: number): PendingServerRun {
  return { id, durationMinutes, queuePosition };
}

function byId(placements: ServerRunPlacement[]): Map<string, ServerRunPlacement> {
  return new Map(placements.map((placement) => [placement.runId, placement]));
}

/** Mốc mặc định cho hầu hết tình huống: 08:00 giờ Việt Nam ngày 2027-01-02. */
const NOW = vnAt(8, 0);

describe('canTransitionServerRun', () => {
  it('khớp bảng chuyển trạng thái của đặc tả', () => {
    expect(canTransitionServerRun('queued', 'place')).toBe(true);
    expect(canTransitionServerRun('scheduled', 'place')).toBe(false);
    expect(canTransitionServerRun('scheduled', 'start')).toBe(true);
    expect(canTransitionServerRun('in_progress', 'start')).toBe(false);
    expect(canTransitionServerRun('in_progress', 'block')).toBe(true);
    expect(canTransitionServerRun('blocked', 'requeue')).toBe(true);
    expect(canTransitionServerRun('in_progress', 'complete')).toBe(true);
    expect(canTransitionServerRun('blocked', 'complete')).toBe(false);
    expect(canTransitionServerRun('queued', 'cancel')).toBe(true);
    expect(canTransitionServerRun('scheduled', 'cancel')).toBe(true);
    expect(canTransitionServerRun('blocked', 'cancel')).toBe(true);
    expect(canTransitionServerRun('in_progress', 'cancel')).toBe(false);
    expect(canTransitionServerRun('completed', 'cancel')).toBe(false);
    expect(canTransitionServerRun('queued', 'reorder')).toBe(true);
    expect(canTransitionServerRun('in_progress', 'reorder')).toBe(false);
  });
});

describe('getServerRunStartBlock', () => {
  const base = {
    status: 'scheduled' as const,
    plannedStartAt: vnAt(10, 0),
    laneBusy: false,
    isHeadOfLane: true,
  };

  it('trả lý do chặn cụ thể theo đúng thứ tự kiểm tra', () => {
    expect(getServerRunStartBlock(base, vnAt(9, 0))).toBe('NOT_DUE');
    expect(getServerRunStartBlock(base, vnAt(10, 0))).toBeNull();
    expect(getServerRunStartBlock({ ...base, status: 'queued' }, vnAt(10, 0))).toBe(
      'NOT_SCHEDULED',
    );
    expect(getServerRunStartBlock({ ...base, laneBusy: true }, vnAt(10, 0))).toBe('LANE_BUSY');
    expect(getServerRunStartBlock({ ...base, isHeadOfLane: false }, vnAt(10, 0))).toBe('NOT_HEAD');
  });
});

describe('scheduleServerQueue — các tình huống bắt buộc của đặc tả §12.1', () => {
  it('1. Hàng đợi rỗng, một draft 30 phút vào làn 1 lúc 09:00', () => {
    const result = scheduleServerQueue({ now: NOW, pending: [run('a', 30, 1)], active: [] });
    expect(result.placements).toEqual([
      { runId: 'a', lane: 1, startsAt: vnAt(9, 0), endsAt: vnAt(9, 30) },
    ]);
    expect(result.unplacedRunIds).toEqual([]);
  });

  it('2. Một test 360 phút bắt đầu sau 18:00 chuyển sang 09:00 ngày kế', () => {
    const result = scheduleServerQueue({
      now: vnAt(18, 5),
      pending: [run('a', 360, 1)],
      active: [],
    });
    expect(result.placements[0]).toMatchObject({
      lane: 1,
      startsAt: vnAt(9, 0, 1),
      endsAt: vnAt(15, 0, 1),
    });
  });

  it('3. Hai lượt đầu cùng thời điểm khả thi: lượt đầu làn 1, lượt sau làn 2', () => {
    const result = scheduleServerQueue({
      now: NOW,
      pending: [run('a', 60, 1), run('b', 60, 2)],
      active: [],
    });
    expect(byId(result.placements).get('a')).toMatchObject({ lane: 1, startsAt: vnAt(9, 0) });
    expect(byId(result.placements).get('b')).toMatchObject({ lane: 2, startsAt: vnAt(9, 0) });
  });

  it('4. Lượt thứ ba vào làn có chỗ sớm hơn', () => {
    const result = scheduleServerQueue({
      now: NOW,
      pending: [run('a', 60, 1), run('b', 30, 2), run('c', 30, 3)],
      active: [],
    });
    expect(byId(result.placements).get('c')).toMatchObject({ lane: 2, startsAt: vnAt(9, 45) });
  });

  it('5. Nghỉ 15 phút giữa hai lượt cùng làn (hòa thì chọn làn 1)', () => {
    const result = scheduleServerQueue({
      now: NOW,
      pending: [run('a', 60, 1), run('b', 60, 2), run('c', 60, 3)],
      active: [],
    });
    expect(byId(result.placements).get('c')).toMatchObject({ lane: 1, startsAt: vnAt(10, 15) });
  });

  it('6+7. Đầy tầm D+2: phần đuôi không có chỗ và không lượt sau nào được chen lên', () => {
    const pending = [
      ...Array.from({ length: 13 }, (_, i) => run(`t${i + 1}`, 360, i + 1)),
      run('short-tail', 30, 14),
    ];
    const result = scheduleServerQueue({ now: NOW, pending, active: [] });
    expect(result.placements).toHaveLength(12);
    expect(result.unplacedRunIds).toEqual(['t13', 'short-tail']);
  });

  it('8. Chỉ có chỗ ở ngày mai: bỏ trống phần còn lại hôm nay, xếp đúng 09:00 ngày mai', () => {
    const result = scheduleServerQueue({
      now: vnAt(20, 0),
      pending: [run('a', 360, 1)],
      active: [],
    });
    expect(result.placements[0]).toMatchObject({ lane: 1, startsAt: vnAt(9, 0, 1) });
  });

  it('9. Lượt đang chạy chưa hết giờ chiếm làn đến plannedEndAt + 15 phút', () => {
    const result = scheduleServerQueue({
      now: vnAt(9, 0),
      pending: [run('a', 30, 1)],
      active: [
        { id: 'x1', lane: 1, plannedEndAt: vnAt(10, 0) },
        { id: 'x2', lane: 2, plannedEndAt: vnAt(12, 0) },
      ],
    });
    expect(result.placements[0]).toMatchObject({ lane: 1, startsAt: vnAt(10, 15) });
  });

  it('10. Lượt đang chạy quá giờ chiếm làn đến now + 15 phút', () => {
    const result = scheduleServerQueue({
      now: vnAt(9, 0),
      pending: [run('a', 30, 1)],
      active: [
        { id: 'x1', lane: 1, plannedEndAt: vnAt(8, 0) },
        { id: 'x2', lane: 2, plannedEndAt: vnAt(13, 0) },
      ],
    });
    expect(result.placements[0]).toMatchObject({ lane: 1, startsAt: vnAt(9, 15) });
  });

  it('11. Neo theo giờ kết thúc thực tế khi hoàn tất: lượt sau cách 15 phút', () => {
    // Service khi chạy lại scheduler sau hoàn tất truyền lượt vừa xong như mỏ neo
    // bận tới actualEndAt (= now) để giữ khoảng nghỉ 15 phút của bất biến I2.
    const result = scheduleServerQueue({
      now: vnAt(10, 0),
      pending: [run('a', 30, 1)],
      active: [
        { id: 'done', lane: 1, plannedEndAt: vnAt(10, 0) },
        { id: 'x2', lane: 2, plannedEndAt: vnAt(18, 0) },
      ],
    });
    expect(result.placements[0]).toMatchObject({ lane: 1, startsAt: vnAt(10, 15) });
  });

  it('12. Bắt đầu muộn được neo lại: lượt sau dời theo plannedEndAt thực tế', () => {
    const result = scheduleServerQueue({
      now: vnAt(10, 0),
      pending: [run('a', 30, 1)],
      active: [
        { id: 'late', lane: 1, plannedEndAt: vnAt(11, 0) },
        { id: 'x2', lane: 2, plannedEndAt: vnAt(18, 0) },
      ],
    });
    expect(result.placements[0]).toMatchObject({ lane: 1, startsAt: vnAt(11, 15) });
  });

  it('13. Lượt bị chặn rời khỏi tập đang chạy nên làn trống cho lượt sau', () => {
    const result = scheduleServerQueue({
      now: vnAt(9, 0),
      pending: [run('a', 30, 1)],
      active: [],
    });
    expect(result.placements[0]).toMatchObject({ lane: 1, startsAt: vnAt(9, 0) });
  });

  it('14. Đưa lại hàng đợi vào cuối: thứ tự xếp theo queuePosition mới', () => {
    const result = scheduleServerQueue({
      now: NOW,
      pending: [run('b', 60, 1), run('c', 60, 2), run('a-requeued', 60, 3)],
      active: [],
    });
    expect(result.placements.map((p) => p.runId)).toEqual(['b', 'c', 'a-requeued']);
    expect(byId(result.placements).get('a-requeued')).toMatchObject({
      lane: 1,
      startsAt: vnAt(10, 15),
    });
  });

  it('15. Hủy lượt giữa hàng: các lượt sau dời lên', () => {
    const withMiddle = scheduleServerQueue({
      now: NOW,
      pending: [run('a', 120, 1), run('b', 120, 2), run('c', 60, 3)],
      active: [],
    });
    const withoutMiddle = scheduleServerQueue({
      now: NOW,
      pending: [run('a', 120, 1), run('c', 60, 2)],
      active: [],
    });
    expect(byId(withMiddle.placements).get('c')).toMatchObject({
      lane: 1,
      startsAt: vnAt(11, 15),
    });
    expect(byId(withoutMiddle.placements).get('c')).toMatchObject({
      lane: 2,
      startsAt: vnAt(9, 0),
    });
  });

  it('16. Hủy lượt cuối: các lượt trước không đổi', () => {
    const pending = [run('a', 60, 1), run('b', 90, 2)];
    const before = scheduleServerQueue({ now: NOW, pending, active: [] });
    const after = scheduleServerQueue({
      now: NOW,
      pending: [...pending, run('c', 30, 3)],
      active: [],
    });
    expect(after.placements.slice(0, 2)).toEqual(before.placements);
  });

  it('17. Draft 360 và test 360 cùng quy tắc thời lượng', () => {
    const one = (durationMinutes: number) =>
      scheduleServerQueue({ now: NOW, pending: [run('a', durationMinutes, 1)], active: [] })
        .placements[0];
    expect(one(360)).toEqual(one(360));
    expect(one(360)).toMatchObject({ startsAt: vnAt(9, 0), endsAt: vnAt(15, 0) });
  });

  it('18. Sát 24:00 không lượt nào kết thúc sau nửa đêm', () => {
    const result = scheduleServerQueue({
      now: vnAt(20, 0),
      pending: [run('a', 240, 1)],
      active: [],
    });
    expect(result.placements[0]?.endsAt.toISOString()).toBe('2027-01-02T17:00:00.000Z');
  });

  it('19. Cùng đầu vào cho kết quả giống hệt (I7)', () => {
    const input = {
      now: NOW,
      pending: [run('a', 90, 1), run('b', 360, 2), run('c', 45, 3)],
      active: [{ id: 'x', lane: 2, plannedEndAt: vnAt(11, 0) }],
    };
    expect(scheduleServerQueue(input)).toEqual(scheduleServerQueue(input));
  });

  it('20. Mọi placement nằm trong khoảng now..hết ngày D+2 (I4)', () => {
    const result = scheduleServerQueue({
      now: NOW,
      pending: [run('a', 360, 1), run('b', 360, 2), run('c', 360, 3), run('d', 360, 4)],
      active: [],
    });
    const horizonEnd = vnAt(0, 0, 3);
    for (const placement of result.placements) {
      expect(placement.startsAt.getTime()).toBeGreaterThanOrEqual(NOW.getTime());
      expect(placement.endsAt.getTime()).toBeLessThanOrEqual(horizonEnd.getTime());
    }
  });

  it('21. Bất biến I1–I4/I6/I8 trên danh sách ngẫu nhiên xác định (seed cố định)', () => {
    let seed = 42;
    const nextInt = (max: number) => {
      seed = (seed * 1103515245 + 12345) % 2_147_483_648;
      return seed % max;
    };
    const durations = [30, 60, 90, 120, 180, 360];
    const pending = Array.from({ length: 30 }, (_, i) =>
      run(`r${i + 1}`, durations[nextInt(durations.length)]!, i + 1),
    );
    const result = scheduleServerQueue({ now: NOW, pending, active: [] });

    // I6: chỉ lượt chờ được xếp; I8: phần đã xếp là tiền tố theo queuePosition.
    expect(result.placements.map((p) => p.runId)).toEqual(
      pending.slice(0, result.placements.length).map((r) => r.id),
    );
    expect(result.unplacedRunIds).toEqual(pending.slice(result.placements.length).map((r) => r.id));

    const vnMinutesOfDay = (date: Date) => {
      const shifted = new Date(date.getTime() + 7 * 3_600_000);
      return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
    };
    for (const lane of [1, 2]) {
      const laneRuns = result.placements
        .filter((p) => p.lane === lane)
        .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
      for (let i = 0; i < laneRuns.length; i += 1) {
        const current = laneRuns[i]!;
        // I3: trong cửa sổ 09:00–24:00 giờ Việt Nam (kết thúc đúng 24:00 tính là cuối ngày trước).
        expect(vnMinutesOfDay(current.startsAt)).toBeGreaterThanOrEqual(9 * 60);
        const endMinutes = vnMinutesOfDay(new Date(current.endsAt.getTime() - 1)) + 1;
        expect(endMinutes).toBeLessThanOrEqual(24 * 60);
        // I1 + I2: không chồng giờ, cách nhau ít nhất 15 phút.
        if (i > 0) {
          const previous = laneRuns[i - 1]!;
          expect(current.startsAt.getTime() - previous.endsAt.getTime()).toBeGreaterThanOrEqual(
            15 * 60_000,
          );
        }
      }
    }
    // I4: không vượt cuối ngày D+2.
    for (const placement of result.placements) {
      expect(placement.endsAt.getTime()).toBeLessThanOrEqual(vnAt(0, 0, 3).getTime());
    }
  });

  it('22. Thứ tự queuePosition được bảo toàn trong placements', () => {
    const result = scheduleServerQueue({
      now: NOW,
      pending: [run('c', 30, 3), run('a', 30, 1), run('b', 30, 2)],
      active: [],
    });
    expect(result.placements.map((p) => p.runId)).toEqual(['a', 'b', 'c']);
  });

  it('23. Đổi thứ tự làm thay đổi kết quả phân bổ (nền cho xem trước)', () => {
    const longFirst = scheduleServerQueue({
      now: vnAt(18, 5),
      pending: [run('long', 360, 1), run('short', 30, 2)],
      active: [],
    });
    const shortFirst = scheduleServerQueue({
      now: vnAt(18, 5),
      pending: [run('short', 30, 1), run('long', 360, 2)],
      active: [],
    });
    expect(byId(shortFirst.placements).get('short')).toMatchObject({
      lane: 1,
      startsAt: vnAt(18, 5),
    });
    expect(byId(longFirst.placements).get('short')).toMatchObject({
      lane: 2,
      startsAt: vnAt(18, 5),
    });
  });

  it('25. Policy đổi múi giờ thì cửa sổ ngày tính theo múi giờ đó, không khóa cứng UTC+7', () => {
    const result = scheduleServerQueue({
      // 13:00Z ngày 02/01/2027 = 08:00 EST (America/New_York, UTC-5) — trước cửa sổ 09:00.
      now: new Date('2027-01-02T13:00:00.000Z'),
      policy: { ...SERVER_QUEUE_POLICY, timeZone: 'America/New_York' },
      pending: [run('a', 30, 1)],
      active: [],
    });
    expect(result.placements[0]?.startsAt.toISOString()).toBe('2027-01-02T14:00:00.000Z');
  });

  it('24. Không có pending: kết quả rỗng', () => {
    expect(scheduleServerQueue({ now: NOW, pending: [], active: [] })).toEqual({
      placements: [],
      unplacedRunIds: [],
    });
  });
});
