import type { ScheduleItem } from '@aether/contracts';
import { z } from 'zod';

export type ScheduleView = 'month' | 'week' | 'day';

export const scheduleViewSchema = z.enum(['month', 'week', 'day']);

/** Khóa ngày `yyyy-mm-dd` theo lịch Việt Nam, dùng làm neo trên URL. */
export const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Định dạng ngày phải là yyyy-mm-dd.')
  .refine((value) => isValidDateKey(value), 'Ngày không tồn tại trong lịch.');

export interface ScheduleSearch {
  view: ScheduleView;
  dateKey: string;
  projectId?: string | undefined;
}

const parsedSearchSchema = z.object({
  view: scheduleViewSchema.optional().catch(undefined),
  date: dateKeySchema.optional().catch(undefined),
  projectId: z.uuid().optional().catch(undefined),
});

export function parseScheduleSearch(
  search: Record<string, unknown>,
  todayKey: string,
): ScheduleSearch {
  const parsed = parsedSearchSchema.parse(search);
  return {
    view: parsed.view ?? 'month',
    dateKey: parsed.date ?? todayKey,
    ...(parsed.projectId ? { projectId: parsed.projectId } : {}),
  };
}

export function isValidDateKey(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

interface DateKeyParts {
  year: number;
  month: number;
  day: number;
}

function parseDateKey(key: string): DateKeyParts {
  const [year, month, day] = key.split('-').map(Number);
  return { year: year!, month: month!, day: day! };
}

function toDateKey(parts: DateKeyParts): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

function toUtcDate(key: string): Date {
  const { year, month, day } = parseDateKey(key);
  return new Date(Date.UTC(year, month - 1, day));
}

export function addDaysKey(key: string, days: number): string {
  const date = toUtcDate(key);
  date.setUTCDate(date.getUTCDate() + days);
  return toDateKey({
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  });
}

/** Ngày giờ theo múi `Asia/Ho_Chi_Minh` dạng khóa ngày, bất kể múi giờ của máy. */
const VN_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function vietnamDateKey(date: Date): string {
  return VN_FORMAT.format(date);
}

export function todayKey(now: Date = new Date()): string {
  return vietnamDateKey(now);
}

/** 0 = Chủ nhật … 6 = Thứ Bảy theo ngày khóa (tính trên UTC để không lệch múi giờ). */
function weekdayOfKey(key: string): number {
  return toUtcDate(key).getUTCDay();
}

export function isWeekendKey(key: string): boolean {
  const day = weekdayOfKey(key);
  return day === 0 || day === 6;
}

/** Thứ Hai của tuần chứa ngày khóa. */
export function startOfWeekKey(key: string): string {
  const weekday = weekdayOfKey(key); // 0 CN … 6 T7
  const daysSinceMonday = (weekday + 6) % 7;
  return addDaysKey(key, -daysSinceMonday);
}

export function shiftAnchorKey(key: string, view: ScheduleView, delta: number): string {
  if (view === 'week') return addDaysKey(key, delta * 7);
  if (view === 'day') return addDaysKey(key, delta);
  const { year, month, day } = parseDateKey(key);
  const targetMonthIndex = year * 12 + (month - 1) + delta;
  const targetYear = Math.floor(targetMonthIndex / 12);
  const targetMonth = (targetMonthIndex % 12) + 1;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return toDateKey({ year: targetYear, month: targetMonth, day: Math.min(day, lastDay) });
}

/** Mốc nửa đêm Việt Nam của khóa ngày, dạng ISO UTC để gửi API. */
export function vnDayStartISO(key: string): string {
  const { year, month, day } = parseDateKey(key);
  return new Date(Date.UTC(year, month - 1, day, -7)).toISOString();
}

export interface ScheduleRange {
  fromKey: string;
  toKey: string;
  fromISO: string;
  toISO: string;
}

export function buildRange(view: ScheduleView, anchorKey: string): ScheduleRange {
  let fromKey: string;
  let toKey: string;
  if (view === 'day') {
    fromKey = anchorKey;
    toKey = addDaysKey(anchorKey, 1);
  } else if (view === 'week') {
    fromKey = startOfWeekKey(anchorKey);
    toKey = addDaysKey(fromKey, 7);
  } else {
    const grid = buildMonthGrid(anchorKey, []);
    fromKey = grid[0]![0]!.key;
    toKey = addDaysKey(grid.at(-1)!.at(-1)!.key, 1);
  }
  return { fromKey, toKey, fromISO: vnDayStartISO(fromKey), toISO: vnDayStartISO(toKey) };
}

export interface MonthCell {
  key: string;
  inMonth: boolean;
  isWeekend: boolean;
  sessions: ScheduleItem[];
}

export function buildMonthGrid(anchorKey: string, items: ScheduleItem[]): MonthCell[][] {
  const { year, month } = parseDateKey(anchorKey);
  const firstOfMonth = toDateKey({ year, month, day: 1 });
  const gridStart = startOfWeekKey(firstOfMonth);
  const lastOfMonth = toDateKey({
    year,
    month,
    day: new Date(Date.UTC(year, month, 0)).getUTCDate(),
  });
  const gridEnd = addDaysKey(startOfWeekKey(lastOfMonth), 6);

  const byDate = sessionsByVnDate(items);
  const weeks: MonthCell[][] = [];
  let current = gridStart;
  while (current <= gridEnd) {
    const week: MonthCell[] = [];
    for (let index = 0; index < 7; index += 1) {
      week.push({
        key: current,
        inMonth: current >= firstOfMonth && current <= lastOfMonth,
        isWeekend: isWeekendKey(current),
        sessions: byDate.get(current) ?? [],
      });
      current = addDaysKey(current, 1);
    }
    weeks.push(week);
  }
  return weeks;
}

/** Gán phiên vào ngày bắt đầu theo giờ Việt Nam (phiên không vượt nửa đêm nên không cần tách khoảng). */
export function sessionsByVnDate(items: ScheduleItem[]): Map<string, ScheduleItem[]> {
  const grouped = new Map<string, ScheduleItem[]>();
  const sorted = [...items].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  for (const item of sorted) {
    const key = vietnamDateKey(new Date(item.startsAt));
    const list = grouped.get(key) ?? [];
    list.push(item);
    grouped.set(key, list);
  }
  return grouped;
}

const VN_TIME_FORMAT = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function formatVnTime(iso: string): string {
  return VN_TIME_FORMAT.format(new Date(iso));
}

/** Tựa đề tháng/năm và ngày dài theo khóa ngày (định dạng trên UTC để không lệch ngày). */
export function formatMonthTitle(anchorKey: string): string {
  const { year, month } = parseDateKey(anchorKey);
  return `Tháng ${month}/${year}`;
}

export function formatDayTitle(key: string): string {
  const { year, month, day } = parseDateKey(key);
  const text = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
  return text.charAt(0).toUpperCase() + text.slice(1);
}
