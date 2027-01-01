import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Outlet } from '@tanstack/react-router';
import { Archive, RotateCcw } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmDialog } from '@/components/patterns/confirm-dialog';
import { ErrorState } from '@/components/patterns/error-state';
import {
  ProjectHeader,
  toProjectHeaderProject,
  type ProjectTab,
} from '@/components/patterns/project-header';
import { hasPermission } from '@/lib/auth/permissions';
import { ApiRequestError, sessionQueryKey, useSession } from '@/lib/auth/session';
import { archiveProject, projectQueryOptions, restoreProject } from './api';

export interface ProjectDetailLayoutProps {
  projectId: string;
  activeTab: ProjectTab;
}

export function ProjectDetailLayout({ projectId, activeTab }: ProjectDetailLayoutProps) {
  const { me } = useSession();
  const queryClient = useQueryClient();
  const [statusOpen, setStatusOpen] = React.useState(false);
  const [statusError, setStatusError] = React.useState<string | null>(null);

  const query = useQuery(projectQueryOptions(projectId));
  const project = query.data;
  const archived = project?.status === 'archived';
  const canArchive = hasPermission(me, 'project:archive');

  const statusMutation = useMutation({
    mutationFn: () => (archived ? restoreProject(projectId) : archiveProject(projectId)),
    onSuccess: () => {
      setStatusOpen(false);
      setStatusError(null);
      void queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
      toast.success(archived ? 'Đã khôi phục dự án.' : 'Đã lưu trữ dự án.');
    },
    onError: (error) =>
      setStatusError(
        error instanceof ApiRequestError ? error.message : 'Không thể đổi trạng thái dự án.',
      ),
  });

  if (query.isPending) {
    return (
      <div className="space-y-4" aria-label="Đang tải dự án">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-6 w-96 max-w-full" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (query.isError || !project) {
    const status = query.error instanceof ApiRequestError ? query.error.status : null;
    return (
      <ErrorState
        title="Không thể mở dự án"
        message={
          status === 404
            ? 'Không tìm thấy dự án hoặc bạn không có quyền xem dự án này.'
            : query.error instanceof ApiRequestError
              ? query.error.message
              : 'Đã có lỗi khi tải thông tin dự án. Vui lòng thử lại.'
        }
        onRetry={() => void query.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <ProjectHeader
        project={toProjectHeaderProject(project)}
        activeTab={activeTab}
        actions={
          canArchive ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setStatusError(null);
                setStatusOpen(true);
              }}
            >
              {archived ? <RotateCcw aria-hidden="true" /> : <Archive aria-hidden="true" />}
              {archived ? 'Khôi phục' : 'Lưu trữ'}
            </Button>
          ) : undefined
        }
      />
      <Outlet />

      <ConfirmDialog
        open={statusOpen}
        onOpenChange={(open) => {
          if (!open) {
            setStatusOpen(false);
            setStatusError(null);
          }
        }}
        title={archived ? 'Khôi phục dự án?' : 'Lưu trữ dự án?'}
        description={
          archived
            ? 'Dự án sẽ hoạt động trở lại và nhận thay đổi bình thường.'
            : 'Dự án sẽ chuyển sang chỉ đọc và ẩn khỏi danh sách mặc định.'
        }
        confirmLabel={archived ? 'Khôi phục' : 'Lưu trữ'}
        destructive={!archived}
        pending={statusMutation.isPending}
        errorMessage={statusError}
        onConfirm={() => statusMutation.mutate()}
      />
    </div>
  );
}
