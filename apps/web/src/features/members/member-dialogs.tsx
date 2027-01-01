import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import * as React from 'react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { FormField } from '@/components/patterns/form-field';
import { UserStatusBadge } from '@/components/patterns/status-badge';
import type { MemberDirectoryEntry, ProjectRole } from '@aether/contracts';
import {
  PROJECT_QA_POSITION_LABELS,
  PROJECT_ROLE_LABELS,
  SYSTEM_ROLE_LABELS,
} from '@/lib/auth/labels';
import { ApiRequestError } from '@/lib/auth/session';
import { getInitials } from '@/lib/utils';
import { memberDetailQueryOptions } from './api';

export interface MemberProfileDialogProps {
  user: MemberDirectoryEntry | null;
  onOpenChange: (open: boolean) => void;
}

export function MemberProfileDialog({ user, onOpenChange }: MemberProfileDialogProps) {
  const query = useQuery(memberDetailQueryOptions(user?.id ?? null));
  const detail = query.data;

  return (
    <Dialog open={user !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Hồ sơ thành viên</DialogTitle>
          <DialogDescription className="sr-only">
            Hồ sơ thành viên và các dự án chung với người xem.
          </DialogDescription>
        </DialogHeader>

        {query.isPending && user ? (
          <div className="mt-4 space-y-3" aria-label="Đang tải hồ sơ">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : query.isError ? (
          <p role="alert" className="mt-4 text-sm text-danger">
            {query.error instanceof ApiRequestError
              ? query.error.message
              : 'Không thể tải thông tin thành viên.'}
          </p>
        ) : detail ? (
          <div className="mt-4 space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <Avatar className="size-12 shrink-0">
                <AvatarFallback>{getInitials(detail.displayName)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 basis-[180px]">
                <p className="font-semibold break-words text-ink">{detail.displayName}</p>
                <p className="text-sm break-all text-muted">{detail.email}</p>
              </div>
              <span className="flex basis-full flex-wrap gap-1.5 sm:basis-auto sm:shrink-0 sm:justify-end">
                <Badge variant={detail.systemRole === 'admin' ? 'default' : 'secondary'}>
                  {SYSTEM_ROLE_LABELS[detail.systemRole]}
                </Badge>
                <UserStatusBadge status={detail.status} />
              </span>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-ink">Dự án chung</h3>
              {detail.projects.length === 0 ? (
                <p className="mt-2 text-sm text-muted">
                  Bạn và thành viên này chưa cùng thuộc dự án nào bạn xem được.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-line rounded-panel border border-line">
                  {detail.projects.map((project) => (
                    <li key={project.id}>
                      <Link
                        to="/projects/$projectId"
                        params={{ projectId: project.id }}
                        className="flex flex-col gap-1.5 px-4 py-3 rounded-panel transition-colors hover:bg-soft focus-visible:outline-2 focus-visible:outline-brand sm:flex-row sm:items-center sm:gap-3"
                        onClick={() => onOpenChange(false)}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] font-semibold tracking-[0.08em] text-muted">
                            {project.code}
                          </span>
                          <span className="block font-medium break-words text-ink">
                            {project.name}
                          </span>
                          {project.title ? (
                            <span className="block text-xs text-muted">{project.title}</span>
                          ) : null}
                        </span>
                        <span className="flex flex-wrap gap-1.5">
                          {project.isPic ? <Badge variant="info">PIC</Badge> : null}
                          {project.qaPosition ? (
                            <Badge variant="outline">
                              {PROJECT_QA_POSITION_LABELS[project.qaPosition]}
                            </Badge>
                          ) : null}
                          <Badge variant="secondary">{PROJECT_ROLE_LABELS[project.role]}</Badge>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export interface ProjectOption {
  id: string;
  code: string;
  name: string;
}

export interface AddMemberToProjectDialogProps {
  user: MemberDirectoryEntry | null;
  projects: readonly ProjectOption[];
  onOpenChange: (open: boolean) => void;
  pending?: boolean;
  errorMessage?: string | null;
  onSubmit: (projectId: string, role: ProjectRole) => void;
}

export function AddMemberToProjectDialog({
  user,
  projects,
  onOpenChange,
  pending = false,
  errorMessage = null,
  onSubmit,
}: AddMemberToProjectDialogProps) {
  const [selectedProjectId, setSelectedProjectId] = React.useState('');
  const [role, setRole] = React.useState<ProjectRole>('member');

  // Reset lựa chọn khi chuyển sang thành viên khác (điều chỉnh trong render).
  const [previousUserId, setPreviousUserId] = React.useState('');
  if ((user?.id ?? '') !== previousUserId) {
    setPreviousUserId(user?.id ?? '');
    setSelectedProjectId('');
    setRole('member');
  }

  const projectId =
    selectedProjectId && projects.some((project) => project.id === selectedProjectId)
      ? selectedProjectId
      : (projects[0]?.id ?? '');

  return (
    <Dialog open={user !== null} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Thêm vào dự án</DialogTitle>
          <DialogDescription>{user ? `${user.displayName} · ${user.email}` : ''}</DialogDescription>
        </DialogHeader>

        <form
          className="mt-4 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (projectId) onSubmit(projectId, role);
          }}
        >
          <FormField label="Dự án" htmlFor="add-to-project-select">
            <Select value={projectId} onValueChange={setSelectedProjectId}>
              <SelectTrigger id="add-to-project-select" className="w-full">
                <SelectValue placeholder="Chọn dự án" />
              </SelectTrigger>
              <SelectContent>
                {projects.map((project) => (
                  <SelectItem key={project.id} value={project.id}>
                    {project.code} · {project.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="Vai trò trong dự án" htmlFor="add-to-project-role">
            <Select value={role} onValueChange={(value) => setRole(value as ProjectRole)}>
              <SelectTrigger id="add-to-project-role" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(['manager', 'member', 'viewer'] as const).map((option) => (
                  <SelectItem key={option} value={option}>
                    {PROJECT_ROLE_LABELS[option]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          {errorMessage ? (
            <p role="alert" className="text-sm text-danger">
              {errorMessage}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => onOpenChange(false)}
            >
              Hủy
            </Button>
            <Button type="submit" loading={pending} disabled={!projectId}>
              Thêm vào dự án
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
