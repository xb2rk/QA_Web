import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Lock, LockOpen, MoreHorizontal, Pencil, Plus } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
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
import { ConfirmDialog } from '@/components/patterns/confirm-dialog';
import { DataTable } from '@/components/patterns/data-table';
import { FilterBar } from '@/components/patterns/filter-bar';
import { Pagination } from '@/components/patterns/pagination';
import { SearchInput } from '@/components/patterns/search-input';
import { UserStatusBadge } from '@/components/patterns/status-badge';
import type { AdminUserDto, SystemRole, UserStatus } from '@aether/contracts';
import { SYSTEM_ROLE_LABELS } from '@/lib/auth/labels';
import { ApiRequestError, sessionQueryKey, useSession } from '@/lib/auth/session';
import { formatDateTime, getInitials } from '@/lib/utils';
import {
  adminUsersQueryOptions,
  lockAdminUser,
  provisionUser,
  unlockAdminUser,
  updateAdminUser,
  type AdminUserListParams,
} from './api';
import {
  UserFormDialog,
  toProvisionPayload,
  toUpdatePayload,
  type UserFormValues,
} from './user-form-dialog';

function mutationMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.message : fallback;
}

export interface AdminUsersPageProps {
  params: AdminUserListParams;
  onParamsChange: (params: AdminUserListParams) => void;
  autoOpenCreate?: boolean;
}

export function AdminUsersPage({
  params,
  onParamsChange,
  autoOpenCreate = false,
}: AdminUsersPageProps) {
  const { me } = useSession();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = React.useState(autoOpenCreate);
  const [createError, setCreateError] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState<AdminUserDto | null>(null);
  const [editError, setEditError] = React.useState<string | null>(null);
  const [lockTarget, setLockTarget] = React.useState<AdminUserDto | null>(null);
  const [lockError, setLockError] = React.useState<string | null>(null);

  const query = useQuery(adminUsersQueryOptions(params));

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
  };

  const createMutation = useMutation({
    mutationFn: (values: UserFormValues) => provisionUser(toProvisionPayload(values)),
    onSuccess: (user) => {
      setCreateOpen(false);
      setCreateError(null);
      invalidate();
      toast.success(`Đã cấp tài khoản cho ${user.email}.`);
    },
    onError: (error) => setCreateError(mutationMessage(error, 'Không thể cấp tài khoản.')),
  });

  const editMutation = useMutation({
    mutationFn: (values: UserFormValues) => updateAdminUser(editing!.id, toUpdatePayload(values)),
    onSuccess: () => {
      setEditing(null);
      setEditError(null);
      invalidate();
      toast.success('Đã cập nhật tài khoản.');
    },
    onError: (error) => setEditError(mutationMessage(error, 'Không thể cập nhật tài khoản.')),
  });

  const lockMutation = useMutation({
    mutationFn: (target: AdminUserDto) =>
      target.status === 'locked' ? unlockAdminUser(target.id) : lockAdminUser(target.id),
    onSuccess: (_user, target) => {
      setLockTarget(null);
      setLockError(null);
      invalidate();
      toast.success(
        target.status === 'locked'
          ? 'Đã mở khóa tài khoản.'
          : 'Đã khóa tài khoản và thu hồi mọi phiên.',
      );
    },
    onError: (error) => setLockError(mutationMessage(error, 'Không thể đổi trạng thái tài khoản.')),
  });

  function renderUserMenu(user: AdminUserDto) {
    const locking = user.status !== 'locked';
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Thao tác với tài khoản ${user.displayName}`}
          >
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem
            onSelect={() => {
              setEditing(user);
              setEditError(null);
            }}
          >
            <Pencil aria-hidden="true" />
            Sửa thông tin
          </DropdownMenuItem>
          <DropdownMenuItem
            className={locking ? 'text-danger focus:text-danger' : undefined}
            onSelect={() => {
              setLockTarget(user);
              setLockError(null);
            }}
          >
            {locking ? <Lock aria-hidden="true" /> : <LockOpen aria-hidden="true" />}
            {locking ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  const columns: ColumnDef<AdminUserDto>[] = [
    {
      id: 'user',
      header: 'Người dùng',
      cell: ({ row }) => {
        const user = row.original;
        const isSelf = me?.user.id === user.id;
        return (
          <div className="flex w-full min-w-0 items-center justify-start gap-3 text-left sm:min-w-44">
            <Avatar className="size-9 shrink-0">
              <AvatarFallback>{getInitials(user.displayName)}</AvatarFallback>
            </Avatar>
            <span className="min-w-0">
              <span className="flex items-center gap-2">
                <span className="truncate font-medium text-ink">{user.displayName}</span>
                {isSelf ? <Badge variant="info">Bạn</Badge> : null}
              </span>
              <span className="hidden truncate text-xs text-muted min-[420px]:block">
                {user.email}
              </span>
            </span>
          </div>
        );
      },
    },
    {
      id: 'role',
      header: 'Vai trò hệ thống',
      cell: ({ row }) => (
        <Badge variant={row.original.systemRole === 'admin' ? 'default' : 'secondary'}>
          {SYSTEM_ROLE_LABELS[row.original.systemRole]}
        </Badge>
      ),
    },
    {
      id: 'status',
      header: 'Trạng thái',
      cell: ({ row }) => <UserStatusBadge status={row.original.status} />,
    },
    {
      id: 'createdAt',
      header: 'Ngày tạo',
      meta: { hideOnTablet: true },
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-muted">
          {formatDateTime(row.original.createdAt)}
        </span>
      ),
    },
    {
      id: 'lastLogin',
      header: 'Đăng nhập gần nhất',
      meta: { hideOnTablet: true },
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-muted">
          {row.original.lastLoginAt ? formatDateTime(row.original.lastLoginAt) : 'Chưa đăng nhập'}
        </span>
      ),
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => <div className="flex justify-end">{renderUserMenu(row.original)}</div>,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">
          Cấp tài khoản theo email, đổi vai trò hệ thống và khóa/mở khóa tài khoản toàn workspace.
        </p>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus aria-hidden="true" />
          Cấp tài khoản
        </Button>
      </div>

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
        activeFilterCount={(params.status ? 1 : 0) + (params.systemRole ? 1 : 0)}
        activeFilterChips={[
          ...(params.status
            ? [
                {
                  key: 'status',
                  label: params.status === 'active' ? 'Đang hoạt động' : 'Đã khóa',
                  onRemove: () => onParamsChange({ ...params, status: undefined, page: 1 }),
                },
              ]
            : []),
          ...(params.systemRole
            ? [
                {
                  key: 'systemRole',
                  label: SYSTEM_ROLE_LABELS[params.systemRole],
                  onRemove: () => onParamsChange({ ...params, systemRole: undefined, page: 1 }),
                },
              ]
            : []),
        ]}
        onResetFilters={() =>
          onParamsChange({ ...params, status: undefined, systemRole: undefined, page: 1 })
        }
      >
        <Select
          value={params.status ?? 'all'}
          onValueChange={(value) =>
            onParamsChange({
              ...params,
              status: value === 'all' ? undefined : (value as UserStatus),
              page: 1,
            })
          }
        >
          <SelectTrigger className="w-full" aria-label="Lọc theo trạng thái">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Mọi trạng thái</SelectItem>
            <SelectItem value="active">Đang hoạt động</SelectItem>
            <SelectItem value="locked">Đã khóa</SelectItem>
          </SelectContent>
        </Select>
        <Select
          value={params.systemRole ?? 'all'}
          onValueChange={(value) =>
            onParamsChange({
              ...params,
              systemRole: value === 'all' ? undefined : (value as SystemRole),
              page: 1,
            })
          }
        >
          <SelectTrigger className="w-full" aria-label="Lọc theo vai trò hệ thống">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Mọi vai trò hệ thống</SelectItem>
            <SelectItem value="admin">Quản trị</SelectItem>
            <SelectItem value="qa">QA</SelectItem>
            <SelectItem value="member">Thành viên</SelectItem>
          </SelectContent>
        </Select>
      </FilterBar>

      <DataTable
        columns={columns}
        data={query.data?.items ?? []}
        getRowId={(user) => user.id}
        renderMobileRow={(user) => (
          <div className="flex w-full items-center justify-start gap-3 text-left">
            <Avatar className="size-10 shrink-0">
              <AvatarFallback>{getInitials(user.displayName)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 truncate font-medium text-ink">
                <span className="truncate">{user.displayName}</span>
                {me?.user.id === user.id ? <Badge variant="info">Bạn</Badge> : null}
              </p>
              <p className="truncate text-xs text-muted">{user.email}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge variant={user.systemRole === 'admin' ? 'default' : 'secondary'}>
                  {SYSTEM_ROLE_LABELS[user.systemRole]}
                </Badge>
                <UserStatusBadge status={user.status} />
              </div>
              <p className="mt-1 text-xs text-muted">
                Tạo {formatDateTime(user.createdAt)}
                {user.lastLoginAt
                  ? ` · Đăng nhập ${formatDateTime(user.lastLoginAt)}`
                  : ' · Chưa đăng nhập'}
              </p>
            </div>
            {renderUserMenu(user)}
          </div>
        )}
        isLoading={query.isPending}
        errorMessage={
          query.isError ? mutationMessage(query.error, 'Không thể tải danh sách tài khoản.') : null
        }
        onRetry={() => void query.refetch()}
        emptyTitle="Không tìm thấy tài khoản phù hợp"
        emptyDescription="Thử xóa bộ lọc hoặc cấp tài khoản mới theo email."
      />

      {query.data ? (
        <Pagination
          page={params.page}
          pageSize={params.pageSize}
          total={query.data.total}
          onPageChange={(page) => onParamsChange({ ...params, page })}
        />
      ) : null}

      <UserFormDialog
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

      <UserFormDialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(null);
            setEditError(null);
          }
        }}
        mode="edit"
        initial={editing}
        pending={editMutation.isPending}
        errorMessage={editError}
        onSubmit={(values) => editMutation.mutate(values)}
      />

      <ConfirmDialog
        open={lockTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setLockTarget(null);
            setLockError(null);
          }
        }}
        title={lockTarget?.status === 'locked' ? 'Mở khóa tài khoản?' : 'Khóa tài khoản này?'}
        description={
          lockTarget?.status === 'locked'
            ? `“${lockTarget.displayName}” sẽ đăng nhập lại được bằng Google. Các phiên cũ không được khôi phục.`
            : `“${lockTarget?.displayName ?? ''}” sẽ mất quyền truy cập ngay và mọi phiên đang mở bị thu hồi. Bạn có thể mở khóa sau.`
        }
        confirmLabel={lockTarget?.status === 'locked' ? 'Mở khóa' : 'Khóa tài khoản'}
        destructive={lockTarget?.status !== 'locked'}
        pending={lockMutation.isPending}
        errorMessage={lockError}
        onConfirm={() => {
          if (lockTarget) lockMutation.mutate(lockTarget);
        }}
      />
    </div>
  );
}
