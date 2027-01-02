import { cancelRequestSchema, type RequestHistoryAction } from '@aether/contracts';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, ChevronDown, ChevronUp, Copy } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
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
import { ErrorState } from '@/components/patterns/error-state';
import { FormField } from '@/components/patterns/form-field';
import {
  RequestKindBadge,
  RequestPriorityBadge,
  RequestStatusBadge,
} from '@/components/patterns/status-badge';
import { QaSessionList } from '@/features/sessions';
import { ServerRunBlock, serverRunByRequestQueryOptions } from '@/features/server-queue';
import { ApiRequestError } from '@/lib/api/client';
import { REQUEST_STATUS_LABELS, SERVER_MODE_LABELS } from '@/lib/auth/labels';
import { useSession } from '@/lib/auth/session';
import { formatDateTime } from '@/lib/utils';
import {
  acceptRequest,
  cancelRequest,
  completeRequest,
  requestHistoryInfiniteOptions,
  requestQueryOptions,
} from './api';
import { getRequestActions, type RequestActionKey } from './request-actions-model';
import { getCompletionCounts } from './request-form-model';
import { DEFAULT_REQUEST_LIST_PARAMS, requestListSearchFromParams } from './request-list-model';

const HISTORY_ACTION_LABELS: Record<RequestHistoryAction, string> = {
  created: 'Đã tạo yêu cầu',
  updated: 'Đã cập nhật thông tin',
  accepted: 'Đã tiếp nhận',
  completed: 'Đã hoàn tất',
  cancelled: 'Đã hủy',
};

const FIELD_LABELS: Record<string, string> = {
  title: 'Tiêu đề',
  description: 'Mô tả',
  priority: 'Mức ưu tiên',
  estimatedMinutes: 'Ước lượng thời gian',
  mode: 'Chế độ Server',
  durationMinutes: 'Thời lượng lượt chạy',
};

export interface RequestDetailPageProps {
  requestId: string;
  from?: 'project' | 'global' | undefined;
}

export function RequestDetailPage({ requestId, from = 'global' }: RequestDetailPageProps) {
  const { me } = useSession();
  const queryClient = useQueryClient();
  const query = useQuery(requestQueryOptions(requestId));
  const [historyExpanded, setHistoryExpanded] = React.useState(false);
  const historyQuery = useInfiniteQuery({
    ...requestHistoryInfiniteOptions(requestId),
    enabled: query.isSuccess && historyExpanded,
  });
  const serverRunQuery = useQuery({
    ...serverRunByRequestQueryOptions(requestId),
    enabled: query.isSuccess && query.data.kind === 'server',
  });

  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState('');
  const [cancelError, setCancelError] = React.useState<string | null>(null);

  const invalidate = React.useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['requests'] });
    await queryClient.invalidateQueries({ queryKey: ['request', requestId] });
  }, [queryClient, requestId]);

  const mutationErrorMessage = (error: unknown, fallback: string) => {
    const base = error instanceof ApiRequestError ? error.message : fallback;
    const counts = getCompletionCounts(error);
    return counts
      ? `${base} Đã hoàn tất ${counts.completedSessionCount} phiên, còn ${counts.scheduledSessionCount} phiên đang xếp lịch.`
      : base;
  };

  const acceptMutation = useMutation({
    mutationFn: (expectedRevision: number) => acceptRequest(requestId, expectedRevision),
    onSuccess: async () => {
      await invalidate();
      toast.success('Đã tiếp nhận yêu cầu.');
    },
    onError: (error) => {
      toast.error(mutationErrorMessage(error, 'Không thể tiếp nhận yêu cầu.'));
      void query.refetch();
    },
  });

  const completeMutation = useMutation({
    mutationFn: (expectedRevision: number) => completeRequest(requestId, expectedRevision),
    onSuccess: async () => {
      await invalidate();
      toast.success('Đã hoàn tất yêu cầu.');
    },
    onError: (error) => {
      toast.error(mutationErrorMessage(error, 'Không thể hoàn tất yêu cầu.'));
      void query.refetch();
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (payload: { expectedRevision: number; reason: string }) =>
      cancelRequest(requestId, payload),
    onSuccess: async () => {
      await invalidate();
      setCancelOpen(false);
      setCancelReason('');
      setCancelError(null);
      toast.success('Đã hủy yêu cầu.');
    },
    onError: (error) => {
      toast.error(mutationErrorMessage(error, 'Không thể hủy yêu cầu.'));
      void query.refetch();
    },
  });

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Đã sao chép liên kết yêu cầu.');
    } catch {
      toast.error(
        'Không sao chép được liên kết tự động. Hãy sao chép địa chỉ trên thanh trình duyệt.',
      );
    }
  };

  if (query.isPending) {
    return (
      <div className="space-y-4" aria-label="Đang tải chi tiết yêu cầu">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    const status = query.error instanceof ApiRequestError ? query.error.status : null;
    return (
      <ErrorState
        title="Không thể mở yêu cầu"
        message={
          status === 404
            ? 'Không tìm thấy yêu cầu hoặc bạn không có quyền xem yêu cầu này.'
            : query.error instanceof ApiRequestError
              ? query.error.message
              : 'Đã có lỗi khi tải chi tiết yêu cầu. Vui lòng thử lại.'
        }
        onRetry={() => void query.refetch()}
      />
    );
  }

  const request = query.data;
  const actions = getRequestActions(request, me, {
    hasInProgressServerRun: serverRunQuery.data?.status === 'in_progress',
  });
  const kindDetail =
    request.kind === 'qa'
      ? request.estimatedMinutes
        ? `Ước lượng ${request.estimatedMinutes} phút`
        : 'Chưa có ước lượng thời gian'
      : `${request.mode ? SERVER_MODE_LABELS[request.mode] : ''} · ${request.durationMinutes ?? 0} phút`;
  const anyPending =
    acceptMutation.isPending || completeMutation.isPending || cancelMutation.isPending;

  const handleAction = (key: RequestActionKey) => {
    if (key === 'accept') acceptMutation.mutate(request.revision);
    if (key === 'complete') completeMutation.mutate(request.revision);
    if (key === 'cancel') {
      setCancelError(null);
      setCancelOpen(true);
    }
  };

  const submitCancel = () => {
    const parsed = cancelRequestSchema.safeParse({
      expectedRevision: request.revision,
      reason: cancelReason,
    });
    if (!parsed.success) {
      setCancelError(parsed.error.issues[0]?.message ?? 'Lý do hủy chưa hợp lệ.');
      return;
    }
    cancelMutation.mutate(parsed.data);
  };

  const historyItems = historyQuery.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className="space-y-5">
      {from === 'project' ? (
        <Link
          to="/projects/$projectId/requests"
          params={{ projectId: request.project.id }}
          search={requestListSearchFromParams(DEFAULT_REQUEST_LIST_PARAMS, {
            includeProjectSearch: false,
          })}
          className={buttonVariants({ variant: 'ghost', size: 'sm' })}
        >
          <ArrowLeft aria-hidden="true" />
          Quay lại danh sách của dự án
        </Link>
      ) : (
        <Link
          to="/requests"
          search={requestListSearchFromParams(DEFAULT_REQUEST_LIST_PARAMS, {
            includeProjectSearch: true,
          })}
          className={buttonVariants({ variant: 'ghost', size: 'sm' })}
        >
          <ArrowLeft aria-hidden="true" />
          Quay lại danh sách yêu cầu
        </Link>
      )}

      {request.project.status === 'archived' ? (
        <p
          role="status"
          className="rounded-panel border border-line bg-soft px-4 py-3 text-sm text-body"
        >
          Dự án này đã lưu trữ — yêu cầu chỉ xem được, mọi thao tác thay đổi đều bị chặn.
        </p>
      ) : null}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <RequestKindBadge kind={request.kind} />
          <RequestStatusBadge status={request.status} />
          <RequestPriorityBadge priority={request.priority} />
          <Link
            to="/projects/$projectId"
            params={{ projectId: request.project.id }}
            className="rounded-full border border-line bg-soft px-2.5 py-1 text-xs font-medium text-body hover:bg-hover focus-visible:outline-2 focus-visible:outline-brand"
          >
            {request.project.code} — {request.project.name}
          </Link>
          <Button type="button" variant="outline" size="sm" onClick={() => void copyLink()}>
            <Copy aria-hidden="true" />
            Sao chép liên kết
          </Button>
        </div>
        <h1 className="text-2xl font-semibold break-words text-ink sm:text-3xl">{request.title}</h1>
        <p className="text-sm text-muted">
          {request.requester.displayName} tạo lúc {formatDateTime(request.createdAt)}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Việc tiếp theo</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-x-4 gap-y-3">
            {actions.map((action) => (
              <div key={action.key} className="flex max-w-64 flex-col items-start gap-1">
                {action.key === 'edit' && action.enabled ? (
                  <Link
                    to="/requests/$requestId/edit"
                    params={{ requestId: request.id }}
                    search={{ from }}
                    className={buttonVariants({ variant: 'outline' })}
                  >
                    {action.label}
                  </Link>
                ) : (
                  <Button
                    type="button"
                    variant={action.key === 'cancel' ? 'destructive' : 'default'}
                    disabled={!action.enabled || anyPending}
                    loading={
                      (action.key === 'accept' && acceptMutation.isPending) ||
                      (action.key === 'complete' && completeMutation.isPending) ||
                      (action.key === 'cancel' && cancelMutation.isPending)
                    }
                    onClick={() => handleAction(action.key)}
                  >
                    {action.label}
                  </Button>
                )}
                {action.reason ? (
                  <span className="text-xs leading-snug text-muted">{action.reason}</span>
                ) : null}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Thông tin yêu cầu</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted">Loại</dt>
              <dd className="mt-0.5 font-medium text-body">{kindDetail}</dd>
            </div>
            <div>
              <dt className="text-muted">Cập nhật lần cuối</dt>
              <dd className="mt-0.5 font-medium text-body">{formatDateTime(request.updatedAt)}</dd>
            </div>
            {request.acceptedAt ? (
              <div>
                <dt className="text-muted">Tiếp nhận</dt>
                <dd className="mt-0.5 font-medium text-body">
                  {formatDateTime(request.acceptedAt)}
                  {request.acceptedBy ? ` · ${request.acceptedBy.displayName}` : ''}
                </dd>
              </div>
            ) : null}
            {request.completedAt ? (
              <div>
                <dt className="text-muted">Hoàn tất</dt>
                <dd className="mt-0.5 font-medium text-body">
                  {formatDateTime(request.completedAt)}
                  {request.completedBy ? ` · ${request.completedBy.displayName}` : ''}
                </dd>
              </div>
            ) : null}
            {request.cancelledAt ? (
              <div>
                <dt className="text-muted">Đã hủy</dt>
                <dd className="mt-0.5 font-medium text-body">
                  {formatDateTime(request.cancelledAt)}
                  {request.cancelledBy ? ` · ${request.cancelledBy.displayName}` : ''}
                  {': '}
                  {request.cancelReason ?? ''}
                </dd>
              </div>
            ) : null}
          </dl>
          <div>
            <h2 className="text-sm font-medium text-muted">Mô tả</h2>
            <p className="mt-1 text-sm whitespace-pre-wrap break-words text-body">
              {request.description || 'Chưa có mô tả.'}
            </p>
          </div>
        </CardContent>
      </Card>

      {request.kind === 'qa' ? (
        <QaSessionList request={request} />
      ) : (
        <ServerRunBlock request={request} />
      )}

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3">
          <CardTitle>Lịch sử thay đổi</CardTitle>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={historyExpanded}
            onClick={() => setHistoryExpanded((value) => !value)}
          >
            {historyExpanded ? 'Ẩn lịch sử' : 'Hiện lịch sử'}
            {historyExpanded ? (
              <ChevronUp aria-hidden="true" />
            ) : (
              <ChevronDown aria-hidden="true" />
            )}
          </Button>
        </CardHeader>
        {historyExpanded ? (
          <CardContent>
            {historyQuery.isPending ? (
              <div className="space-y-2" aria-label="Đang tải lịch sử">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-2/3" />
              </div>
            ) : historyQuery.isError ? (
              <ErrorState
                title="Không tải được lịch sử"
                message="Đã có lỗi khi tải lịch sử yêu cầu. Vui lòng thử lại."
                onRetry={() => void historyQuery.refetch()}
              />
            ) : historyItems.length === 0 ? (
              <p className="text-sm text-muted">Chưa có sự kiện lịch sử nào.</p>
            ) : (
              <ol className="space-y-4">
                {historyItems.map((item) => (
                  <li key={item.id} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 size-2 shrink-0 rounded-full bg-brand"
                    />
                    <div className="min-w-0 space-y-1 text-sm">
                      <p className="text-body">
                        <span className="font-medium">{HISTORY_ACTION_LABELS[item.action]}</span>
                        {item.actor ? (
                          <span className="text-muted"> · {item.actor.displayName}</span>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted">
                        {formatDateTime(item.createdAt)}
                        {item.fromStatus && item.fromStatus !== item.toStatus
                          ? ` · ${REQUEST_STATUS_LABELS[item.fromStatus]} → ${REQUEST_STATUS_LABELS[item.toStatus]}`
                          : ''}
                      </p>
                      {item.changedFields.length > 0 ? (
                        <p className="text-xs text-muted">
                          Đã sửa:{' '}
                          {item.changedFields
                            .map((field) => FIELD_LABELS[field] ?? field)
                            .join(', ')}
                        </p>
                      ) : null}
                      {item.reason ? (
                        <blockquote className="border-l-2 border-line pl-3 text-body">
                          {item.reason}
                        </blockquote>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {historyQuery.hasNextPage ? (
              <div className="mt-4">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={historyQuery.isFetchingNextPage}
                  onClick={() => void historyQuery.fetchNextPage()}
                >
                  Tải thêm lịch sử
                </Button>
              </div>
            ) : null}
          </CardContent>
        ) : null}
      </Card>

      <Dialog
        open={cancelOpen}
        onOpenChange={(open) => {
          if (!cancelMutation.isPending) setCancelOpen(open);
        }}
      >
        <DialogContent className="p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hủy yêu cầu</DialogTitle>
            <DialogDescription>
              Yêu cầu sẽ chuyển sang trạng thái đã hủy và không mở lại được. Lý do bắt buộc sẽ hiện
              trong lịch sử.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-3">
            <FormField
              label="Lý do hủy"
              htmlFor="cancel-reason"
              required
              error={cancelError ?? undefined}
            >
              <Textarea
                id="cancel-reason"
                rows={4}
                maxLength={500}
                placeholder="Ví dụ: Tính năng đã hoãn sang quý sau…"
                value={cancelReason}
                onChange={(event) => {
                  setCancelReason(event.target.value);
                  setCancelError(null);
                }}
              />
            </FormField>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={cancelMutation.isPending}
                onClick={() => setCancelOpen(false)}
              >
                Quay lại
              </Button>
              <Button
                type="button"
                variant="destructive"
                loading={cancelMutation.isPending}
                onClick={submitCancel}
              >
                Xác nhận hủy
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
