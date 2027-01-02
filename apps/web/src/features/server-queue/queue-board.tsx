import type { QueueReorderResult } from '@aether/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Eye, RotateCcw } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { ErrorState } from '@/components/patterns/error-state';
import { FormField } from '@/components/patterns/form-field';
import { PageHeader } from '@/components/patterns/page-header';
import { ServerRunStatusBadge } from '@/components/patterns/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { SERVER_MODE_LABELS } from '@/lib/auth/labels';
import { ApiRequestError } from '@/lib/api/client';
import { hasPermission, hasProjectPermission } from '@/lib/auth/permissions';
import { useSession } from '@/lib/auth/session';
import {
  addDaysKey,
  formatDayTitle,
  formatVnTime,
  todayKey,
  vnDayStartISO,
} from '@/features/sessions';
import { confirmReorder, previewReorder, serverQueueQueryOptions } from './api';
import {
  formatDurationMinutes,
  getStartBlockForRun,
  isSameOrder,
  moveInOrder,
  pendingRunsOf,
  type QueueRun,
} from './queue-model';
import { RunActions } from './run-actions';

const DAY_START_MINUTES = 9 * 60;
const WINDOW_MINUTES = 15 * 60;

function vnMinutesOfDay(iso: string | null): number | null {
  if (!iso) return null;
  const shifted = new Date(new Date(iso).getTime() + 7 * 3_600_000);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

function positionPercent(minutesOfDay: number): number {
  return Math.min(100, Math.max(0, ((minutesOfDay - DAY_START_MINUTES) / WINDOW_MINUTES) * 100));
}

interface RunCardProps {
  run: QueueRun;
  canManage: boolean;
  canCancel: boolean;
  startBlock: ReturnType<typeof getStartBlockForRun>;
  reorderControls?: React.ReactNode;
}

function RunCard({ run, canManage, canCancel, startBlock, reorderControls }: RunCardProps) {
  const timeLine = run.plannedStartAt
    ? `${formatVnTime(run.plannedStartAt)}–${run.plannedEndAt ? formatVnTime(run.plannedEndAt) : ''} giờ Việt Nam`
    : run.status === 'queued'
      ? 'Chưa có chỗ trong tầm đặt lịch'
      : null;
  return (
    <div className="space-y-2 rounded-panel border border-line px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to="/requests/$requestId"
          search={{ from: 'global' }}
          params={{ requestId: run.requestId }}
          className="min-w-0 truncate text-sm font-medium text-ink hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
          title={run.requestTitle}
        >
          {run.requestTitle}
        </Link>
        <ServerRunStatusBadge status={run.status} />
        {run.queuePosition != null ? (
          <span className="text-xs text-muted">Vị trí #{run.queuePosition}</span>
        ) : null}
        {run.plannedLane != null ? (
          <span className="text-xs text-muted">Làn {run.plannedLane}</span>
        ) : null}
      </div>
      <p className="text-xs text-muted">
        {run.project.code} — {run.project.name} · {SERVER_MODE_LABELS[run.mode]} ·{' '}
        {formatDurationMinutes(run.durationMinutes)}
        {timeLine ? ` · ${timeLine}` : ''}
      </p>
      {run.status === 'in_progress' && run.actualStartAt ? (
        <p className="text-xs text-muted">
          Đã bắt đầu lúc {formatVnTime(run.actualStartAt)} giờ Việt Nam (mốc xác nhận trên web)
        </p>
      ) : null}
      {run.status === 'blocked' && run.blockedReason ? (
        <p className="text-xs text-danger">Tạm dừng: {run.blockedReason}</p>
      ) : null}
      {run.status === 'completed' && run.actualEndAt ? (
        <p className="text-xs text-muted">
          Hoàn tất lúc {formatVnTime(run.actualEndAt)} giờ Việt Nam
        </p>
      ) : null}
      <div className="flex flex-wrap items-start gap-2">
        <RunActions
          run={run}
          canManage={canManage}
          canCancelRequest={canCancel}
          startBlock={startBlock}
        />
        {reorderControls}
      </div>
    </div>
  );
}

function LaneTimeline({
  lane,
  runs,
  showNowMarker,
  nowMinutes,
}: {
  lane: number;
  runs: QueueRun[];
  showNowMarker: boolean;
  nowMinutes: number;
}) {
  const laneRuns = runs.filter(
    (run) =>
      (run.status === 'scheduled' || run.status === 'in_progress') &&
      run.plannedLane === lane &&
      run.plannedStartAt,
  );
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-muted">Làn {lane}</p>
      <div className="relative h-28 rounded-panel border border-line bg-surface">
        {Array.from({ length: 16 }, (_, hourOffset) => (
          <span
            key={hourOffset}
            aria-hidden="true"
            className="absolute inset-y-0 w-px bg-line"
            style={{ left: `${(hourOffset / 15) * 100}%` }}
          />
        ))}
        {showNowMarker ? (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 z-10 w-0.5 bg-danger"
            style={{ left: `${positionPercent(nowMinutes)}%` }}
          />
        ) : null}
        {laneRuns.map((run) => {
          const start = vnMinutesOfDay(run.plannedStartAt)!;
          const width = Math.max(12, (run.durationMinutes / WINDOW_MINUTES) * 100);
          return (
            <div
              key={run.id}
              className="absolute top-2 h-20 overflow-hidden rounded-panel border border-line bg-brand-soft px-2 py-1.5"
              style={{
                left: `${positionPercent(start)}%`,
                width: `${Math.min(width, 100 - positionPercent(start))}%`,
              }}
              title={`${run.requestTitle} · ${run.plannedStartAt} – ${run.plannedEndAt}`}
            >
              <Link
                to="/requests/$requestId"
                search={{ from: 'global' }}
                params={{ requestId: run.requestId }}
                className="block truncate text-xs font-medium text-ink hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
              >
                {run.requestTitle}
              </Link>
              <p className="truncate text-xs text-muted">
                {run.project.code} · {formatVnTime(run.plannedStartAt!)}–
                {run.plannedEndAt ? formatVnTime(run.plannedEndAt) : ''}
              </p>
              <ServerRunStatusBadge status={run.status} />
            </div>
          );
        })}
        {laneRuns.length === 0 ? (
          <p className="absolute inset-0 flex items-center justify-center text-xs text-muted">
            Không có lượt đã xếp trong ngày này
          </p>
        ) : null}
      </div>
    </div>
  );
}

export interface QueueBoardProps {
  dateKey: string;
  onDateChange: (next: string) => void;
}

export function QueueBoard({ dateKey, onDateChange }: QueueBoardProps) {
  const { me } = useSession();
  const queryClient = useQueryClient();
  const canManage = hasPermission(me, 'server_queue:manage');
  const [draftIds, setDraftIds] = React.useState<string[] | null>(null);
  const [preview, setPreview] = React.useState<QueueReorderResult | null>(null);
  const [reason, setReason] = React.useState('');
  const [reasonError, setReasonError] = React.useState<string | null>(null);

  const query = useQuery(
    serverQueueQueryOptions({
      from: vnDayStartISO(dateKey),
      to: vnDayStartISO(addDaysKey(dateKey, 1)),
    }),
  );
  const runs: QueueRun[] = query.data?.runs ?? [];
  const savedOrder = pendingRunsOf(runs).map((run) => run.id);
  const effectiveOrder = draftIds ?? savedOrder;
  const draftDirty = draftIds !== null && !isSameOrder(draftIds, savedOrder);
  const runById = new Map(runs.map((run) => [run.id, run]));
  const isToday = dateKey === todayKey();
  const nowForBlocks = new Date();
  const nowMinutes = vnMinutesOfDay(nowForBlocks.toISOString()) ?? DAY_START_MINUTES;

  const invalidateQueue = () => {
    void queryClient.invalidateQueries({ queryKey: ['server-queue'] });
    void queryClient.invalidateQueries({ queryKey: ['schedule'] });
    void queryClient.invalidateQueries({ queryKey: ['requests'] });
    void queryClient.invalidateQueries({ queryKey: ['server-run-by-request'] });
  };

  const previewMutation = useMutation({
    mutationFn: () => previewReorder(effectiveOrder),
    onSuccess: (result) => {
      setPreview(result);
      setReason('');
      setReasonError(null);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiRequestError ? error.message : 'Không thể xem trước thứ tự hàng đợi.',
      );
    },
  });

  const confirmMutation = useMutation({
    mutationFn: () => {
      if (!preview) throw new Error('Chưa có kết quả xem trước.');
      return confirmReorder({
        orderedRunIds: effectiveOrder,
        expectedQueueVersion: preview.baseVersion,
        reason: reason.trim(),
      });
    },
    onSuccess: () => {
      setPreview(null);
      setDraftIds(null);
      invalidateQueue();
      toast.success('Đã áp dụng thứ tự hàng đợi mới.');
    },
    onError: (error) => {
      const code = error instanceof ApiRequestError ? error.code : null;
      if (code === 'SERVER_QUEUE_VERSION_CHANGED') {
        toast.error('Hàng đợi đã thay đổi bởi người khác. Thứ tự nháp đã bị bỏ, vui lòng xem lại.');
        setDraftIds(null);
      } else {
        toast.error(
          error instanceof ApiRequestError
            ? error.message
            : 'Không thể áp dụng thứ tự hàng đợi mới.',
        );
      }
      setPreview(null);
      invalidateQueue();
    },
  });

  const submitConfirm = () => {
    if (reason.trim().length < 3 || reason.trim().length > 500) {
      setReasonError('Lý do cần từ 3 đến 500 ký tự.');
      return;
    }
    setReasonError(null);
    confirmMutation.mutate();
  };

  const move = (id: string, direction: -1 | 1) => {
    setDraftIds(moveInOrder(effectiveOrder, id, direction));
  };

  const startBlockOf = (run: QueueRun) =>
    run.status === 'scheduled' ? getStartBlockForRun(run, runs, nowForBlocks) : null;
  const canCancelOf = (run: QueueRun) => hasProjectPermission(me, run.project.id, 'request:cancel');

  const running = runs.filter((run) => run.status === 'in_progress');
  const blocked = runs.filter((run) => run.status === 'blocked');
  const finished = runs.filter((run) => run.status === 'completed' || run.status === 'cancelled');
  const orderedPending = effectiveOrder
    .map((id) => runById.get(id))
    .filter((run): run is QueueRun => Boolean(run));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Hàng đợi Server"
        description="Bảng vận hành lượt Server theo ngày: trục hai làn 09:00–24:00 giờ Việt Nam, đổi thứ tự có xem trước, vận hành vòng đời lượt."
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Ngày trước"
          onClick={() => onDateChange(addDaysKey(dateKey, -1))}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => onDateChange(todayKey())}>
          Hôm nay
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Ngày sau"
          onClick={() => onDateChange(addDaysKey(dateKey, 1))}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
        <h2 className="text-lg font-semibold text-ink">{formatDayTitle(dateKey)}</h2>
        {query.data ? (
          <span className="text-xs text-muted">Phiên bản hàng đợi #{query.data.queueVersion}</span>
        ) : null}
        {draftDirty ? (
          <span className="text-xs font-medium text-warning">Thứ tự nháp chưa lưu</span>
        ) : null}
        <span className="ml-auto flex flex-wrap gap-2">
          {draftDirty ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setDraftIds(null)}>
              <RotateCcw aria-hidden="true" /> Đặt lại thứ tự đã lưu
            </Button>
          ) : null}
          {canManage ? (
            <Button
              type="button"
              size="sm"
              disabled={!draftDirty || previewMutation.isPending}
              loading={previewMutation.isPending}
              onClick={() => previewMutation.mutate()}
            >
              <Eye aria-hidden="true" /> Xem trước thay đổi
            </Button>
          ) : null}
        </span>
      </div>

      {query.isPending ? (
        <div className="space-y-3" aria-label="Đang tải hàng đợi Server">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : query.isError ? (
        <ErrorState
          title="Không tải được hàng đợi Server"
          message={
            query.error instanceof ApiRequestError
              ? query.error.message
              : 'Đã có lỗi khi tải hàng đợi. Vui lòng thử lại.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <div className="hidden space-y-3 lg:block">
            <div className="relative ml-14 h-5" aria-hidden="true">
              {[9, 12, 15, 18, 21, 24].map((hour) => (
                <span
                  key={hour}
                  className="absolute -translate-x-1/2 text-xs text-muted"
                  style={{ left: `${positionPercent(hour * 60)}%` }}
                >
                  {hour}:00
                </span>
              ))}
            </div>
            <LaneTimeline lane={1} runs={runs} showNowMarker={isToday} nowMinutes={nowMinutes} />
            <LaneTimeline lane={2} runs={runs} showNowMarker={isToday} nowMinutes={nowMinutes} />
            {isToday ? (
              <p className="text-xs text-muted">
                Vạch đỏ là thời điểm hiện tại; lượt đã đến giờ hiện ở vị trí bắt đầu thực tế sau khi
                được bắt đầu trên web.
              </p>
            ) : null}
          </div>

          {running.length > 0 ? (
            <section className="space-y-2" aria-label="Lượt đang chạy">
              <h3 className="text-base font-semibold text-ink">Đang chạy ({running.length})</h3>
              {running.map((run) => (
                <RunCard
                  key={run.id}
                  run={run}
                  canManage={canManage}
                  canCancel={canCancelOf(run)}
                  startBlock={null}
                />
              ))}
            </section>
          ) : null}

          {blocked.length > 0 ? (
            <section className="space-y-2" aria-label="Lượt tạm dừng">
              <h3 className="text-base font-semibold text-ink">Tạm dừng ({blocked.length})</h3>
              {blocked.map((run) => (
                <RunCard
                  key={run.id}
                  run={run}
                  canManage={canManage}
                  canCancel={canCancelOf(run)}
                  startBlock={null}
                />
              ))}
            </section>
          ) : null}

          <section className="space-y-2" aria-label="Thứ tự hàng đợi">
            <h3 className="text-base font-semibold text-ink">
              Thứ tự hàng đợi ({orderedPending.length})
            </h3>
            {orderedPending.length === 0 ? (
              <p className="text-sm text-muted">
                Không có lượt nào đang chờ. Lượt mới sẽ xuất hiện tại đây sau khi QA tiếp nhận yêu
                cầu Server.
              </p>
            ) : (
              orderedPending.map((run) => (
                <RunCard
                  key={run.id}
                  run={run}
                  canManage={canManage}
                  canCancel={canCancelOf(run)}
                  startBlock={startBlockOf(run)}
                  reorderControls={
                    canManage ? (
                      <span className="ml-auto flex gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={`Đưa ${run.requestTitle} lên trước`}
                          disabled={effectiveOrder[0] === run.id}
                          onClick={() => move(run.id, -1)}
                        >
                          <ArrowUp aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={`Đưa ${run.requestTitle} xuống sau`}
                          disabled={effectiveOrder[effectiveOrder.length - 1] === run.id}
                          onClick={() => move(run.id, 1)}
                        >
                          <ArrowDown aria-hidden="true" />
                        </Button>
                      </span>
                    ) : undefined
                  }
                />
              ))
            )}
          </section>

          {finished.length > 0 ? (
            <section className="space-y-2" aria-label="Lượt đã kết thúc">
              <h3 className="text-base font-semibold text-ink">Đã kết thúc ({finished.length})</h3>
              {finished.map((run) => (
                <RunCard
                  key={run.id}
                  run={run}
                  canManage={canManage}
                  canCancel={false}
                  startBlock={null}
                />
              ))}
            </section>
          ) : null}
        </>
      )}

      <Dialog
        open={preview !== null}
        onOpenChange={(open) => {
          if (!open && !confirmMutation.isPending) setPreview(null);
        }}
      >
        <DialogContent className="p-5 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Xem trước thay đổi thứ tự</DialogTitle>
            <DialogDescription>
              Chưa có gì được ghi. Xác nhận sẽ áp dụng thứ tự nháp với lý do bên dưới; nếu hàng đợi
              đã thay đổi, hệ thống sẽ tải lại và bỏ nháp.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
            {preview &&
            preview.changes.filter((change) => change.kind !== 'unchanged').length === 0 ? (
              <p className="text-sm text-muted">Thứ tự mới không làm đổi kế hoạch của lượt nào.</p>
            ) : null}
            {preview?.changes
              .filter((change) => change.kind !== 'unchanged')
              .map((change) => {
                const run = runById.get(change.runId);
                const formatSnapshot = (snap: {
                  lane: number | null;
                  startsAt: string | null;
                  endsAt: string | null;
                }) =>
                  snap.lane === null
                    ? 'Chưa có chỗ'
                    : `Làn ${snap.lane} · ${snap.startsAt ? formatVnTime(snap.startsAt) : ''}–${snap.endsAt ? formatVnTime(snap.endsAt) : ''}`;
                const kindLabel =
                  change.kind === 'placed'
                    ? 'Được xếp chỗ'
                    : change.kind === 'unplaced'
                      ? 'Mất chỗ'
                      : 'Đổi giờ/làn';
                return (
                  <div
                    key={change.runId}
                    className="rounded-panel border border-line px-3 py-2 text-sm"
                  >
                    <p className="font-medium text-body">
                      {run?.requestTitle ?? change.runId} · {kindLabel}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      Trước: {formatSnapshot(change.before)} → Sau: {formatSnapshot(change.after)}
                    </p>
                  </div>
                );
              })}
            {preview && preview.unplacedRunIds.length > 0 ? (
              <p role="alert" className="text-sm text-danger">
                {preview.unplacedRunIds.length} lượt sẽ chưa có chỗ trong tầm đặt lịch.
              </p>
            ) : null}
          </div>
          <div className="mt-4 space-y-3">
            <FormField
              label="Lý do đổi thứ tự"
              htmlFor="run-reorder-reason"
              required
              error={reasonError ?? undefined}
            >
              <Textarea
                id="run-reorder-reason"
                rows={3}
                maxLength={500}
                placeholder="Ví dụ: Ưu tiên perf đăng nhập theo lịch phát hành…"
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                  setReasonError(null);
                }}
              />
            </FormField>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={confirmMutation.isPending}
                onClick={() => setPreview(null)}
              >
                Hủy
              </Button>
              <Button type="button" loading={confirmMutation.isPending} onClick={submitConfirm}>
                Xác nhận áp dụng
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Card className="lg:hidden">
        <CardHeader>
          <CardTitle className="text-base">Ghi chú về trục thời gian</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted">
            Trên màn nhỏ, hàng đợi hiển thị dạng danh sách theo thứ tự và trạng thái như các mục ở
            trên; trục hai làn 09:00–24:00 hiện khi phóng rộng màn hình.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
