import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { Archive, FolderKanban, MoreHorizontal, Plus, RotateCcw, Users } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/patterns/empty-state';
import { ErrorState } from '@/components/patterns/error-state';
import { FilterBar } from '@/components/patterns/filter-bar';
import { ConfirmDialog } from '@/components/patterns/confirm-dialog';
import { PageHeader } from '@/components/patterns/page-header';
import { Pagination } from '@/components/patterns/pagination';
import { SearchInput } from '@/components/patterns/search-input';
import { ProjectStatusBadge } from '@/components/patterns/status-badge';
import { PROJECT_STATUS_LABELS } from '@/lib/auth/labels';
import { hasPermission } from '@/lib/auth/permissions';
import { ApiRequestError, sessionQueryKey, useSession } from '@/lib/auth/session';
import { formatDateTime, getInitials } from '@/lib/utils';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  archiveProject,
  createProject,
  projectsQueryOptions,
  restoreProject,
  type ListProjectsParams,
} from './api';
import {
  ProjectFormDialog,
  toCreateProjectPayload,
  type ProjectFormValues,
} from './project-form-dialog';

export interface ProjectListPageParams extends ListProjectsParams {
  includeArchived: boolean;
}

export interface ProjectListPageProps {
  params: ProjectListPageParams;
  onParamsChange: (params: ProjectListPageParams) => void;
  autoOpenCreate?: boolean;
}

function mutationMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.message : fallback;
}

export function ProjectListPage({
  params,
  onParamsChange,
  autoOpenCreate = false,
}: ProjectListPageProps) {
  const { me } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = React.useState(autoOpenCreate);
  const [createError, setCreateError] = React.useState<string | null>(null);
  const [statusTarget, setStatusTarget] = React.useState<{
    id: string;
    name: string;
    archived: boolean;
  } | null>(null);
  const [statusError, setStatusError] = React.useState<string | null>(null);

  const canCreate = hasPermission(me, 'project:create');
  const canArchiveGlobally = hasPermission(me, 'project:archive');

  const query = useQuery(projectsQueryOptions(params));

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['projects'] });
    void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
  };

  const createMutation = useMutation({
    mutationFn: (values: ProjectFormValues) => createProject(toCreateProjectPayload(values)),
    onSuccess: (project) => {
      setCreateOpen(false);
      setCreateError(null);
      invalidate();
      toast.success(`Đã tạo dự án ${project.code}.`);
    },
    onError: (error) => setCreateError(mutationMessage(error, 'Không thể tạo dự án.')),
  });

  const statusMutation = useMutation({
    mutationFn: (target: { id: string; archived: boolean }) =>
      target.archived ? restoreProject(target.id) : archiveProject(target.id),
    onSuccess: (_project, target) => {
      setStatusTarget(null);
      setStatusError(null);
      invalidate();
      toast.success(target.archived ? 'Đã khôi phục dự án.' : 'Đã lưu trữ dự án.');
    },
    onError: (error) => setStatusError(mutationMessage(error, 'Không thể đổi trạng thái dự án.')),
  });

  const showArchivedFilter = canArchiveGlobally;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dự án"
        description="Các dự án bạn được phép xem trong workspace."
        actions={
          canCreate ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" />
              Tạo dự án
            </Button>
          ) : undefined
        }
      />

      <FilterBar>
        <SearchInput
          value={params.search ?? ''}
          placeholder="Tìm theo tên hoặc mã dự án…"
          className="w-full sm:w-80"
          onSearch={(search) => onParamsChange({ ...params, search: search || undefined, page: 1 })}
        />
        {showArchivedFilter ? (
          <Select
            value={params.includeArchived ? 'all' : 'active'}
            onValueChange={(value) =>
              onParamsChange({ ...params, includeArchived: value === 'all', page: 1 })
            }
          >
            <SelectTrigger className="w-48" aria-label="Trạng thái dự án">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Đang hoạt động</SelectItem>
              <SelectItem value="all">Kèm đã lưu trữ</SelectItem>
            </SelectContent>
          </Select>
        ) : null}
      </FilterBar>

      {query.isPending ? (
        <div
          className="space-y-2 rounded-panel border border-line bg-surface p-4"
          aria-label="Đang tải dự án"
        >
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-14 w-full" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState
          message={mutationMessage(query.error, 'Không thể tải danh sách dự án.')}
          onRetry={() => void query.refetch()}
        />
      ) : query.data.items.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={params.search ? 'Không tìm thấy dự án phù hợp' : 'Chưa có dự án nào'}
          description={
            params.search
              ? 'Thử từ khóa khác hoặc xóa bộ lọc tìm kiếm.'
              : 'Khi bạn được thêm vào dự án, dự án sẽ xuất hiện tại đây.'
          }
          action={
            canCreate && !params.search ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus aria-hidden="true" />
                Tạo dự án đầu tiên
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-panel border border-line bg-surface">
            <ul className="divide-y divide-line">
              {query.data.items.map((project) => (
                <li key={project.id} className="transition-colors hover:bg-soft">
                  <div className="flex items-center gap-3 px-4 py-3.5 sm:gap-4 sm:px-5">
                    <Link
                      to="/projects/$projectId"
                      params={{ projectId: project.id }}
                      className="min-w-0 flex-1 rounded-control focus-visible:outline-2 focus-visible:outline-brand"
                    >
                      <span className="block text-[11px] font-semibold tracking-[0.08em] text-muted">
                        {project.code}
                      </span>
                      <span className="block truncate font-medium text-ink">{project.name}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted md:hidden">
                        {PROJECT_STATUS_LABELS[project.status]}
                        {' · '}
                        {project.pic ? `PIC: ${project.pic.displayName}` : 'Chưa gán PIC'}
                        {project.qaPrimary ? ` · QA chính: ${project.qaPrimary.displayName}` : ''}
                      </span>
                    </Link>

                    <span className="hidden items-center gap-4 md:flex">
                      {project.pic ? (
                        <span className="flex items-center gap-2">
                          <Avatar className="size-6">
                            <AvatarFallback className="text-[10px]">
                              {getInitials(project.pic.displayName)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="max-w-36 truncate text-sm text-body">
                            PIC: {project.pic.displayName}
                          </span>
                        </span>
                      ) : (
                        <span className="text-sm text-subtle">Chưa gán PIC</span>
                      )}
                      {project.qaPrimary ? (
                        <span className="hidden items-center gap-2 xl:flex">
                          <Avatar className="size-6">
                            <AvatarFallback className="text-[10px]">
                              {getInitials(project.qaPrimary.displayName)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="max-w-36 truncate text-sm text-body">
                            QA chính: {project.qaPrimary.displayName}
                          </span>
                        </span>
                      ) : null}
                    </span>

                    <span className="hidden items-center gap-1.5 text-sm text-muted lg:flex">
                      <Users className="size-4" aria-hidden="true" />
                      {project.memberCount} thành viên
                    </span>

                    <span className="hidden text-sm whitespace-nowrap text-muted xl:block">
                      {formatDateTime(project.updatedAt)}
                    </span>
                    <span className="hidden sm:block">
                      <ProjectStatusBadge status={project.status} />
                    </span>

                    <span className="flex items-center gap-1">
                      {canArchiveGlobally ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Thao tác với dự án ${project.name}`}
                            >
                              <MoreHorizontal aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() =>
                                void navigate({
                                  to: '/projects/$projectId',
                                  params: { projectId: project.id },
                                })
                              }
                            >
                              Mở dự án
                            </DropdownMenuItem>
                            {project.status === 'active' ? (
                              <DropdownMenuItem
                                onSelect={() =>
                                  setStatusTarget({
                                    id: project.id,
                                    name: project.name,
                                    archived: false,
                                  })
                                }
                              >
                                <Archive aria-hidden="true" />
                                Lưu trữ dự án
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem
                                onSelect={() =>
                                  setStatusTarget({
                                    id: project.id,
                                    name: project.name,
                                    archived: true,
                                  })
                                }
                              >
                                <RotateCcw aria-hidden="true" />
                                Khôi phục dự án
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : null}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <Pagination
            page={params.page}
            pageSize={params.pageSize}
            total={query.data.total}
            onPageChange={(page) => onParamsChange({ ...params, page })}
          />
        </div>
      )}

      <ProjectFormDialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setCreateError(null);
        }}
        mode="create"
        pending={createMutation.isPending}
        errorMessage={createError}
        onSubmit={(values) => createMutation.mutate(values)}
      />

      <ConfirmDialog
        open={statusTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setStatusTarget(null);
            setStatusError(null);
          }
        }}
        title={statusTarget?.archived ? 'Khôi phục dự án?' : 'Lưu trữ dự án?'}
        description={
          statusTarget?.archived
            ? `Dự án “${statusTarget.name}” sẽ hoạt động trở lại.`
            : `Dự án “${statusTarget?.name}” sẽ chuyển sang chỉ đọc và ẩn khỏi danh sách mặc định. Bạn có thể khôi phục sau.`
        }
        confirmLabel={statusTarget?.archived ? 'Khôi phục' : 'Lưu trữ'}
        destructive={!statusTarget?.archived}
        pending={statusMutation.isPending}
        errorMessage={statusError}
        onConfirm={() => {
          if (statusTarget) statusMutation.mutate(statusTarget);
        }}
      />
    </div>
  );
}
