import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, Plus, ShieldCheck, UserPlus, UserRoundSearch } from 'lucide-react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DataTable } from '@/components/patterns/data-table';
import { FilterBar } from '@/components/patterns/filter-bar';
import { PageHeader } from '@/components/patterns/page-header';
import { Pagination } from '@/components/patterns/pagination';
import { SearchInput } from '@/components/patterns/search-input';
import {
  systemRoleSchema,
  type MemberDirectoryEntry,
  type MemberDirectoryListQuery,
  type ProjectRole,
  type SystemRole,
} from '@aether/contracts';
import { SYSTEM_ROLE_LABELS } from '@/lib/auth/labels';
import { hasPermission, hasProjectPermission } from '@/lib/auth/permissions';
import { ApiRequestError, sessionQueryKey, useSession } from '@/lib/auth/session';
import { getInitials } from '@/lib/utils';
import { addMember, projectsQueryOptions } from '@/features/projects';
import { memberDirectoryQueryOptions } from './api';
import {
  AddMemberToProjectDialog,
  MemberProfileDialog,
  type ProjectOption,
} from './member-dialogs';

export interface MembersPageProps {
  params: MemberDirectoryListQuery;
  onParamsChange: (params: MemberDirectoryListQuery) => void;
}

function mutationMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.message : fallback;
}

export function MembersPage({ params, onParamsChange }: MembersPageProps) {
  const { me } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [viewing, setViewing] = React.useState<MemberDirectoryEntry | null>(null);
  const [addTarget, setAddTarget] = React.useState<MemberDirectoryEntry | null>(null);
  const [addError, setAddError] = React.useState<string | null>(null);

  const query = useQuery(memberDirectoryQueryOptions(params));
  const isAdmin = hasPermission(me, 'user:manage');

  const adminProjectsQuery = useQuery({
    ...projectsQueryOptions({ page: 1, pageSize: 100 }),
    enabled: isAdmin && addTarget !== null,
  });

  const manageableProjects: ProjectOption[] = React.useMemo(() => {
    if (!me) return [];
    if (isAdmin) {
      return (adminProjectsQuery.data?.items ?? []).map((project) => ({
        id: project.id,
        code: project.code,
        name: project.name,
      }));
    }
    return me.projects
      .filter((project) => hasProjectPermission(me, project.id, 'project:member:manage'))
      .map((project) => ({ id: project.id, code: project.code, name: project.name }));
  }, [adminProjectsQuery.data, isAdmin, me]);

  const addMutation = useMutation({
    mutationFn: (input: { projectId: string; role: ProjectRole }) =>
      addMember(input.projectId, { email: addTarget!.email, role: input.role }),
    onSuccess: () => {
      setAddTarget(null);
      setAddError(null);
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['project'] });
      void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
      toast.success('Đã thêm thành viên vào dự án.');
    },
    onError: (error) => setAddError(mutationMessage(error, 'Không thể thêm vào dự án.')),
  });

  function renderMemberMenu(member: MemberDirectoryEntry) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Thao tác với ${member.displayName}`}>
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onSelect={() => setViewing(member)}>
            <UserRoundSearch aria-hidden="true" />
            Xem hồ sơ
          </DropdownMenuItem>
          {manageableProjects.length > 0 ? (
            <DropdownMenuItem
              onSelect={() => {
                setAddTarget(member);
                setAddError(null);
              }}
            >
              <UserPlus aria-hidden="true" />
              Thêm vào dự án…
            </DropdownMenuItem>
          ) : null}
          {isAdmin ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() =>
                  void navigate({
                    to: '/admin/users',
                    search: { search: member.email, page: 1, pageSize: 20 },
                  })
                }
              >
                <ShieldCheck aria-hidden="true" />
                Mở trong Quản trị
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  const columns = React.useMemo<ColumnDef<MemberDirectoryEntry>[]>(
    () => [
      {
        id: 'member',
        header: 'Thành viên',
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => setViewing(row.original)}
            className="flex min-w-0 sm:min-w-44 cursor-pointer items-center gap-3 rounded-control text-left focus-visible:outline-2 focus-visible:outline-brand"
            aria-label={`Xem hồ sơ ${row.original.displayName}`}
          >
            <Avatar className="size-9 shrink-0">
              <AvatarFallback>{getInitials(row.original.displayName)}</AvatarFallback>
            </Avatar>
            <span className="min-w-0">
              <span className="block truncate font-medium text-ink">
                {row.original.displayName}
              </span>
              <span className="hidden truncate text-xs text-muted min-[420px]:block">
                {row.original.email}
              </span>
            </span>
          </button>
        ),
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
        id: 'actions',
        header: '',
        cell: ({ row }) => <div className="flex justify-end">{renderMemberMenu(row.original)}</div>,
      },
    ],
    [isAdmin, manageableProjects.length, navigate, renderMemberMenu],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Thành viên"
        description="Danh bạ workspace. Chỉ tài khoản đang hoạt động mới xuất hiện tại đây."
        actions={
          isAdmin ? (
            <Button
              onClick={() =>
                void navigate({
                  to: '/admin/users',
                  search: { page: 1, pageSize: 20, create: '1' },
                })
              }
            >
              <Plus aria-hidden="true" />
              Cấp tài khoản
            </Button>
          ) : undefined
        }
      />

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
        activeFilterCount={params.systemRole ? 1 : 0}
        activeFilterChips={
          params.systemRole
            ? [
                {
                  key: 'systemRole',
                  label: SYSTEM_ROLE_LABELS[params.systemRole],
                  onRemove: () => onParamsChange({ ...params, systemRole: undefined, page: 1 }),
                },
              ]
            : []
        }
        onResetFilters={() => onParamsChange({ ...params, systemRole: undefined, page: 1 })}
      >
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
          <SelectTrigger className="w-full sm:w-48" aria-label="Lọc theo vai trò hệ thống">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Mọi vai trò hệ thống</SelectItem>
            {systemRoleSchema.options.map((role) => (
              <SelectItem key={role} value={role}>
                {SYSTEM_ROLE_LABELS[role]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterBar>

      <DataTable
        columns={columns}
        data={query.data?.items ?? []}
        getRowId={(member) => member.id}
        renderMobileRow={(member) => (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setViewing(member)}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-control text-left focus-visible:outline-2 focus-visible:outline-brand"
              aria-label={`Xem hồ sơ ${member.displayName}`}
            >
              <Avatar className="size-10 shrink-0">
                <AvatarFallback>{getInitials(member.displayName)}</AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-ink">{member.displayName}</span>
                <span className="block truncate text-xs text-muted">{member.email}</span>
                <span className="mt-1 block">
                  <Badge variant={member.systemRole === 'admin' ? 'default' : 'secondary'}>
                    {SYSTEM_ROLE_LABELS[member.systemRole]}
                  </Badge>
                </span>
              </span>
            </button>
            {renderMemberMenu(member)}
          </div>
        )}
        isLoading={query.isPending}
        errorMessage={
          query.isError ? mutationMessage(query.error, 'Không thể tải danh bạ thành viên.') : null
        }
        onRetry={() => void query.refetch()}
        emptyTitle="Không tìm thấy thành viên phù hợp"
        emptyDescription="Thử từ khóa khác hoặc liên hệ Quản trị viên để cấp tài khoản."
      />

      {query.data ? (
        <Pagination
          page={params.page}
          pageSize={params.pageSize}
          total={query.data.total}
          onPageChange={(page) => onParamsChange({ ...params, page })}
        />
      ) : null}

      <MemberProfileDialog
        user={viewing}
        onOpenChange={(open) => {
          if (!open) setViewing(null);
        }}
      />

      <AddMemberToProjectDialog
        user={addTarget}
        projects={manageableProjects}
        pending={addMutation.isPending}
        errorMessage={addError}
        onOpenChange={(open) => {
          if (!open) {
            setAddTarget(null);
            setAddError(null);
          }
        }}
        onSubmit={(projectId, role) => addMutation.mutate({ projectId, role })}
      />
    </div>
  );
}
