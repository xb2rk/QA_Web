import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Pencil, ShieldCheck, Users } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/patterns/error-state';
import { hasProjectPermission } from '@/lib/auth/permissions';
import { ApiRequestError, useSession } from '@/lib/auth/session';
import { formatDateTime, getInitials } from '@/lib/utils';
import { projectQueryOptions, updateProject } from './api';
import {
  ProjectFormDialog,
  toUpdateProjectPayload,
  type ProjectFormValues,
} from './project-form-dialog';

function mutationMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.message : fallback;
}

function AssignmentRow({
  label,
  personName,
  title,
}: {
  label: string;
  personName: string | null;
  title?: string | null | undefined;
}) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <span className="w-20 shrink-0 text-xs font-medium text-muted">{label}</span>
      {personName ? (
        <>
          <Avatar className="size-7 shrink-0">
            <AvatarFallback className="text-[11px]">{getInitials(personName)}</AvatarFallback>
          </Avatar>
          <span className="min-w-0 truncate text-sm font-medium text-ink">
            {personName}
            {title ? <span className="font-normal text-muted"> · {title}</span> : null}
          </span>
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

  const [editOpen, setEditOpen] = React.useState(false);
  const [editError, setEditError] = React.useState<string | null>(null);

  const project = projectQuery.data;
  const archived = project?.status === 'archived';
  const canEdit = project
    ? hasProjectPermission(me, projectId, 'project:update') && !archived
    : false;

  const editMutation = useMutation({
    mutationFn: (values: ProjectFormValues) =>
      updateProject(projectId, toUpdateProjectPayload(values, project!.revision)),
    onSuccess: () => {
      setEditOpen(false);
      setEditError(null);
      void queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast.success('Đã cập nhật dự án.');
    },
    onError: (error) => setEditError(mutationMessage(error, 'Không thể cập nhật dự án.')),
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
        <Card className="min-w-0 lg:col-span-3">
          <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
            <div className="min-w-0">
              <CardTitle>Thông tin dự án</CardTitle>
              <CardDescription>
                Cập nhật gần nhất {formatDateTime(project.updatedAt)}
              </CardDescription>
            </div>
            {canEdit ? (
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                <Pencil aria-hidden="true" />
                Sửa
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted">Mã dự án</p>
                <p className="mt-1 font-semibold break-all text-ink">{project.code}</p>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted">Số thành viên đang hoạt động</p>
                <p className="mt-1 font-semibold text-ink">{project.memberCount}</p>
              </div>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted">Mô tả</p>
              <p className="mt-1 leading-relaxed break-words whitespace-pre-wrap text-body">
                {project.description ?? 'Chưa có mô tả.'}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0 lg:col-span-2">
          <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
            <div className="min-w-0">
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="size-4 shrink-0 text-brand" aria-hidden="true" />
                Phân công dự án
              </CardTitle>
              <CardDescription>
                PIC chịu trách nhiệm chính; QA chính/phụ kiểm thử phụ trách game này.
              </CardDescription>
            </div>
            <Link
              to="/projects/$projectId/team"
              params={{ projectId }}
              search={{ page: 1, pageSize: 20 }}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <Users aria-hidden="true" />
              Thành viên
            </Link>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-line">
              <AssignmentRow
                label="PIC"
                personName={project.pic?.displayName ?? null}
                title={project.pic?.title}
              />
              <AssignmentRow
                label="QA chính"
                personName={project.qaPositions.primary?.displayName ?? null}
                title={project.qaPositions.primary?.title}
              />
              <AssignmentRow
                label="QA phụ"
                personName={project.qaPositions.secondary?.displayName ?? null}
                title={project.qaPositions.secondary?.title}
              />
            </div>
            <p className="mt-3 text-xs text-muted">
              Quản lý, phân công và quyền xem lịch nằm ở tab Thành viên.
            </p>
          </CardContent>
        </Card>
      </div>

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
    </div>
  );
}
