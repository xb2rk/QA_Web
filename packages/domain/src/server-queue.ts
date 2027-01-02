export const serverRunStatuses = [
  'queued',
  'scheduled',
  'in_progress',
  'blocked',
  'completed',
  'cancelled',
] as const;
export type ServerRunStatus = (typeof serverRunStatuses)[number];

export type ServerRunTransitionAction =
  'place' | 'start' | 'block' | 'requeue' | 'complete' | 'cancel' | 'reorder';

/** Máy trạng thái lượt Server thuần (đặc tả Hàng đợi Server §4.2). */
export function canTransitionServerRun(
  status: ServerRunStatus,
  action: ServerRunTransitionAction,
): boolean {
  switch (action) {
    case 'place':
      return status === 'queued';
    case 'start':
      return status === 'scheduled';
    case 'block':
      return status === 'in_progress';
    case 'requeue':
      return status === 'blocked';
    case 'complete':
      return status === 'in_progress';
    case 'cancel':
      return status === 'queued' || status === 'scheduled' || status === 'blocked';
    case 'reorder':
      return status === 'queued' || status === 'scheduled';
  }
}

export type ServerRunStartBlock = 'NOT_SCHEDULED' | 'NOT_DUE' | 'NOT_HEAD' | 'LANE_BUSY';

export interface ServerRunStartConditions {
  status: ServerRunStatus;
  plannedStartAt: Date | null;
  /** Đang có lượt `in_progress` khác trong cùng làn. */
  laneBusy: boolean;
  /** Đây là lượt chờ đầu tiên của làn (theo giờ dự kiến, rồi vị trí hàng đợi). */
  isHeadOfLane: boolean;
}

/** Điều kiện bắt đầu lượt (đặc tả §4.4): lý do chặn cụ thể hoặc `null` khi đủ điều kiện. */
export function getServerRunStartBlock(
  run: ServerRunStartConditions,
  now: Date,
): ServerRunStartBlock | null {
  if (run.status !== 'scheduled' || !run.plannedStartAt) return 'NOT_SCHEDULED';
  if (now.getTime() < run.plannedStartAt.getTime()) return 'NOT_DUE';
  if (run.laneBusy) return 'LANE_BUSY';
  if (!run.isHeadOfLane) return 'NOT_HEAD';
  return null;
}

export interface ServerQueuePolicy {
  timeZone: string;
  /** Giờ địa phương bắt đầu cửa sổ chạy mỗi ngày. */
  dayStartHour: number;
  /** Giờ địa phương kết thúc cửa sổ chạy mỗi ngày (24 = nửa đêm cuối ngày). */
  dayEndHour: number;
  laneCount: number;
  /** Tầm đặt lịch: hôm nay + số ngày kế tiếp (3 = D+0..D+2). */
  horizonDays: number;
  /** Nghỉ giữa hai lượt cùng làn, phút. */
  bufferMinutes: number;
  /** Bước làm tròn lên của giờ bắt đầu tự động, phút. */
  startGridMinutes: number;
}

/** Chính sách v1 đóng băng (đặc tả Hàng đợi Server §2); đổi phải sửa đặc tả + test. */
export const SERVER_QUEUE_POLICY: ServerQueuePolicy = {
  timeZone: 'Asia/Ho_Chi_Minh',
  dayStartHour: 9,
  dayEndHour: 24,
  laneCount: 2,
  horizonDays: 3,
  bufferMinutes: 15,
  startGridMinutes: 5,
};

export interface PendingServerRun {
  id: string;
  durationMinutes: number;
  queuePosition: number;
}

export interface ActiveServerRun {
  id: string;
  lane: number;
  plannedEndAt: Date;
}

export interface ServerRunPlacement {
  runId: string;
  lane: number;
  startsAt: Date;
  endsAt: Date;
}

export interface ScheduleServerQueueInput {
  now: Date;
  policy?: ServerQueuePolicy;
  pending: readonly PendingServerRun[];
  active: readonly ActiveServerRun[];
}

export interface ScheduleServerQueueResult {
  placements: ServerRunPlacement[];
  /** Phần đuôi không xếp được (gồm lượt đầu tiên không có chỗ và mọi lượt sau nó — I8). */
  unplacedRunIds: string[];
}

const VN_DAY_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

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

function addDaysToKey(key: string, days: number): string {
  const { year, month, day } = parseDateKey(key);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return toDateKey({
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  });
}

/**
 * Mốc nửa đêm địa phương (UTC+7 cố định, Việt Nam không DST) của khóa ngày:
 * lấy phần ngày bằng Intl theo múi giờ chính sách, rồi neo UTC theo lệch cố định đó —
 * cùng kỹ thuật `vnDayStartISO` phía web đang dùng, không phụ thuộc múi giờ máy.
 */
function localDayStartMs(key: string, policy: ServerQueuePolicy): number {
  void policy;
  const { year, month, day } = parseDateKey(key);
  return Date.UTC(year, month - 1, day, -7);
}

function localDateKey(date: Date, policy: ServerQueuePolicy): string {
  void policy;
  return VN_DAY_FORMAT.format(date);
}

function roundUpToGrid(ms: number, gridMinutes: number): number {
  const gridMs = gridMinutes * 60_000;
  return Math.ceil(ms / gridMs) * gridMs;
}

/**
 * Thuật toán xếp lịch thuần (đặc tả §5.3): xét lượt theo `queuePosition` tăng dần,
 * mỗi lượt vào vị trí sớm nhất trên hai làn trong cửa sổ ngày và tầm đặt lịch;
 * lượt đầu tiên không xếp được kéo theo toàn bộ phần đuôi về `queued` (I8).
 * Kết quả xác định với cùng đầu vào (I7); không đọc đồng hồ hệ thống (`now` tiêm vào).
 */
export function scheduleServerQueue(input: ScheduleServerQueueInput): ScheduleServerQueueResult {
  const policy = input.policy ?? SERVER_QUEUE_POLICY;
  const now = input.now;
  const nowMs = now.getTime();
  const bufferMs = policy.bufferMinutes * 60_000;
  const pending = [...input.pending].sort((a, b) => a.queuePosition - b.queuePosition);

  const laneAvailableMs: number[] = Array.from({ length: policy.laneCount }, () => nowMs);
  for (const activeRun of input.active) {
    const laneIndex = activeRun.lane - 1;
    if (laneIndex < 0 || laneIndex >= policy.laneCount) continue;
    const effectiveEndMs = Math.max(nowMs, activeRun.plannedEndAt.getTime());
    laneAvailableMs[laneIndex] = Math.max(laneAvailableMs[laneIndex]!, effectiveEndMs + bufferMs);
  }

  const todayKey = localDateKey(now, policy);
  const lastHorizonKey = addDaysToKey(todayKey, policy.horizonDays - 1);
  const horizonEndMs = localDayStartMs(addDaysToKey(todayKey, policy.horizonDays), policy);
  const nowGridMs = roundUpToGrid(nowMs, policy.startGridMinutes);
  const dayStartOffsetMs = policy.dayStartHour * 3_600_000;
  const dayLengthMs = (policy.dayEndHour - policy.dayStartHour) * 3_600_000;

  const placements: ServerRunPlacement[] = [];
  for (let index = 0; index < pending.length; index += 1) {
    const run = pending[index]!;
    const durationMs = run.durationMinutes * 60_000;
    let best: { startMs: number; lane: number } | null = null;

    for (let lane = 1; lane <= policy.laneCount; lane += 1) {
      const laneFreeMs = laneAvailableMs[lane - 1]!;
      let dayKey = localDateKey(new Date(laneFreeMs), policy);
      if (dayKey < todayKey) dayKey = todayKey;
      while (dayKey <= lastHorizonKey) {
        const windowStartMs = localDayStartMs(dayKey, policy) + dayStartOffsetMs;
        const windowEndMs = windowStartMs + dayLengthMs;
        let candidateMs = Math.max(laneFreeMs, windowStartMs);
        if (dayKey === todayKey) candidateMs = Math.max(candidateMs, nowGridMs);
        candidateMs = roundUpToGrid(candidateMs, policy.startGridMinutes);
        if (candidateMs + durationMs <= windowEndMs) {
          if (!best || candidateMs < best.startMs) best = { startMs: candidateMs, lane };
          break;
        }
        dayKey = addDaysToKey(dayKey, 1);
      }
    }

    if (best && best.startMs + durationMs <= horizonEndMs) {
      placements.push({
        runId: run.id,
        lane: best.lane,
        startsAt: new Date(best.startMs),
        endsAt: new Date(best.startMs + durationMs),
      });
      laneAvailableMs[best.lane - 1] = best.startMs + durationMs + bufferMs;
    } else {
      return {
        placements,
        unplacedRunIds: pending.slice(index).map((rest) => rest.id),
      };
    }
  }

  return { placements, unplacedRunIds: [] };
}
