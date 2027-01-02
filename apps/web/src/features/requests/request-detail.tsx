import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/patterns/error-state';
import {
  RequestKindBadge,
  RequestPriorityBadge,
  RequestStatusBadge,
} from '@/components/patterns/status-badge';
import { SERVER_MODE_LABELS } from '@/lib/auth/labels';
import { ApiRequestError } from '@/lib/auth/session';
import { formatDateTime } from '@/lib/utils';
import { requestQueryOptions } from './api';

/**
 * Khung chi tiết tối thiểu của 3D để deep link từ danh sách hoạt động;
 * hành động/hist timeline đầy đủ thuộc 3F.
 */
export function RequestDetailPage({ requestId }: { requestId: string }) {
  const query = useQuery(requestQueryOptions(requestId));
  const back = (
    <Button variant="ghost" size="sm" onClick={() => window.history.back()}>
      <ArrowLeft aria-hidden="true" />
      Quay lại
    </Button>
  );

  if (query.isPending) {
    return (
      <div className="space-y-4" aria-label="Đang tải chi tiết yêu cầu">
        {back}
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    const status = query.error instanceof ApiRequestError ? query.error.status : null;
    return (
      <div className="space-y-4">
        {back}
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
      </div>
    );
  }

  const request = query.data;
  const kindDetail =
    request.kind === 'qa'
      ? request.estimatedMinutes
        ? `Ước lượng ${request.estimatedMinutes} phút`
        : 'Chưa có ước lượng thời gian'
      : `${request.mode ? SERVER_MODE_LABELS[request.mode] : ''} · ${request.durationMinutes ?? 0} phút`;

  return (
    <div className="space-y-5">
      {back}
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
        </div>
        <h1 className="text-2xl font-semibold break-words text-ink sm:text-3xl">{request.title}</h1>
        <p className="text-sm text-muted">
          {request.requester.displayName} tạo lúc {formatDateTime(request.createdAt)}
        </p>
      </div>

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
    </div>
  );
}
