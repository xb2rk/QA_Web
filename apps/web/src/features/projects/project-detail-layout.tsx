import { useQuery } from '@tanstack/react-query';
import { Outlet } from '@tanstack/react-router';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/patterns/error-state';
import {
  ProjectHeader,
  toProjectHeaderProject,
  type ProjectTab,
} from '@/components/patterns/project-header';
import { ApiRequestError, useSession } from '@/lib/auth/session';
import { projectQueryOptions } from './api';

export interface ProjectDetailLayoutProps {
  projectId: string;
  activeTab: ProjectTab;
}

export function ProjectDetailLayout({ projectId, activeTab }: ProjectDetailLayoutProps) {
  const { me } = useSession();
  const query = useQuery(projectQueryOptions(projectId));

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

  if (query.isError || !query.data) {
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
        project={toProjectHeaderProject(query.data)}
        activeTab={activeTab}
        switchableProjects={me?.projects ?? []}
      />
      <Outlet />
    </div>
  );
}
