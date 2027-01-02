import { cancelQaSessionSchema, type QaSession, type RequestDetail } from '@aether/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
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
import { ErrorState } from '@/components/patterns/error-state';
import { FormField } from '@/components/patterns/form-field';
import { QaSessionStatusBadge } from '@/components/patterns/status-badge';
import { ApiRequestError } from '@/lib/api/client';
import { hasPermission } from '@/lib/auth/permissions';
import { useSession } from '@/lib/auth/session';
import { formatDateTime, getInitials } from '@/lib/utils';
import { cancelSession, completeSession, sessionsQueryOptions } from './api';
import { SessionFormDialog } from './session-form-dialog';

function formatDuration(totalMinutes: number): string {
  if (totalMinutes >= 60) {
    return `${Math.floor(totalMinutes / 60)} giờ ${Math.round(totalMinutes % 60)} phút`;
  }
  return `${Math.round(totalMinutes)} phút`;
}

function formatTimeRange(session: QaSession): string {
  const start = new Date(session.startsAt);
  const end = new Date(session.endsAt);
  const day = formatDateTime(session.startsAt).split(',')[0];
  const time = (date: Date) =>
    `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  return `${day} · ${time(start)}–${time(end)}`;
}

export interface QaSessionListProps {
  request: RequestDetail;
}

/** Danh sách phiên QA của một yêu cầu: xem với mọi người đọc được, thao tác chỉ khi có `schedule:manage`. */
export function QaSessionList({ request }: QaSessionListProps) {
  const { me } = useSession();
  const queryClient = useQueryClient();
  const query = useQuery(sessionsQueryOptions(request.id));

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<QaSession | null>(null);
  const [cancelling, setCancelling] = React.useState<QaSession | null>(null);
  const [showCancelled, setShowCancelled] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState('');
  const [cancelError, setCancelError] = React.useState<string | null>(null);

  const canManage = hasPermission(me, 'schedule:manage');
  const canCreate =
    canManage &&
    request.kind === 'qa' &&
    request.status === 'accepted' &&
    request.project.status === 'active';

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['sessions', request.id] });
    void queryClient.invalidateQueries({ queryKey: ['request', request.id] });
    void queryClient.invalidateQueries({ queryKey: ['schedule'] });
  };

  const errorMessage = (error: unknown, fallback: string) =>
    error instanceof ApiRequestError ? error.message : fallback;

  const completeMutation = useMutation({
    mutationFn: (session: QaSession) =>
      completeSession(session.id, { expectedRevision: session.revision }),
    onSuccess: () => {
      invalidate();
      toast.success('Đã hoàn tất phiên QA.');
    },
    onError: (error) => {
      toast.error(errorMessage(error, 'Không thể hoàn tất phiên QA.'));
      void query.refetch();
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (input: { session: QaSession; reason: string }) =>
      cancelSession(input.session.id, {
        expectedRevision: input.session.revision,
        reason: input.reason,
      }),
    onSuccess: () => {
      invalidate();
      setCancelling(null);
      setCancelReason('');
      setCancelError(null);
      toast.success('Đã hủy phiên QA.');
    },
    onError: (error) => {
      toast.error(errorMessage(error, 'Không thể hủy phiên QA.'));
      void query.refetch();
    },
  });

  const submitCancel = () => {
    if (!cancelling) return;
    const parsed = cancelQaSessionSchema.safeParse({
      expectedRevision: cancelling.revision,
      reason: cancelReason,
    });
    if (!parsed.success) {
      setCancelError(parsed.error.issues[0]?.message ?? 'Lý do hủy chưa hợp lệ.');
      return;
    }
    cancelMutation.mutate({ session: cancelling, reason: parsed.data.reason });
  };

  const sessions = query.data?.items ?? [];
  const cancelledSessions = sessions.filter((session) => session.status === 'cancelled');
  const visibleSessions = showCancelled
    ? sessions
    : sessions.filter((session) => session.status !== 'cancelled');
  const minutesOf = (items: QaSession[]) =>
    items.reduce(
      (sum, session) =>
        sum + (new Date(session.endsAt).getTime() - new Date(session.startsAt).getTime()) / 60_000,
      0,
    );
  const completedMinutes = minutesOf(sessions.filter((s) => s.status === 'completed'));
  const scheduledMinutes = minutesOf(sessions.filter((s) => s.status === 'scheduled'));
  const totalLabel = formatDuration(completedMinutes + scheduledMinutes);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <CardTitle>Phiên QA</CardTitle>
        {canCreate ? (
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            Xếp phiên mới
          </Button>
        ) : null}
      </CardHeader>
      <CardContent>
        {sessions.length > 0 ? (
          <p className="mb-3 text-sm text-muted">
            Tổng thời lượng: <span className="font-medium text-body">{totalLabel}</span>
            {completedMinutes > 0 && scheduledMinutes > 0
              ? ` (đã hoàn tất ${formatDuration(completedMinutes)} · đang xếp ${formatDuration(scheduledMinutes)})`
              : ''}
            {request.estimatedMinutes != null
              ? ` · Ước lượng yêu cầu: ${request.estimatedMinutes} phút`
              : ' · Yêu cầu chưa có ước lượng thời gian'}
          </p>
        ) : null}
        {query.isPending ? (
          <div className="space-y-2" aria-label="Đang tải phiên QA">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-2/3" />
          </div>
        ) : query.isError ? (
          <ErrorState
            title="Không tải được phiên QA"
            message={errorMessage(query.error, 'Đã có lỗi khi tải danh sách phiên.')}
            onRetry={() => void query.refetch()}
          />
        ) : sessions.length === 0 ? (
          <p className="text-sm text-muted">
            {request.kind !== 'qa'
              ? 'Yêu cầu Server chưa có phiên QA.'
              : request.status === 'accepted'
                ? 'Chưa xếp phiên nào. QA phụ trách xếp phiên đầu tiên khi có quyền quản lý lịch.'
                : 'Chưa có phiên nào. Yêu cầu cần được tiếp nhận trước khi xếp phiên QA.'}
          </p>
        ) : visibleSessions.length === 0 ? (
          <p className="text-sm text-muted">Mọi phiên của yêu cầu này đã hủy và đang bị ẩn.</p>
        ) : (
          <ul className="space-y-3">
            {visibleSessions.map((session) => (
              <li
                key={session.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-panel border border-line px-3 py-2.5"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-body">
                      {formatTimeRange(session)}
                    </span>
                    <QaSessionStatusBadge status={session.status} />
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted">
                    <Avatar className="size-5">
                      <AvatarFallback className="text-[10px]">
                        {getInitials(session.assignee.displayName)}
                      </AvatarFallback>
                    </Avatar>
                    <span>{session.assignee.displayName}</span>
                    {session.note ? <span className="truncate">· {session.note}</span> : null}
                  </div>
                  {session.status === 'completed' && session.completedAt ? (
                    <p className="text-xs text-muted">
                      Hoàn tất lúc {formatDateTime(session.completedAt)}
                      {session.completedBy ? ` · ${session.completedBy.displayName}` : ''}
                    </p>
                  ) : null}
                  {session.status === 'cancelled' ? (
                    <p className="text-xs text-muted">
                      Đã hủy
                      {session.cancelledAt ? ` lúc ${formatDateTime(session.cancelledAt)}` : ''}
                      {session.cancelReason ? `: ${session.cancelReason}` : ''}
                    </p>
                  ) : null}
                </div>
                {canManage && session.status !== 'cancelled' ? (
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditing(session);
                        setFormOpen(true);
                      }}
                    >
                      {session.status === 'completed' ? 'Sửa ghi chú' : 'Đổi lịch'}
                    </Button>
                    {session.status === 'scheduled' ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          loading={
                            completeMutation.isPending &&
                            completeMutation.variables?.id === session.id
                          }
                          disabled={completeMutation.isPending}
                          onClick={() => completeMutation.mutate(session)}
                        >
                          Hoàn tất
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            setCancelling(session);
                            setCancelReason('');
                            setCancelError(null);
                          }}
                        >
                          Hủy phiên
                        </Button>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {cancelledSessions.length > 0 ? (
          <div className="mt-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={showCancelled}
              onClick={() => setShowCancelled((value) => !value)}
            >
              {showCancelled ? 'Ẩn phiên đã hủy' : `Hiện ${cancelledSessions.length} phiên đã hủy`}
            </Button>
          </div>
        ) : null}
      </CardContent>

      <SessionFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditing(null);
        }}
        requestId={request.id}
        session={editing}
      />

      <Dialog
        open={cancelling !== null}
        onOpenChange={(open) => {
          if (!open && !cancelMutation.isPending) setCancelling(null);
        }}
      >
        <DialogContent className="p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hủy phiên QA</DialogTitle>
            <DialogDescription>
              Phiên sẽ không còn chiếm lịch của người phụ trách. Yêu cầu không bị hủy theo.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-3">
            <FormField
              label="Lý do hủy"
              htmlFor="session-cancel-reason"
              required
              error={cancelError ?? undefined}
            >
              <Textarea
                id="session-cancel-reason"
                rows={4}
                maxLength={500}
                placeholder="Ví dụ: QA phụ trách bận đột xuất, sẽ xếp lại…"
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
                onClick={() => setCancelling(null)}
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
    </Card>
  );
}
