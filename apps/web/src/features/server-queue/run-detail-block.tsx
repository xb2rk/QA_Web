import type { RequestDetail, ServerRun, ServerRunDetail } from '@aether/contracts';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronUp } from 'lucide-react';
import * as React from 'react';
import { ErrorState } from '@/components/patterns/error-state';
import { ServerRunStatusBadge } from '@/components/patterns/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { SERVER_MODE_LABELS } from '@/lib/auth/labels';
import { ApiRequestError } from '@/lib/api/client';
import { hasPermission, hasProjectPermission } from '@/lib/auth/permissions';
import { useSession } from '@/lib/auth/session';
import { formatVnTime } from '@/features/sessions';
import { formatDateTime } from '@/lib/utils';
import { serverRunByRequestQueryOptions, serverRunHistoryQueryOptions } from './api';
import { EvidenceList } from './evidence-list';
import { formatDurationMinutes } from './queue-model';
import { RunActions } from './run-actions';

const RUN_HISTORY_ACTION_LABELS: Record<string, string> = {
  created: 'Đã tạo lượt khi tiếp nhận',
  placed: 'Đã xếp vào lịch',
  rescheduled: 'Đổi giờ/làn dự kiến',
  unplaced: 'Mất chỗ trong lịch',
  reordered: 'Đổi thứ tự hàng đợi',
  started: 'Bắt đầu chạy',
  blocked: 'Tạm dừng',
  requeued: 'Đưa lại hàng đợi',
  completed: 'Hoàn tất',
  cancelled: 'Đã hủy',
};

function isFullServerRun(run: ServerRunDetail): run is ServerRun {
  return 'plannedLane' in run;
}

export function ServerRunBlock({ request }: { request: RequestDetail }) {
  const { me } = useSession();
  const [historyExpanded, setHistoryExpanded] = React.useState(false);
  const runQuery = useQuery(serverRunByRequestQueryOptions(request.id));
  const run = runQuery.data ?? null;
  const fullRun = run !== null && isFullServerRun(run) ? run : null;
  const historyQuery = useQuery({
    ...serverRunHistoryQueryOptions(run?.id ?? '', 1),
    enabled: historyExpanded && run !== null,
  });

  const canManage = hasPermission(me, 'server_queue:manage');
  const canCancel = hasProjectPermission(me, request.project.id, 'request:cancel');

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <CardTitle>Lượt Server</CardTitle>
        {run ? <ServerRunStatusBadge status={run.status} /> : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {runQuery.isPending ? (
          <div className="space-y-2" aria-label="Đang tải lượt Server">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-2/3" />
          </div>
        ) : runQuery.isError ? (
          runQuery.error instanceof ApiRequestError && runQuery.error.status === 404 ? (
            <p className="text-sm text-muted">
              {request.status === 'submitted'
                ? 'Chưa có lượt Server. Lượt được tạo khi QA tiếp nhận yêu cầu này.'
                : 'Không tìm thấy lượt Server của yêu cầu này.'}
            </p>
          ) : (
            <ErrorState
              title="Không tải được lượt Server"
              message={
                runQuery.error instanceof ApiRequestError
                  ? runQuery.error.message
                  : 'Đã có lỗi khi tải lượt Server.'
              }
              onRetry={() => void runQuery.refetch()}
            />
          )
        ) : run ? (
          <>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted">Chế độ</dt>
                <dd className="mt-0.5 font-medium text-body">
                  {SERVER_MODE_LABELS[run.mode]} · {formatDurationMinutes(run.durationMinutes)}
                </dd>
              </div>
              {fullRun && fullRun.queuePosition != null ? (
                <div>
                  <dt className="text-muted">Vị trí hàng đợi</dt>
                  <dd className="mt-0.5 font-medium text-body">#{fullRun.queuePosition}</dd>
                </div>
              ) : null}
              {fullRun && fullRun.plannedLane != null ? (
                <div>
                  <dt className="text-muted">Làn</dt>
                  <dd className="mt-0.5 font-medium text-body">Làn {fullRun.plannedLane}</dd>
                </div>
              ) : null}
              {run.plannedStartAt ? (
                <div>
                  <dt className="text-muted">Giờ dự kiến</dt>
                  <dd className="mt-0.5 font-medium text-body">
                    {formatVnTime(run.plannedStartAt)}–
                    {run.plannedEndAt ? formatVnTime(run.plannedEndAt) : ''} giờ Việt Nam
                  </dd>
                </div>
              ) : run.status === 'queued' ? (
                <div>
                  <dt className="text-muted">Giờ dự kiến</dt>
                  <dd className="mt-0.5 font-medium text-body">Chưa có chỗ trong tầm đặt lịch</dd>
                </div>
              ) : null}
              {run.actualStartAt ? (
                <div>
                  <dt className="text-muted">Bắt đầu chạy lúc</dt>
                  <dd className="mt-0.5 font-medium text-body">
                    {formatVnTime(run.actualStartAt)} giờ Việt Nam (mốc xác nhận)
                  </dd>
                </div>
              ) : null}
              {run.actualEndAt ? (
                <div>
                  <dt className="text-muted">Hoàn tất lúc</dt>
                  <dd className="mt-0.5 font-medium text-body">
                    {formatVnTime(run.actualEndAt)} giờ Việt Nam (mốc xác nhận)
                  </dd>
                </div>
              ) : null}
              {run.blockedReason ? (
                <div>
                  <dt className="text-muted">Lý do tạm dừng</dt>
                  <dd className="mt-0.5 font-medium text-body">{run.blockedReason}</dd>
                </div>
              ) : null}
            </dl>
            <p className="text-xs text-muted">
              QA tự chạy lượt trên công cụ của mình (GTOP/GMTool) rồi quay lại đây xác nhận Bắt
              đầu/Hoàn tất; các mốc giờ trên là mốc xác nhận trên web.
            </p>
            {fullRun ? (
              <RunActions
                run={fullRun}
                canManage={canManage}
                canCancelRequest={canCancel}
                startBlock={null}
              />
            ) : canCancel ? (
              <p className="text-xs text-muted">
                Bạn không có quyền vận hành lượt; hủy yêu cầu thực hiện bằng nút hủy ở khối “Việc
                tiếp theo”.
              </p>
            ) : null}

            <EvidenceList runId={run.id} canUpload={canManage} runStatus={run.status} />

            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-expanded={historyExpanded}
                onClick={() => setHistoryExpanded((value) => !value)}
              >
                {historyExpanded ? 'Ẩn lịch sử lượt' : 'Hiện lịch sử lượt'}
                {historyExpanded ? (
                  <ChevronUp aria-hidden="true" />
                ) : (
                  <ChevronDown aria-hidden="true" />
                )}
              </Button>
              {historyExpanded ? (
                historyQuery.isPending ? (
                  <div className="mt-3 space-y-2" aria-label="Đang tải lịch sử lượt">
                    <Skeleton className="h-8 w-full" />
                    <Skeleton className="h-8 w-2/3" />
                  </div>
                ) : historyQuery.isError ? (
                  <div className="mt-3">
                    <ErrorState
                      title="Không tải được lịch sử lượt"
                      message="Đã có lỗi khi tải lịch sử lượt Server."
                      onRetry={() => void historyQuery.refetch()}
                    />
                  </div>
                ) : (
                  <ol className="mt-3 space-y-3">
                    {historyQuery.data?.items.map((item) => (
                      <li key={item.id} className="flex gap-3 text-sm">
                        <span
                          aria-hidden="true"
                          className="mt-1.5 size-2 shrink-0 rounded-full bg-brand"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-body">
                            <span className="font-medium">
                              {RUN_HISTORY_ACTION_LABELS[item.action] ?? item.action}
                            </span>
                            {item.actor ? (
                              <span className="text-muted"> · {item.actor.displayName}</span>
                            ) : (
                              <span className="text-muted"> · Hệ thống</span>
                            )}
                          </p>
                          <p className="text-xs text-muted">{formatDateTime(item.createdAt)}</p>
                          {item.reason ? (
                            <blockquote className="border-l-2 border-line pl-3 text-body">
                              {item.reason}
                            </blockquote>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ol>
                )
              ) : null}
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
