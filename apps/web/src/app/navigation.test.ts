import { ClipboardList } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { buildMenuSections, getHeaderLocation, type NavItem } from './navigation';

type RouterWithRoutesArg = Parameters<typeof buildMenuSections>[0];

function fakeRouter(): RouterWithRoutesArg {
  return {
    routesById: {
      requests: {
        id: '_app/requests/',
        fullPath: '/requests',
        options: {
          staticData: {
            title: 'Yêu cầu QA',
            icon: ClipboardList,
            navGroup: 'Công việc',
            capability: { anyOf: ['request:read'], systemRoles: ['admin', 'qa'] },
          },
        },
      },
    },
  } as unknown as RouterWithRoutesArg;
}

function firstItem(router: RouterWithRoutesArg, badges?: Record<string, number>): NavItem {
  const sections = buildMenuSections(router, ['request:read'], false, 'qa', badges);
  const item = sections[0]?.items[0];
  if (!item) throw new Error('Không có nav item nào');
  return item;
}

describe('buildMenuSections badges', () => {
  it('gắn số đếm badge theo đường dẫn khi được cung cấp', () => {
    expect(firstItem(fakeRouter(), { '/requests': 3 }).badge).toBe(3);
  });

  it('khớp badge kể cả khi fullPath của route index có dấu / cuối', () => {
    const router = {
      routesById: {
        requests: {
          id: '_app/requests/',
          fullPath: '/requests/',
          options: {
            staticData: {
              title: 'Yêu cầu QA',
              icon: ClipboardList,
              navGroup: 'Công việc',
              capability: { anyOf: ['request:read'], systemRoles: ['admin', 'qa'] },
            },
          },
        },
      },
    } as unknown as RouterWithRoutesArg;
    expect(firstItem(router, { '/requests': 7 }).badge).toBe(7);
  });

  it('không gắn badge khi số đếm bằng 0 hoặc không truyền', () => {
    expect(firstItem(fakeRouter(), { '/requests': 0 }).badge).toBeUndefined();
    expect(firstItem(fakeRouter()).badge).toBeUndefined();
  });
});

describe('getHeaderLocation', () => {
  it('returns null when there is no distinct ancestor title', () => {
    expect(getHeaderLocation([])).toBeNull();
    expect(getHeaderLocation([{ staticData: { title: 'Tổng quan' } }])).toBeNull();
    expect(
      getHeaderLocation([{ staticData: { title: 'Debug' } }, { staticData: { title: 'Debug' } }]),
    ).toBeNull();
  });

  it('returns the nearest ancestor title that differs from the page title', () => {
    expect(
      getHeaderLocation([
        { staticData: {} },
        { staticData: { title: 'Dự án' } },
        { staticData: { title: 'Yêu cầu QA' } },
      ]),
    ).toBe('Dự án');
  });

  it('returns null when a matched route hides the header location', () => {
    expect(
      getHeaderLocation([
        { staticData: { title: 'Debug', headerHidden: true } },
        { staticData: { title: 'UI Kit' } },
      ]),
    ).toBeNull();
  });
});
