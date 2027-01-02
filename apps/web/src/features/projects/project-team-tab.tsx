import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  CalendarClock,
  MoreHorizontal,
  ShieldCheck,
  UserMinus,
  UserPlus,
  UserRoundCog,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/patterns/form-field';
import { ConfirmDialog } from '@/components/patterns/confirm-dialog';
import { DataTable } from '@/components/patterns/data-table';
import { FilterBar } from '@/components/patterns/filter-bar';
import { Pagination } from '@/components/patterns/pagination';
import { SearchInput } from '@/components/patterns/search-input';
import { UserStatusBadge } from '@/components/patterns/status-badge';
import { PROJECT_QA_POSITION_LABELS, PROJECT_ROLE_LABELS } from '@/lib/auth/labels';
import { hasProjectPermission } from '@/lib/auth/permissions';
import { ApiRequestError, sessionQueryKey, useSession } from '@/lib/auth/session';
import { formatDate, getInitials } from '@/lib/utils';
import type { PaginationQuery, ProjectMemberDto, ProjectRole } from '@aether/contracts';
import {
  addMember,
  membersQueryOptions,
  projectQueryOptions,
  removeMember,
  setMemberGrant,
  setProjectPic,
  setProjectQaPositions,
  updateMemberRole,
} from './api';
import { AddMemberDialog } from './add-member-dialog';
import { AssignmentsDialog, type AssignmentsValue } from './assignments-dialog';

function mutationMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.message : fallback;
}

export interface ProjectTeamTabProps {
  projectId: string;
  params: PaginationQuery;
  onParamsChange: (params: PaginationQuery) => void;
}

export function ProjectTeamTab({ projectId, params, onParamsChange }: ProjectTeamTabProps) {
  const { me } = useSession();
  const queryClient = useQueryClient();

  const [addOpen, setAddOpen] = React.useState(false);
  const [addError, setAddError] = React.useState<string | null>(null);
  const [roleTarget, setRoleTarget] = React.useState<ProjectMemberDto | null>(null);
  const [roleValue, setRoleValue] = React.useState<ProjectRole>('member');
  const [roleTitle, setRoleTitle] = React.useState('');
  const [roleError, setRoleError] = React.useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = React.useState<ProjectMemberDto | null>(null);
  const [removeError, setRemoveError] = React.useState<string | null>(null);
  const [assignmentsOpen, setAssignmentsOpen] = React.useState(false);
  const [assignmentsError, setAssignmentsError] = React.useState<string | null>(null);

  const projectQuery = useQuery(projectQueryOptions(projectId));
  const membersQuery = useQuery(membersQueryOptions(projectId, params));
  const optionsQuery = useQuery(membersQueryOptions(projectId, { page: 1, pageSize: 100 }));

  const project = projectQuery.data;
  const archived = project?.status === 'archived';
  const canManage = hasProjectPermission(me, projectId, 'project:member:manage') && !archived;
  const canAssign = hasProjectPermission(me, projectId, 'project:update') && !archived;

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['project', projectId] });
    void queryClient.invalidateQueries({ queryKey: ['projects'] });
    void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
  };

  const addMutation = useMutation({
    mutationFn: (input: { email: string; role: ProjectRole }) => addMember(projectId, input),
    onSuccess: () => {
      setAddOpen(false);
      setAddError(null);
      invalidateAll();
      toast.success('Đã thêm thành viên vào dự án.');
    },
    onError: (error) => setAddError(mutationMessage(error, 'Không thể thêm thành viên.')),
  });

  const roleMutation = useMutation({
    mutationFn: (target: ProjectMemberDto) =>
      updateMemberRole(projectId, target.userId, {
        role: roleValue,
        title: roleTitle.trim() ? roleTitle.trim() : null,
      }),
    onSuccess: () => {
      setRoleTarget(null);
      setRoleError(null);
      invalidateAll();
      toast.success('Đã đổi vai trò thành viên.');
    },
    onError: (error) => setRoleError(mutationMessage(error, 'Không thể đổi vai trò.')),
  });

  const grantMutation = useMutation({
    mutationFn: (input: { member: ProjectMemberDto; enabled: boolean }) =>
      setMemberGrant(projectId, input.member.userId, {
        capability: 'schedule:read',
        enabled: input.enabled,
      }),
    onSuccess: (_result, input) => {
      invalidateAll();
      toast.success(
        input.enabled ? 'Đã cấp quyền xem lịch dự án.' : 'Đã thu hồi quyền xem lịch dự án.',
      );
    },
    onError: (error) => toast.error(mutationMessage(error, 'Không thể cập nhật quyền xem lịch.')),
  });

  const removeMutation = useMutation({
    mutationFn: (target: ProjectMemberDto) => removeMember(projectId, target.userId),
    onSuccess: () => {
      setRemoveTarget(null);
      setRemoveError(null);
      invalidateAll();
      toast.success('Đã gỡ thành viên khỏi dự án.');
    },
    onError: (error) => setRemoveError(mutationMessage(error, 'Không thể gỡ thành viên.')),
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
      invalidateAll();
      toast.success('Đã cập nhật phân công dự án.');
    },
    onError: (error) => setAssignmentsError(mutationMessage(error, 'Không thể lưu phân công.')),
  });

  function renderMemberMenu(member: ProjectMemberDto) {
    const hasScheduleGrant = member.grants.includes('schedule:read');
    const lockedByAssignment = member.isPic || member.qaPosition !== null;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Thao tác với ${member.displayName}`}>
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem
            onSelect={() => {
              setRoleTarget(member);
              setRoleValue(member.role);
              setRoleTitle(member.title ?? '');
              setRoleError(null);
            }}
          >
            <UserRoundCog aria-hidden="true" />
            Đổi vai trò dự án
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => grantMutation.mutate({ member, enabled: !hasScheduleGrant })}
          >
            <CalendarClock aria-hidden="true" />
            {hasScheduleGrant ? 'Thu hồi quyền xem lịch' : 'Cấp quyền xem lịch'}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-danger focus:text-danger"
            disabled={lockedByAssignment}
            onSelect={() => {
              setRemoveTarget(member);
              setRemoveError(null);
            }}
          >
            <UserMinus aria-hidden="true" />
            Gỡ khỏi dự án
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  const columns = React.useMemo<ColumnDef<ProjectMemberDto>[]>(
    () => [
      {
        id: 'member',
        header: 'Thành viên',
        cell: ({ row }) => {
          const member = row.original;
          return (
            <div className="flex w-full min-w-0 items-center justify-start gap-3 text-left sm:min-w-44">
              <Avatar className="size-9 shrink-0">
                <AvatarFallback>{getInitials(member.displayName)}</AvatarFallback>
              </Avatar>
              <span className="min-w-0">
                <span className="block truncate font-medium text-ink">{member.displayName}</span>
                <span className="hidden truncate text-xs text-muted min-[420px]:block">
                  {member.email}
                </span>
                {member.title ? (
                  <span className="block truncate text-xs text-muted">{member.title}</span>
                ) : null}
              </span>
              {member.userStatus === 'locked' ? <UserStatusBadge status="locked" /> : null}
            </div>
          );
        },
      },
      {
        id: 'role',
        header: 'Vai trò',
        cell: ({ row }) => (
          <Badge variant={row.original.role === 'manager' ? 'default' : 'secondary'}>
            {PROJECT_ROLE_LABELS[row.original.role]}
          </Badge>
        ),
      },
      {
        id: 'assignments',
        header: 'Phân công',
        cell: ({ row }) => {
          const member = row.original;
          if (!member.isPic && !member.qaPosition) {
            return <span className="text-muted">—</span>;
          }
          return (
            <div className="flex flex-wrap gap-1.5">
              {member.isPic ? <Badge variant="info">PIC</Badge> : null}
              {member.qaPosition ? (
                <Badge variant="outline">{PROJECT_QA_POSITION_LABELS[member.qaPosition]}</Badge>
              ) : null}
            </div>
          );
        },
      },
      {
        id: 'grants',
        header: 'Xem lịch',
        cell: ({ row }) =>
          row.original.grants.includes('schedule:read') ? (
            <Badge variant="success">Đã cấp</Badge>
          ) : (
            <span className="text-muted">—</span>
          ),
      },
      {
        id: 'joined',
        header: 'Ngày tham gia',
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted">{formatDate(row.original.joinedAt)}</span>
        ),
      },
      ...(canManage
        ? [
            {
              id: 'actions',
              header: '',
              cell: ({ row }: { row: { original: ProjectMemberDto } }) => (
                <div className="flex justify-end">{renderMemberMenu(row.original)}</div>
              ),
            } satisfies ColumnDef<ProjectMemberDto>,
          ]
        : []),
    ],
    [canManage, grantMutation, renderMemberMenu],
  );

  return (
    <div className="space-y-4">
      {archived ? (
        <p className="rounded-panel border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">
          Dự án đã lưu trữ nên danh sách thành viên chỉ để xem.
        </p>
      ) : null}

      <FilterBar
        search={
          <SearchInput
            value={params.search ?? ''}
            placeholder="Tìm theo tên hoặc email…"
            className="w-full sm:w-80"
            onSearch={(search) =>
              onParamsChange({ ...params, search: search || undefined, page: 1 })
            }
          />
        }
        actions={
          <>
            {canAssign ? (
              <Button
                variant="outline"
                onClick={() => {
                  setAssignmentsError(null);
                  setAssignmentsOpen(true);
                }}
              >
                <ShieldCheck aria-hidden="true" />
                Phân công PIC/QA
              </Button>
            ) : null}
            {canManage ? (
              <Button onClick={() => setAddOpen(true)}>
                <UserPlus aria-hidden="true" />
                Thêm thành viên
              </Button>
            ) : null}
          </>
        }
      />

      <DataTable
        columns={columns}
        data={membersQuery.data?.items ?? []}
        getRowId={(member) => member.userId}
        renderMobileRow={(member) => (
          <div className="flex w-full items-center justify-start gap-3 text-left">
            <Avatar className="size-10 shrink-0">
              <AvatarFallback>{getInitials(member.displayName)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-ink">{member.displayName}</p>
              <p className="truncate text-xs text-muted">
                {member.email}
                {member.title ? ` · ${member.title}` : ''}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge variant={member.role === 'manager' ? 'default' : 'secondary'}>
                  {PROJECT_ROLE_LABELS[member.role]}
                </Badge>
                {member.isPic ? <Badge variant="info">PIC</Badge> : null}
                {member.qaPosition ? (
                  <Badge variant="outline">{PROJECT_QA_POSITION_LABELS[member.qaPosition]}</Badge>
                ) : null}
                {member.grants.includes('schedule:read') ? (
                  <Badge variant="success">Xem lịch</Badge>
                ) : null}
                {member.userStatus === 'locked' ? <UserStatusBadge status="locked" /> : null}
              </div>
              <p className="mt-1 text-xs text-muted">Tham gia {formatDate(member.joinedAt)}</p>
            </div>
            {canManage ? renderMemberMenu(member) : null}
          </div>
        )}
        isLoading={membersQuery.isPending}
        errorMessage={
          membersQuery.isError
            ? mutationMessage(membersQuery.error, 'Không thể tải danh sách thành viên.')
            : null
        }
        onRetry={() => void membersQuery.refetch()}
        emptyTitle={
          params.search ? 'Không tìm thấy thành viên phù hợp' : 'Dự án chưa có thành viên'
        }
        emptyDescription="Thêm tài khoản đang hoạt động để bắt đầu phân công công việc."
      />

      {membersQuery.data ? (
        <Pagination
          page={params.page}
          pageSize={params.pageSize}
          total={membersQuery.data.total}
          onPageChange={(page) => onParamsChange({ ...params, page })}
        />
      ) : null}

      <AddMemberDialog
        open={addOpen}
        onOpenChange={(open) => {
          setAddOpen(open);
          if (!open) setAddError(null);
        }}
        pending={addMutation.isPending}
        errorMessage={addError}
        onSubmit={(input) => addMutation.mutate(input)}
      />

      <Dialog
        open={roleTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRoleTarget(null);
            setRoleError(null);
          }
        }}
      >
        <DialogContent className="p-5 sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Đổi vai trò dự án</DialogTitle>
            <DialogDescription>
              {roleTarget ? `${roleTarget.displayName} · ${roleTarget.email}` : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4">
            <Select value={roleValue} onValueChange={(value) => setRoleValue(value as ProjectRole)}>
              <SelectTrigger aria-label="Vai trò trong dự án" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(['manager', 'member', 'viewer'] as const).map((role) => (
                  <SelectItem key={role} value={role}>
                    {PROJECT_ROLE_LABELS[role]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormField
              label="Chức danh (tùy chọn)"
              htmlFor="member-title"
              hint="Nhãn hiển thị như Dev, PM, GD, OPS — không cấp thêm quyền."
            >
              <Input
                id="member-title"
                value={roleTitle}
                maxLength={60}
                placeholder="Ví dụ: Dev, PM, GD…"
                onChange={(event) => setRoleTitle(event.target.value)}
              />
            </FormField>
            {roleError ? (
              <p role="alert" className="text-sm text-danger">
                {roleError}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                variant="outline"
                disabled={roleMutation.isPending}
                onClick={() => setRoleTarget(null)}
              >
                Hủy
              </Button>
              <Button
                loading={roleMutation.isPending}
                disabled={
                  !roleTarget ||
                  (roleValue === roleTarget.role &&
                    (roleTitle.trim() ? roleTitle.trim() : null) === (roleTarget.title ?? null))
                }
                onClick={() => roleTarget && roleMutation.mutate(roleTarget)}
              >
                Lưu thay đổi
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={removeTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRemoveTarget(null);
            setRemoveError(null);
          }
        }}
        title="Gỡ thành viên khỏi dự án?"
        description={`“${removeTarget?.displayName ?? ''}” sẽ mất quyền truy cập dự án này từ lần tải dữ liệu kế tiếp. Lịch sử thao tác vẫn được giữ trong nhật ký.`}
        confirmLabel="Gỡ khỏi dự án"
        destructive
        pending={removeMutation.isPending}
        errorMessage={removeError}
        onConfirm={() => {
          if (removeTarget) removeMutation.mutate(removeTarget);
        }}
      />

      <AssignmentsDialog
        open={assignmentsOpen}
        onOpenChange={(open) => {
          setAssignmentsOpen(open);
          if (!open) setAssignmentsError(null);
        }}
        members={optionsQuery.data?.items ?? []}
        initial={{
          picUserId: project?.pic?.userId ?? null,
          primaryUserId: project?.qaPositions.primary?.userId ?? null,
          secondaryUserId: project?.qaPositions.secondary?.userId ?? null,
        }}
        pending={assignmentsMutation.isPending}
        errorMessage={assignmentsError}
        onSubmit={(value) => assignmentsMutation.mutate(value)}
      />
    </div>
  );
}
