import type { ServerRun } from '@aether/contracts';
import { describe, expect, it } from 'vitest';
import {
  getStartBlockForRun,
  isSameOrder,
  moveInOrder,
  pendingRunsOf,
  summarizeServerItems,
} from './queue-model';

function makeRun(overrides: Partial<ServerRun> = {}): ServerRun {
  return {
    id: 'run-1',
    requestId: 'req-1',
    requestTitle: 'Perf test',
    project: { id: 'p1', code: 'ONE1', name: 'Dự án Một' },
    mode: 'draft',
    durationMinutes: 30,
    status: 'scheduled',
    queuePosition: 1,
    plannedLane: 1,
    plannedStartAt: '2027-01-02T02:00:00.000Z',
    plannedEndAt: '2027-01-02T02:30:00.000Z',
    actualStartAt: null,
    actualEndAt: null,
    blockedAt: null,
    blockedReason: null,
    revision: 1,
    createdAt: '2027-01-02T01:00:00.000Z',
    updatedAt: '2027-01-02T01:00:00.000Z',
    ...overrides,
  };
}

describe('moveInOrder / isSameOrder', () => {
  it('hoán đổi vị trí kề và giữ nguyên khi chạm biên', () => {
    expect(moveInOrder(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveInOrder(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
    expect(moveInOrder(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
    expect(isSameOrder(['a', 'b'], ['a', 'b'])).toBe(true);
    expect(isSameOrder(['a', 'b'], ['b', 'a'])).toBe(false);
  });
});

describe('pendingRunsOf', () => {
  it('chỉ gồm queued/scheduled và sắp theo vị trí', () => {
    const runs = [
      makeRun({ id: 'c', queuePosition: 3 }),
      makeRun({ id: 'a', queuePosition: 1 }),
      makeRun({ id: 'x', status: 'in_progress', queuePosition: null }),
      makeRun({
        id: 'b',
        status: 'queued',
        queuePosition: 2,
        plannedLane: null,
        plannedStartAt: null,
        plannedEndAt: null,
      }),
    ];
    expect(pendingRunsOf(runs).map((run) => run.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('getStartBlockForRun', () => {
  const now = new Date('2027-01-02T02:00:00.000Z');

  it('cho chạy khi đến giờ, đầu làn và làn trống', () => {
    const run = makeRun();
    expect(getStartBlockForRun(run, [run], now)).toBeNull();
  });

  it('chưa đến giờ → NOT_DUE; làn bận → LANE_BUSY; không đầu làn → NOT_HEAD', () => {
    const run = makeRun();
    expect(getStartBlockForRun(run, [run], new Date('2027-01-02T01:00:00.000Z'))).toBe('NOT_DUE');
    const busy = makeRun({ id: 'other', status: 'in_progress', queuePosition: null });
    expect(getStartBlockForRun(run, [run, busy], now)).toBe('LANE_BUSY');
    const earlier = makeRun({
      id: 'earlier',
      queuePosition: 2,
      plannedStartAt: '2027-01-02T01:30:00.000Z',
      plannedEndAt: '2027-01-02T02:00:00.000Z',
    });
    expect(getStartBlockForRun(run, [run, earlier], now)).toBe('NOT_HEAD');
  });
});

describe('summarizeServerItems', () => {
  it('gom khung Server theo trạng thái, bỏ qua item QA', () => {
    const base = {
      id: 'x',
      kind: 'server' as const,
      runId: 'x',
      requestId: 'r1',
      requestTitle: 'T',
      project: { id: 'p1', code: 'ONE1', name: 'Một' },
      startsAt: '2027-01-02T02:00:00.000Z',
      endsAt: '2027-01-02T03:00:00.000Z',
      mode: 'test' as const,
    };
    const summary = summarizeServerItems([
      { ...base, id: 'a', status: 'in_progress' },
      { ...base, id: 'b', status: 'scheduled' },
      { ...base, id: 'c', status: 'completed' },
      {
        id: 'q',
        kind: 'qa' as const,
        requestId: 'r2',
        requestTitle: 'QA',
        project: base.project,
        assignee: { id: 'u1', email: 'qa@garena.vn', displayName: 'QA' },
        startsAt: base.startsAt,
        endsAt: base.endsAt,
        status: 'scheduled' as const,
        note: null,
      },
    ]);
    expect(summary.running.map((item) => item.id)).toEqual(['a']);
    expect(summary.upcoming.map((item) => item.id)).toEqual(['b']);
    expect(summary.completed.map((item) => item.id)).toEqual(['c']);
  });
});
