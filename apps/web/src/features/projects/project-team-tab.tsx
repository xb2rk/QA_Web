import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, UserMinus, UserPlus, UserRoundCog } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
  setProjectPic,
  setProjectQaPositions,
  updateMemberRole,
} from './api';
import { AddMemberDialog } from './add-member-dialog';
import { MemberEditDialog, type MemberEditValue } from './member-edit-dialog';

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
  const [editTarget, setEditTarget] = React.useState<ProjectMemberDto | null>(null);
  const [editSeq, setEditSeq] = React.useState(0);
  const [editError, setEditError] = React.useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = React.useState<ProjectMemberDto | null>(null);
  const [removeError, setRemoveError] = React.useState<string | null>(null);

  const projectQuery = useQuery(projectQueryOptions(projectId));
  const membersQuery = useQuery(membersQueryOptions(projectId, params));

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

  const editMutation = useMutation({
    mutationFn: async (input: { member: ProjectMemberDto; value: MemberEditValue }) => {
      const { member, value } = input;
      if (value.role !== member.role || value.title !== (member.title ?? null)) {
        await updateMemberRole(projectId, member.userId, {
          role: value.role,
          title: value.title,
        });
      }
      // Hạ xuống Chỉ xem: backend tự tháo phân công, không gọi thêm bước gán.
      if (value.role !== 'viewer') {
        if (value.isPic !== member.isPic) {
          await setProjectPic(projectId, {
            userId: value.isPic ? member.userId : null,
          });
        }
        if (value.qaPosition !== member.qaPosition) {
          const primaryId = project?.qaPositions.primary?.userId ?? null;
          const secondaryId = project?.qaPositions.secondary?.userId ?? null;
          let nextPrimary = primaryId === member.userId ? null : primaryId;
          let nextSecondary = secondaryId === member.userId ? null : secondaryId;
          if (value.qaPosition === 'primary') nextPrimary = member.userId;
          if (value.qaPosition === 'secondary') nextSecondary = member.userId;
          await setProjectQaPositions(projectId, {
            primaryUserId: nextPrimary,
            secondaryUserId: nextSecondary,
          });
        }
      }
    },
    onSuccess: () => {
      setEditTarget(null);
      setEditError(null);
      invalidateAll();
      toast.success('Đã cập nhật thành viên.');
    },
    onError: (error) => setEditError(mutationMessage(error, 'Không thể lưu thay đổi.')),
  });

  const removeMutation = useMutation({
    mutationFn: (target: ProjectMemberDto) => removeMember(projectId, target.userId),
    onSuccess: () => {
      setRemoveTarget(null);
      setRemoveError(null);
      setEditTarget(null);
      invalidateAll();
      toast.success('Đã gỡ thành viên khỏi dự án.');
    },
    onError: (error) => setRemoveError(mutationMessage(error, 'Không thể gỡ thành viên.')),
  });

  const renderMemberMenu = React.useCallback((member: ProjectMemberDto) => {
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
              setEditSeq((seq) => seq + 1);
              setEditTarget(member);
              setEditError(null);
            }}
          >
            <UserRoundCog aria-hidden="true" />
            Chỉnh sửa thành viên
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-danger focus:text-danger"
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
  }, []);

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
        cell: ({ row }) => {
          const member = row.original;
          return (
            <div className="flex flex-col items-start gap-1.5">
              <Badge variant={member.role === 'manager' ? 'default' : 'secondary'}>
                {PROJECT_ROLE_LABELS[member.role]}
              </Badge>
              {member.isPic ? <Badge variant="info">PIC</Badge> : null}
              {member.qaPosition ? (
                <Badge variant="outline">{PROJECT_QA_POSITION_LABELS[member.qaPosition]}</Badge>
              ) : null}
            </div>
          );
        },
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
    [canManage, renderMemberMenu],
  );

  const removeAssignmentNote = removeTarget
    ? [
        ...(removeTarget.isPic ? ['PIC'] : []),
        ...(removeTarget.qaPosition ? [PROJECT_QA_POSITION_LABELS[removeTarget.qaPosition]] : []),
      ]
    : [];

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
          canManage ? (
            <Button onClick={() => setAddOpen(true)}>
              <UserPlus aria-hidden="true" />
              Thêm thành viên
            </Button>
          ) : undefined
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

      <MemberEditDialog
        key={`member-edit-${editSeq}`}
        open={editTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditTarget(null);
            setEditError(null);
          }
        }}
        member={editTarget}
        project={project}
        canAssign={canAssign}
        pending={editMutation.isPending}
        errorMessage={editError}
        onSubmit={(value) => {
          if (editTarget) editMutation.mutate({ member: editTarget, value });
        }}
        onRemoveRequest={() => {
          if (editTarget) {
            setRemoveTarget(editTarget);
            setRemoveError(null);
          }
        }}
      />

      <ConfirmDialog
        open={removeTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRemoveTarget(null);
            setRemoveError(null);
          }
        }}
        title="Gỡ thành viên khỏi dự án?"
        description={`“${removeTarget?.displayName ?? ''}” sẽ mất quyền truy cập dự án này từ lần tải dữ liệu kế tiếp. Lịch sử thao tác vẫn được giữ trong nhật ký.${
          removeAssignmentNote.length > 0
            ? ` Người này đang giữ ${removeAssignmentNote.join(' và ')} — gỡ sẽ tự để trống các vị trí đó để phân công lại sau.`
            : ''
        }`}
        confirmLabel="Gỡ khỏi dự án"
        destructive
        pending={removeMutation.isPending}
        errorMessage={removeError}
        onConfirm={() => {
          if (removeTarget) removeMutation.mutate(removeTarget);
        }}
      />
    </div>
  );
}
