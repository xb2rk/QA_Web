import type { ScheduleItem, ServerRun, ServerScheduleItem } from '@aether/contracts';
import { getServerRunStartBlock, type ServerRunStartBlock } from '@aether/domain';

export type QueueRun = ServerRun;

/** Lượt đang chờ (`queued`/`scheduled`) theo vị trí hàng đợi tăng dần. */
export function pendingRunsOf(runs: readonly QueueRun[]): QueueRun[] {
  return runs
    .filter((run) => run.status === 'queued' || run.status === 'scheduled')
    .sort((a, b) => (a.queuePosition ?? 0) - (b.queuePosition ?? 0));
}

/** Đổi chỗ một lượt trong thứ tự nháp (nút lên/xuống); ngoài biên thì giữ nguyên. */
export function moveInOrder(ids: readonly string[], id: string, direction: -1 | 1): string[] {
  const index = ids.indexOf(id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= ids.length) return [...ids];
  const next = [...ids];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved!);
  return next;
}

export function isSameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/**
 * Lý do chưa bắt đầu được suy từ dữ liệu bảng hàng đợi hiện có (điều kiện §4.4):
 * đầu làn theo giờ dự kiến rồi vị trí, làn không bận. API kiểm tra lại khi bấm.
 */
export function getStartBlockForRun(
  run: QueueRun,
  runs: readonly QueueRun[],
  now: Date,
): ServerRunStartBlock | null {
  const laneBusy = runs.some(
    (other) =>
      other.id !== run.id &&
      other.status === 'in_progress' &&
      other.plannedLane === run.plannedLane,
  );
  const scheduledInLane = runs
    .filter((other) => other.status === 'scheduled' && other.plannedLane === run.plannedLane)
    .sort((a, b) => {
      const byStart = String(a.plannedStartAt).localeCompare(String(b.plannedStartAt));
      return byStart !== 0 ? byStart : (a.queuePosition ?? 0) - (b.queuePosition ?? 0);
    });
  return getServerRunStartBlock(
    {
      status: run.status,
      plannedStartAt: run.plannedStartAt ? new Date(run.plannedStartAt) : null,
      laneBusy,
      isHeadOfLane: scheduledInLane[0]?.id === run.id,
    },
    now,
  );
}

export const START_BLOCK_REASONS: Record<ServerRunStartBlock, string> = {
  NOT_SCHEDULED: 'Lượt chưa được xếp lịch.',
  NOT_DUE: 'Chưa đến giờ bắt đầu dự kiến.',
  NOT_HEAD: 'Còn lượt khác trong cùng làn phải xử lý trước.',
  LANE_BUSY: 'Làn đang có lượt khác đang chạy.',
};

export function formatDurationMinutes(totalMinutes: number): string {
  if (totalMinutes >= 60) {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return minutes === 0 ? `${hours} giờ` : `${hours} giờ ${minutes} phút`;
  }
  return `${totalMinutes} phút`;
}

export interface ServerDaySummary {
  running: ServerScheduleItem[];
  upcoming: ServerScheduleItem[];
  completed: ServerScheduleItem[];
  other: ServerScheduleItem[];
}

/** Gom khung Server của một ngày từ dữ liệu lịch đã redaction (không làn/vị trí). */
export function summarizeServerItems(items: readonly ScheduleItem[]): ServerDaySummary {
  const summary: ServerDaySummary = { running: [], upcoming: [], completed: [], other: [] };
  for (const item of items) {
    if (item.kind !== 'server') continue;
    if (item.status === 'in_progress') summary.running.push(item);
    else if (item.status === 'scheduled') summary.upcoming.push(item);
    else if (item.status === 'completed') summary.completed.push(item);
    else summary.other.push(item);
  }
  return summary;
}
