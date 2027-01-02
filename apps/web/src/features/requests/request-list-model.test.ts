import { describe, expect, it } from 'vitest';
import { formatRelativeTimeVI } from './format';
import {
  buildKindTabs,
  getActiveFilterKeys,
  toRequestApiQuery,
  withRequestListDefaults,
} from './request-list-model';

describe('withRequestListDefaults', () => {
  it('defaults to open-only, priority sort, first page', () => {
    expect(withRequestListDefaults({})).toMatchObject({
      mine: false,
      openOnly: true,
      sort: 'priority',
      page: 1,
      pageSize: 20,
    });
  });

  it('keeps explicit values but resets page to 1 when filters change via helper params', () => {
    expect(withRequestListDefaults({ page: 3, openOnly: false })).toMatchObject({
      page: 3,
      openOnly: false,
    });
  });
});

describe('buildKindTabs', () => {
  it('counts all as qa plus server from facets', () => {
    expect(
      buildKindTabs({
        byKind: { qa: 3, server: 2 },
        byStatus: { submitted: 5, accepted: 0, completed: 0, cancelled: 0 },
      }),
    ).toEqual([
      { key: 'all', label: 'Tất cả', count: 5 },
      { key: 'qa', label: 'QA', count: 3 },
      { key: 'server', label: 'Server', count: 2 },
    ]);
  });
});

describe('getActiveFilterKeys', () => {
  it('is empty at web defaults', () => {
    expect(
      getActiveFilterKeys(withRequestListDefaults({}), { includeProjectFilter: true }),
    ).toEqual([]);
  });

  it('lists status, priority, project, mine, open-all and sort deviations', () => {
    const params = withRequestListDefaults({
      status: 'submitted',
      priority: 'urgent',
      projectId: 'p1',
      mine: true,
      openOnly: false,
      sort: 'oldest',
    });
    expect(getActiveFilterKeys(params, { includeProjectFilter: true })).toEqual([
      'status',
      'priority',
      'project',
      'mine',
      'sort',
    ]);
    expect(getActiveFilterKeys(params, { includeProjectFilter: false })).not.toContain('project');
    // Không chọn trạng thái cụ thể mà tắt "đang mở" cũng là một bộ lọc đang áp.
    expect(
      getActiveFilterKeys(withRequestListDefaults({ openOnly: false }), {
        includeProjectFilter: true,
      }),
    ).toEqual(['openOnly']);
  });
});

describe('toRequestApiQuery', () => {
  it('sends boolean strings only when active and omits project in project scope', () => {
    const params = withRequestListDefaults({ mine: true, q: 'kiem thu' });
    expect(toRequestApiQuery(params, { scopedProjectId: 'p1' })).toMatchObject({
      q: 'kiem thu',
      mine: 'true',
      openOnly: 'true',
      page: 1,
      pageSize: 20,
      sort: 'priority',
    });
    expect(toRequestApiQuery(params, { scopedProjectId: 'p1' }).projectId).toBeUndefined();
    expect(toRequestApiQuery(params, {})).toMatchObject({ openOnly: 'true' });
  });

  it('omits mine/openOnly when false', () => {
    const params = withRequestListDefaults({ openOnly: false });
    const query = toRequestApiQuery(params, {});
    expect(query.mine).toBeUndefined();
    expect(query.openOnly).toBeUndefined();
  });
});

describe('formatRelativeTimeVI', () => {
  const now = new Date('2027-01-10T12:00:00.000Z');
  it('formats minutes, hours and days in Vietnamese', () => {
    expect(formatRelativeTimeVI('2027-01-10T11:59:00.000Z', now)).toBe('1 phút trước');
    expect(formatRelativeTimeVI('2027-01-10T09:00:00.000Z', now)).toBe('3 giờ trước');
    expect(formatRelativeTimeVI('2027-01-07T12:00:00.000Z', now)).toBe('3 ngày trước');
    expect(formatRelativeTimeVI('2027-01-10T12:00:00.000Z', now)).toBe('Vừa xong');
  });
});
