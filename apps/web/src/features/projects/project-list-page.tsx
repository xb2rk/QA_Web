import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  Archive,
  FolderKanban,
  FolderOpen,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Users,
} from 'lucide-react';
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
import { hasPermission } from '@/lib/auth/permissions';
import { ApiRequestError, sessionQueryKey, useSession } from '@/lib/auth/session';
import { formatDate, getInitials } from '@/lib/utils';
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

  // Mọi người dùng xem được lịch sử dự án đã lưu trữ của chính mình; Admin/QA xem toàn bộ.
  const showArchivedFilter = true;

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

      <FilterBar
        search={
          <SearchInput
            value={params.search ?? ''}
            placeholder="Tìm theo tên hoặc mã dự án…"
            className="w-full sm:w-80"
            onSearch={(search) =>
              onParamsChange({ ...params, search: search || undefined, page: 1 })
            }
          />
        }
        activeFilterCount={params.includeArchived ? 1 : 0}
        activeFilterChips={
          params.includeArchived
            ? [
                {
                  key: 'archived',
                  label: 'Kèm đã lưu trữ',
                  onRemove: () => onParamsChange({ ...params, includeArchived: false, page: 1 }),
                },
              ]
            : []
        }
        onResetFilters={() => onParamsChange({ ...params, includeArchived: false, page: 1 })}
      >
        {showArchivedFilter ? (
          <Select
            value={params.includeArchived ? 'all' : 'active'}
            onValueChange={(value) =>
              onParamsChange({ ...params, includeArchived: value === 'all', page: 1 })
            }
          >
            <SelectTrigger className="w-full sm:w-48" aria-label="Trạng thái dự án">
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
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {query.data.items.map((project) => (
              <li
                key={project.id}
                className="relative flex flex-col gap-4 rounded-panel border border-line bg-surface p-5 transition-colors hover:border-brand/40 hover:shadow-panel"
              >
                <Link
                  to="/projects/$projectId"
                  params={{ projectId: project.id }}
                  aria-label={`Mở dự án ${project.name}`}
                  className="absolute inset-0 z-0 rounded-panel focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
                />
                <div className="pointer-events-none flex items-center gap-2">
                  <span className="rounded-control bg-soft px-2 py-1 text-xs font-semibold tracking-wide text-brand">
                    {project.code}
                  </span>
                  <ProjectStatusBadge status={project.status} />
                  <span className="pointer-events-auto relative z-10 ml-auto">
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
                            <FolderOpen aria-hidden="true" />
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

                <span className="pointer-events-none block text-lg font-semibold break-words text-ink">
                  {project.name}
                </span>

                <div className="pointer-events-none space-y-2">
                  {[
                    { label: 'PIC', person: project.pic },
                    { label: 'QA chính', person: project.qaPrimary },
                    { label: 'QA phụ', person: project.qaSecondary },
                  ].map((assignment) => (
                    <div key={assignment.label} className="flex items-center gap-2.5">
                      <span className="w-16 shrink-0 text-xs font-medium text-muted">
                        {assignment.label}
                      </span>
                      {assignment.person ? (
                        <>
                          <Avatar className="size-6 shrink-0">
                            <AvatarFallback className="text-[10px]">
                              {getInitials(assignment.person.displayName)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="min-w-0 truncate text-sm font-medium text-body">
                            {assignment.person.displayName}
                            {assignment.person.title ? (
                              <span className="font-normal text-muted">
                                {' '}
                                · {assignment.person.title}
                              </span>
                            ) : null}
                          </span>
                        </>
                      ) : (
                        <span className="text-sm text-subtle">Chưa gán</span>
                      )}
                    </div>
                  ))}
                </div>

                <div className="pointer-events-none mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3 text-xs text-muted">
                  <span className="flex items-center gap-1.5">
                    <Users className="size-4" aria-hidden="true" />
                    {project.memberCount} thành viên
                  </span>
                  <span>Bắt đầu {formatDate(project.createdAt)}</span>
                </div>
              </li>
            ))}
          </ul>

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
