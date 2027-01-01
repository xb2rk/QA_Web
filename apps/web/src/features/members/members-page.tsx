import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import { Users } from 'lucide-react';
import * as React from 'react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/patterns/data-table';
import { FilterBar } from '@/components/patterns/filter-bar';
import { PageHeader } from '@/components/patterns/page-header';
import { Pagination } from '@/components/patterns/pagination';
import { SearchInput } from '@/components/patterns/search-input';
import type { MemberDirectoryEntry, PaginationQuery } from '@aether/contracts';
import { SYSTEM_ROLE_LABELS } from '@/lib/auth/labels';
import { hasPermission } from '@/lib/auth/permissions';
import { ApiRequestError, useSession } from '@/lib/auth/session';
import { getInitials } from '@/lib/utils';
import { memberDirectoryQueryOptions } from './api';

export interface MembersPageProps {
  params: PaginationQuery;
  onParamsChange: (params: PaginationQuery) => void;
}

export function MembersPage({ params, onParamsChange }: MembersPageProps) {
  const { me } = useSession();
  const navigate = useNavigate();
  const query = useQuery(memberDirectoryQueryOptions(params));
  const canAdminister = hasPermission(me, 'user:manage');

  const columns = React.useMemo<ColumnDef<MemberDirectoryEntry>[]>(
    () => [
      {
        id: 'member',
        header: 'Thành viên',
        cell: ({ row }) => (
          <div className="flex min-w-44 items-center gap-3">
            <Avatar className="size-9 shrink-0">
              <AvatarFallback>{getInitials(row.original.displayName)}</AvatarFallback>
            </Avatar>
            <span className="min-w-0">
              <span className="block truncate font-medium text-ink">
                {row.original.displayName}
              </span>
              <span className="block truncate text-xs text-muted">{row.original.email}</span>
            </span>
          </div>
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
    ],
    [],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Thành viên"
        description="Danh bạ workspace. Chỉ tài khoản đang hoạt động mới xuất hiện tại đây."
      />

      <FilterBar>
        <SearchInput
          value={params.search ?? ''}
          placeholder="Tìm theo tên hoặc email…"
          className="w-full sm:w-80"
          onSearch={(search) => onParamsChange({ ...params, search: search || undefined, page: 1 })}
        />
      </FilterBar>

      <DataTable
        columns={columns}
        data={query.data?.items ?? []}
        isLoading={query.isPending}
        errorMessage={
          query.isError
            ? query.error instanceof ApiRequestError
              ? query.error.message
              : 'Không thể tải danh bạ thành viên.'
            : null
        }
        onRetry={() => void query.refetch()}
        emptyTitle="Không tìm thấy thành viên phù hợp"
        emptyDescription="Thử từ khóa khác hoặc liên hệ Quản trị viên để cấp tài khoản."
      />

      {canAdminister ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Users className="size-4" aria-hidden="true" />
          Bạn là Quản trị viên — mở trang Người dùng tại đây để quản lý tài khoản này.
          <button
            type="button"
            className="cursor-pointer font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-brand"
            onClick={() =>
              void navigate({
                to: '/admin/users',
                search: { search: params.search, page: 1, pageSize: 20 },
              })
            }
          >
            Mở trang quản trị
          </button>
        </p>
      ) : null}

      {query.data ? (
        <Pagination
          page={params.page}
          pageSize={params.pageSize}
          total={query.data.total}
          onPageChange={(page) => onParamsChange({ ...params, page })}
        />
      ) : null}
    </div>
  );
}
