import { describe, expect, it } from 'vitest';
import { getHeaderLocation } from './navigation';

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
