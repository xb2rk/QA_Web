import type { NotificationItem } from '@aether/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Bell } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { ErrorState } from '@/components/patterns/error-state';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiRequestError } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { formatRelativeTimeVI } from '@/features/requests';
import { todayKey } from '@/features/sessions';
import {
  fetchRunRequestId,
  markAllNotificationsRead,
  markNotificationRead,
  notificationsQueryKey,
  notificationsQueryOptions,
} from './api';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.message : fallback;
}

/**
 * Chuông thông báo ở topbar: badge số chưa đọc, mở là đánh dấu đã đọc toàn bộ,
 * bấm từng mục điều hướng tới đúng yêu cầu/lượt/trang quản trị liên quan.
 */
export function NotificationBell() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = React.useState(false);
  const query = useQuery(notificationsQueryOptions());
  const unreadCount = query.data?.unreadCount ?? 0;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: notificationsQueryKey });
  };

  const markAllMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: invalidate,
    onError: () => {
      // Mở chuông không được chặn bởi lỗi đánh dấu đã đọc.
    },
  });

  const markOneMutation = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: invalidate,
    onError: (error) => {
      toast.error(errorMessage(error, 'Không thể đánh dấu thông báo đã đọc.'));
    },
  });

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next && unreadCount > 0) markAllMutation.mutate();
  };

  const openNotification = async (item: NotificationItem) => {
    setOpen(false);
    if (!item.readAt) markOneMutation.mutate(item.id);
    try {
      if (item.targetType === 'request') {
        await navigate({
          to: '/requests/$requestId',
          params: { requestId: item.targetId },
          search: { from: 'global' },
        });
      } else if (item.targetType === 'server_run') {
        const requestId = await fetchRunRequestId(item.targetId);
        await navigate({
          to: '/requests/$requestId',
          params: { requestId },
          search: { from: 'global' },
        });
      } else if (item.targetType === 'access_request') {
        await navigate({
          to: '/admin/access-requests',
          search: { page: 1, pageSize: 20, status: 'pending' },
        });
      } else {
        await navigate({ to: '/calendar', search: { view: 'month', date: todayKey() } });
      }
    } catch (error) {
      toast.error(errorMessage(error, 'Không thể mở mục liên quan từ thông báo.'));
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="relative shrink-0"
          aria-label={unreadCount > 0 ? `Thông báo, ${unreadCount} chưa đọc` : 'Thông báo'}
        >
          <Bell aria-hidden="true" />
          {unreadCount > 0 ? (
            <span
              aria-hidden="true"
              className="absolute -top-0.5 -right-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-danger px-1 text-xs font-semibold text-white"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0">
        <div className="border-b border-line px-4 py-3">
          <p className="text-sm font-semibold text-ink">Thông báo</p>
          <p className="text-xs text-muted">
            {unreadCount > 0 ? `${unreadCount} chưa đọc` : 'Bạn đang xem các thông báo gần nhất'}
          </p>
        </div>
        <div className="max-h-96 overflow-y-auto p-2">
          {query.isPending ? (
            <div className="space-y-2 p-2" aria-label="Đang tải thông báo">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : query.isError ? (
            <div className="p-2">
              <ErrorState
                title="Không tải được thông báo"
                message={errorMessage(query.error, 'Đã có lỗi khi tải thông báo.')}
              />
            </div>
          ) : query.data && query.data.items.length === 0 ? (
            <p className="px-2 py-6 text-center text-sm text-muted">Chưa có thông báo nào.</p>
          ) : (
            <ul className="space-y-1">
              {query.data?.items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => void openNotification(item)}
                    className={cn(
                      'flex w-full cursor-pointer gap-2 rounded-panel px-3 py-2 text-left transition-colors duration-150 hover:bg-hover focus-visible:outline-2 focus-visible:outline-brand',
                      !item.readAt && 'bg-brand-soft/60',
                    )}
                  >
                    {!item.readAt ? (
                      <span
                        aria-hidden="true"
                        className="mt-1.5 size-2 shrink-0 rounded-full bg-brand"
                      />
                    ) : (
                      <span aria-hidden="true" className="mt-1.5 size-2 shrink-0" />
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-body">
                        {item.title}
                      </span>
                      {item.body ? (
                        <span className="block truncate text-xs text-muted">{item.body}</span>
                      ) : null}
                      <span className="block text-xs text-muted">
                        {formatRelativeTimeVI(item.createdAt)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
