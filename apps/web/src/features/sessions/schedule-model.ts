import type { QaScheduleItem, ScheduleItem, ServerScheduleItem } from '@aether/contracts';

export type { QaScheduleItem, ServerScheduleItem };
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
  assigneeId?: string | undefined;
  /** Mặc định ẩn phiên đã hủy để lịch bớt nhiễu; bật bằng toggle trên trang. */
  showCancelled?: boolean | undefined;
}

const parsedSearchSchema = z.object({
  view: scheduleViewSchema.optional().catch(undefined),
  date: dateKeySchema.optional().catch(undefined),
  projectId: z.uuid().optional().catch(undefined),
  assigneeId: z.uuid().optional().catch(undefined),
  cancelled: z.enum(['1']).optional().catch(undefined),
});

export function parseScheduleSearch(
  search: Record<string, unknown>,
  todayKey: string,
  options: { preferWeekOnSmall?: boolean | undefined } = {},
): ScheduleSearch {
  const parsed = parsedSearchSchema.parse(search);
  return {
    // Màn nhỏ mở liên kết trần (chưa có view trên URL) mặc định về tuần: lưới tháng
    // bị bóp ở 360px, còn tuần đọc được ngay. Đã có view tường minh thì giữ nguyên.
    view: parsed.view ?? (options.preferWeekOnSmall ? 'week' : 'month'),
    dateKey: parsed.date ?? todayKey,
    ...(parsed.projectId ? { projectId: parsed.projectId } : {}),
    ...(parsed.assigneeId ? { assigneeId: parsed.assigneeId } : {}),
    ...(parsed.cancelled ? { showCancelled: true } : {}),
  };
}

export interface ScheduleItemFilter {
  showCancelled?: boolean | undefined;
  assigneeId?: string | undefined;
}

/** Lọc phiên đã tải cho trang lịch: ẩn phiên đã hủy mặc định + lọc người phụ trách phía máy. */
export function filterScheduleItems(
  items: readonly ScheduleItem[],
  filter: ScheduleItemFilter,
): ScheduleItem[] {
  return items.filter((item) => {
    if (!filter.showCancelled && item.status === 'cancelled') return false;
    if (filter.assigneeId && (item.kind !== 'qa' || item.assignee.id !== filter.assigneeId)) {
      return false;
    }
    return true;
  });
}

export interface ScheduleAssigneeOption {
  id: string;
  email: string;
  displayName: string;
}

/** Danh sách người phụ trách suy từ dữ liệu lịch đã tải (dùng cho bộ lọc, không cần quyền quản lý lịch). */
export function collectAssignees(items: readonly ScheduleItem[]): ScheduleAssigneeOption[] {
  const byId = new Map<string, ScheduleAssigneeOption>();
  for (const item of items) {
    if (item.kind !== 'qa') continue;
    if (!byId.has(item.assignee.id)) byId.set(item.assignee.id, { ...item.assignee });
  }
  return [...byId.values()].sort((a, b) => a.displayName.localeCompare(b.displayName, 'vi'));
}

const VN_INPUT_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** ISO → giá trị `datetime-local` theo giờ Việt Nam, bất kể múi giờ của máy người dùng. */
export function vnInputValue(iso: string): string {
  const parts = new Map(VN_INPUT_FORMAT.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${parts.get('year')}-${parts.get('month')}-${parts.get('day')}T${parts.get('hour')}:${parts.get('minute')}`;
}

/** Giá trị `datetime-local` nhập theo giờ Việt Nam → Date đúng (Việt Nam không có DST, UTC+7 cố định). */
export function vnWallTimeToDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) return new Date(Number.NaN);
  const [, yearRaw, monthRaw, dayRaw, hourRaw, minuteRaw, secondRaw] = match;
  const dateKey = `${yearRaw}-${monthRaw}-${dayRaw}`;
  const hour = Number(hourRaw);
  const minute = Number(minuteRaw);
  if (!isValidDateKey(dateKey) || hour > 23 || minute > 59) return new Date(Number.NaN);
  return new Date(
    Date.UTC(
      Number(yearRaw),
      Number(monthRaw) - 1,
      Number(dayRaw),
      hour - 7,
      minute,
      Number(secondRaw ?? '0'),
    ),
  );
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
  sessions: QaScheduleItem[];
  serverRuns: ServerScheduleItem[];
}

export function buildMonthGrid(anchorKey: string, items: readonly ScheduleItem[]): MonthCell[][] {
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
  const serverByDate = serverRunsByVnDate(items);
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
        serverRuns: serverByDate.get(current) ?? [],
      });
      current = addDaysKey(current, 1);
    }
    weeks.push(week);
  }
  return weeks;
}

/** Gán khung lượt Server vào ngày bắt đầu theo giờ Việt Nam (lượt không vượt nửa đêm). */
export function serverRunsByVnDate(
  items: readonly ScheduleItem[],
): Map<string, ServerScheduleItem[]> {
  const grouped = new Map<string, ServerScheduleItem[]>();
  const sorted = [...items].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  for (const item of sorted) {
    if (item.kind !== 'server') continue;
    const key = vietnamDateKey(new Date(item.startsAt));
    const list = grouped.get(key) ?? [];
    list.push(item);
    grouped.set(key, list);
  }
  return grouped;
}

/** Gán phiên QA vào ngày bắt đầu theo giờ Việt Nam (phiên không vượt nửa đêm nên không cần tách khoảng). */
export function sessionsByVnDate(items: readonly ScheduleItem[]): Map<string, QaScheduleItem[]> {
  const grouped = new Map<string, QaScheduleItem[]>();
  const sorted = [...items].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  for (const item of sorted) {
    if (item.kind !== 'qa') continue;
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
