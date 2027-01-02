import type { ScheduleItem } from '@aether/contracts';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ListOrdered, Server } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { addDaysKey, formatVnTime, vnDayStartISO } from '@/features/sessions';
import { hasPermission } from '@/lib/auth/permissions';
import { useSession } from '@/lib/auth/session';
import { serverQueueQueryOptions } from './api';
import { summarizeServerItems } from './queue-model';

export interface ServerDayStripProps {
  dateKey: string;
  items: readonly ScheduleItem[];
}

function GroupLine({ label, titles }: { label: string; titles: string[] }) {
  if (titles.length === 0) return null;
  return (
    <p className="text-sm text-body">
      <span className="font-medium">{label}:</span>{' '}
      <span className="text-muted">{titles.join(' · ')}</span>
    </p>
  );
}

/**
 * Dải theo dõi Server trong ngày trên trang Lịch (tinh thần ServerMonitor của bản gốc):
 * nhóm lượt theo đang chạy/sắp chạy/đã xong từ dữ liệu lịch đã redaction; số chưa có chỗ
 * chỉ bổ sung cho người có `server_queue:read` từ bảng Hàng đợi. Không có lượt nào thì ẩn.
 */
export function ServerDayStrip({ dateKey, items }: ServerDayStripProps) {
  const { me } = useSession();
  const canReadQueue = hasPermission(me, 'server_queue:read');
  const queueQuery = useQuery({
    ...serverQueueQueryOptions({
      from: vnDayStartISO(dateKey),
      to: vnDayStartISO(addDaysKey(dateKey, 1)),
    }),
    enabled: canReadQueue,
  });

  const summary = summarizeServerItems(items);
  const queuedCount = (queueQuery.data?.runs ?? []).filter((run) => run.status === 'queued').length;
  const blockedCount = (queueQuery.data?.runs ?? []).filter(
    (run) => run.status === 'blocked',
  ).length;
  const titlesOf = (list: typeof summary.running) =>
    list.slice(0, 2).map((item) => `${item.project.code} · ${formatVnTime(item.startsAt)}`);

  const hasAnything =
    summary.running.length > 0 ||
    summary.upcoming.length > 0 ||
    summary.completed.length > 0 ||
    queuedCount > 0 ||
    blockedCount > 0;
  if (!hasAnything) return null;

  return (
    <section
      aria-label="Theo dõi Server trong ngày"
      className="rounded-panel border border-line bg-surface px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
          <Server aria-hidden="true" className="size-5 text-brand" />
          Server trong ngày
        </h2>
        {canReadQueue ? (
          <Link
            to="/server-queue"
            search={{ date: dateKey }}
            className={`${buttonVariants({ variant: 'outline', size: 'sm' })} ml-auto`}
          >
            <ListOrdered aria-hidden="true" /> Mở bảng Hàng đợi
          </Link>
        ) : null}
      </div>
      <div className="mt-2 space-y-1">
        <GroupLine
          label={`Đang chạy (${summary.running.length})`}
          titles={titlesOf(summary.running)}
        />
        <GroupLine
          label={`Sắp chạy (${summary.upcoming.length})`}
          titles={titlesOf(summary.upcoming)}
        />
        {queuedCount > 0 ? (
          <p className="text-sm text-body">
            <span className="font-medium">Chưa có chỗ ({queuedCount})</span>
          </p>
        ) : null}
        {blockedCount > 0 ? (
          <p className="text-sm text-body">
            <span className="font-medium">Tạm dừng ({blockedCount})</span>
          </p>
        ) : null}
        <GroupLine
          label={`Đã xong (${summary.completed.length})`}
          titles={titlesOf(summary.completed)}
        />
      </div>
    </section>
  );
}
