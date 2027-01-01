import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  ExternalLink,
  Link2,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ConfirmDialog } from '@/components/patterns/confirm-dialog';
import { ErrorState } from '@/components/patterns/error-state';
import { EmptyState } from '@/components/patterns/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ProjectStatusBadge } from '@/components/patterns/status-badge';
import { hasPermission, hasProjectPermission } from '@/lib/auth/permissions';
import { ApiRequestError, sessionQueryKey, useSession } from '@/lib/auth/session';
import { formatDateTime, getInitials } from '@/lib/utils';
import {
  archiveProject,
  createLink,
  deleteLink,
  linksQueryOptions,
  membersQueryOptions,
  projectQueryOptions,
  restoreProject,
  setProjectPic,
  setProjectQaPositions,
  updateLink,
  updateProject,
} from './api';
import { AssignmentsDialog, type AssignmentsValue } from './assignments-dialog';
import {
  LinkFormDialog,
  toCreateLinkPayload,
  toUpdateLinkPayload,
  type LinkFormValues,
} from './link-form-dialog';
import {
  ProjectFormDialog,
  toUpdateProjectPayload,
  type ProjectFormValues,
} from './project-form-dialog';
import type { ProjectLinkDto } from '@aether/contracts';

function mutationMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.message : fallback;
}

function AssignmentRow({ label, personName }: { label: string; personName: string | null }) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <span className="w-20 shrink-0 text-xs font-medium text-muted">{label}</span>
      {personName ? (
        <>
          <Avatar className="size-7 shrink-0">
            <AvatarFallback className="text-[11px]">{getInitials(personName)}</AvatarFallback>
          </Avatar>
          <span className="min-w-0 truncate text-sm font-medium text-ink">{personName}</span>
        </>
      ) : (
        <span className="text-sm text-subtle">Chưa gán</span>
      )}
    </div>
  );
}

export function ProjectOverviewTab({ projectId }: { projectId: string }) {
  const { me } = useSession();
  const queryClient = useQueryClient();
  const projectQuery = useQuery(projectQueryOptions(projectId));
  const linksQuery = useQuery(linksQueryOptions(projectId, { page: 1, pageSize: 100 }));
  const optionsQuery = useQuery(membersQueryOptions(projectId, { page: 1, pageSize: 100 }));

  const [editOpen, setEditOpen] = React.useState(false);
  const [editError, setEditError] = React.useState<string | null>(null);
  const [statusOpen, setStatusOpen] = React.useState(false);
  const [statusError, setStatusError] = React.useState<string | null>(null);
  const [linkDialogOpen, setLinkDialogOpen] = React.useState(false);
  const [editingLink, setEditingLink] = React.useState<ProjectLinkDto | null>(null);
  const [linkError, setLinkError] = React.useState<string | null>(null);
  const [deletingLink, setDeletingLink] = React.useState<ProjectLinkDto | null>(null);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const [assignmentsOpen, setAssignmentsOpen] = React.useState(false);
  const [assignmentsError, setAssignmentsError] = React.useState<string | null>(null);

  const project = projectQuery.data;
  const archived = project?.status === 'archived';
  const canEdit = project
    ? hasProjectPermission(me, projectId, 'project:update') && !archived
    : false;
  const canManageLinks = project
    ? hasProjectPermission(me, projectId, 'project:link:manage') && !archived
    : false;
  const canArchive = hasPermission(me, 'project:archive');

  const invalidateProject = () => {
    void queryClient.invalidateQueries({ queryKey: ['project', projectId] });
    void queryClient.invalidateQueries({ queryKey: ['projects'] });
    void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
  };
  const invalidateLinks = () => {
    void queryClient.invalidateQueries({ queryKey: ['project', projectId, 'links'] });
  };

  const editMutation = useMutation({
    mutationFn: (values: ProjectFormValues) =>
      updateProject(projectId, toUpdateProjectPayload(values, project!.revision)),
    onSuccess: () => {
      setEditOpen(false);
      setEditError(null);
      invalidateProject();
      toast.success('Đã cập nhật dự án.');
    },
    onError: (error) => setEditError(mutationMessage(error, 'Không thể cập nhật dự án.')),
  });

  const statusMutation = useMutation({
    mutationFn: () => (archived ? restoreProject(projectId) : archiveProject(projectId)),
    onSuccess: () => {
      setStatusOpen(false);
      setStatusError(null);
      invalidateProject();
      toast.success(archived ? 'Đã khôi phục dự án.' : 'Đã lưu trữ dự án.');
    },
    onError: (error) => setStatusError(mutationMessage(error, 'Không thể đổi trạng thái dự án.')),
  });

  const linkMutation = useMutation({
    mutationFn: (values: LinkFormValues) =>
      editingLink
        ? updateLink(projectId, editingLink.id, toUpdateLinkPayload(values))
        : createLink(projectId, toCreateLinkPayload(values)),
    onSuccess: () => {
      setLinkDialogOpen(false);
      setEditingLink(null);
      setLinkError(null);
      invalidateLinks();
      toast.success(editingLink ? 'Đã cập nhật liên kết.' : 'Đã thêm liên kết.');
    },
    onError: (error) => setLinkError(mutationMessage(error, 'Không thể lưu liên kết.')),
  });

  const assignmentsMutation = useMutation({
    mutationFn: async (value: AssignmentsValue) => {
      await setProjectPic(projectId, { userId: value.picUserId });
      await setProjectQaPositions(projectId, {
        primaryUserId: value.primaryUserId,
        secondaryUserId: value.secondaryUserId,
      });
    },
    onSuccess: () => {
      setAssignmentsOpen(false);
      setAssignmentsError(null);
      invalidateProject();
      toast.success('Đã cập nhật phân công dự án.');
    },
    onError: (error) => setAssignmentsError(mutationMessage(error, 'Không thể lưu phân công.')),
  });

  const deleteMutation = useMutation({
    mutationFn: (link: ProjectLinkDto) => deleteLink(projectId, link.id),
    onSuccess: () => {
      setDeletingLink(null);
      setDeleteError(null);
      invalidateLinks();
      toast.success('Đã xóa liên kết.');
    },
    onError: (error) => setDeleteError(mutationMessage(error, 'Không thể xóa liên kết.')),
  });

  if (projectQuery.isPending) {
    return (
      <div className="grid gap-4 lg:grid-cols-5">
        <Skeleton className="h-64 lg:col-span-3" />
        <Skeleton className="h-64 lg:col-span-2" />
      </div>
    );
  }

  if (projectQuery.isError || !project) {
    return (
      <ErrorState
        message={mutationMessage(projectQuery.error, 'Không thể tải thông tin dự án.')}
        onRetry={() => void projectQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-4">
      {archived ? (
        <p className="rounded-panel border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">
          Dự án đã lưu trữ nên chỉ xem được thông tin. Hãy khôi phục để tiếp tục chỉnh sửa.
        </p>
      ) : null}

      <div className="grid items-start gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Thông tin dự án</CardTitle>
              <CardDescription>
                Cập nhật gần nhất {formatDateTime(project.updatedAt)}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <ProjectStatusBadge status={project.status} />
              {canEdit ? (
                <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                  <Pencil aria-hidden="true" />
                  Sửa
                </Button>
              ) : null}
              {canArchive ? (
                <Button variant="outline" size="sm" onClick={() => setStatusOpen(true)}>
                  {archived ? <RotateCcw aria-hidden="true" /> : <Archive aria-hidden="true" />}
                  {archived ? 'Khôi phục' : 'Lưu trữ'}
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-muted">Mã dự án</p>
                <p className="mt-1 font-semibold text-ink">{project.code}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted">Số thành viên đang hoạt động</p>
                <p className="mt-1 font-semibold text-ink">{project.memberCount}</p>
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Mô tả</p>
              <p className="mt-1 leading-relaxed whitespace-pre-wrap text-body">
                {project.description ?? 'Chưa có mô tả.'}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Quản lý dự án</p>
              {project.managers.length === 0 ? (
                <p className="mt-2 text-sm text-subtle">Chưa có quản lý dự án nào.</p>
              ) : (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {project.managers.map((manager) => (
                    <li
                      key={manager.userId}
                      className="flex items-center gap-2 rounded-full border border-line bg-soft py-1 pr-3 pl-1"
                    >
                      <Avatar className="size-6">
                        <AvatarFallback className="text-[10px]">
                          {getInitials(manager.displayName)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm font-medium text-ink">{manager.displayName}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Liên kết</CardTitle>
              <CardDescription>Tài liệu và công cụ liên quan đến dự án.</CardDescription>
            </div>
            {canManageLinks ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditingLink(null);
                  setLinkError(null);
                  setLinkDialogOpen(true);
                }}
              >
                <Plus aria-hidden="true" />
                Thêm
              </Button>
            ) : null}
          </CardHeader>
          <CardContent>
            {linksQuery.isPending ? (
              <div className="space-y-2">
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-11 w-full" />
              </div>
            ) : linksQuery.isError ? (
              <ErrorState
                message={mutationMessage(linksQuery.error, 'Không thể tải liên kết.')}
                onRetry={() => void linksQuery.refetch()}
                className="border-0 py-4"
              />
            ) : linksQuery.data.items.length === 0 ? (
              <EmptyState
                icon={Link2}
                title="Chưa có liên kết nào"
                description="Thêm tài liệu, wiki hoặc công cụ của dự án tại đây."
                className="border-0 bg-transparent py-6"
              />
            ) : (
              <ul className="divide-y divide-line">
                {linksQuery.data.items.map((link) => (
                  <li key={link.id} className="flex items-center gap-2 py-3">
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex min-w-0 flex-1 items-center gap-2 rounded-control focus-visible:outline-2 focus-visible:outline-brand"
                    >
                      <ExternalLink className="size-4 shrink-0 text-muted" aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-brand">{link.title}</span>
                        <span className="block truncate text-xs text-muted">{link.url}</span>
                      </span>
                    </a>
                    {canManageLinks ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm">
                            Sửa
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={() => {
                              setEditingLink(link);
                              setLinkError(null);
                              setLinkDialogOpen(true);
                            }}
                          >
                            <Pencil aria-hidden="true" />
                            Chỉnh sửa
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-danger focus:text-danger"
                            onSelect={() => {
                              setDeletingLink(link);
                              setDeleteError(null);
                            }}
                          >
                            <Trash2 aria-hidden="true" />
                            Xóa liên kết
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-brand" aria-hidden="true" />
              Phân công dự án
            </CardTitle>
            <CardDescription>
              PIC chịu trách nhiệm chính; QA chính/phụ kiểm thử phụ trách game này.
            </CardDescription>
          </div>
          {canEdit ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setAssignmentsError(null);
                setAssignmentsOpen(true);
              }}
            >
              Phân công
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-line">
            <AssignmentRow label="PIC" personName={project.pic?.displayName ?? null} />
            <AssignmentRow
              label="QA chính"
              personName={project.qaPositions.primary?.displayName ?? null}
            />
            <AssignmentRow
              label="QA phụ"
              personName={project.qaPositions.secondary?.displayName ?? null}
            />
          </div>
        </CardContent>
      </Card>

      <AssignmentsDialog
        open={assignmentsOpen}
        onOpenChange={(open) => {
          setAssignmentsOpen(open);
          if (!open) setAssignmentsError(null);
        }}
        members={optionsQuery.data?.items ?? []}
        initial={{
          picUserId: project.pic?.userId ?? null,
          primaryUserId: project.qaPositions.primary?.userId ?? null,
          secondaryUserId: project.qaPositions.secondary?.userId ?? null,
        }}
        pending={assignmentsMutation.isPending}
        errorMessage={assignmentsError}
        onSubmit={(value) => assignmentsMutation.mutate(value)}
      />

      <ProjectFormDialog
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) setEditError(null);
        }}
        mode="edit"
        initial={project}
        pending={editMutation.isPending}
        errorMessage={editError}
        onSubmit={(values) => editMutation.mutate(values)}
      />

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

      <LinkFormDialog
        open={linkDialogOpen}
        onOpenChange={(open) => {
          setLinkDialogOpen(open);
          if (!open) {
            setEditingLink(null);
            setLinkError(null);
          }
        }}
        initial={editingLink}
        pending={linkMutation.isPending}
        errorMessage={linkError}
        onSubmit={(values) => linkMutation.mutate(values)}
      />

      <ConfirmDialog
        open={deletingLink !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingLink(null);
            setDeleteError(null);
          }
        }}
        title="Xóa liên kết này?"
        description={`Liên kết “${deletingLink?.title ?? ''}” sẽ không còn hiển thị trong dự án.`}
        confirmLabel="Xóa liên kết"
        destructive
        pending={deleteMutation.isPending}
        errorMessage={deleteError}
        onConfirm={() => {
          if (deletingLink) deleteMutation.mutate(deletingLink);
        }}
      />
    </div>
  );
}
