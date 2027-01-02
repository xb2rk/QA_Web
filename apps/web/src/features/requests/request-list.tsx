import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type {
  RequestListItem,
  RequestPriority,
  RequestSort,
  RequestStatus,
} from '@aether/contracts';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '@/components/patterns/data-table';
import { ErrorState } from '@/components/patterns/error-state';
import { FilterBar, type FilterChip } from '@/components/patterns/filter-bar';
import { PageHeader } from '@/components/patterns/page-header';
import { Pagination } from '@/components/patterns/pagination';
import { SearchInput } from '@/components/patterns/search-input';
import {
  RequestKindBadge,
  RequestPriorityBadge,
  RequestStatusBadge,
} from '@/components/patterns/status-badge';
import { projectsQueryOptions } from '@/features/projects';
import { REQUEST_PRIORITY_LABELS, REQUEST_STATUS_LABELS } from '@/lib/auth/labels';
import { ApiRequestError, useSession } from '@/lib/auth/session';
import { formatDateTime, getInitials } from '@/lib/utils';
import { canCreateRequest } from './request-actions-model';
import { requestsQueryOptions, type RequestListScope } from './api';
import { formatRelativeTimeVI } from './format';
import {
  buildKindTabs,
  getActiveFilterKeys,
  type RequestFilterKey,
  type RequestListParams,
} from './request-list-model';

export interface RequestListProps {
  scope: RequestListScope;
  params: RequestListParams;
  onParamsChange: (params: RequestListParams) => void;
}

const SORT_LABELS: Record<RequestSort, string> = {
  priority: 'Ưu tiên cao trước',
  oldest: 'Chờ lâu nhất trước',
  newest: 'Mới nhất trước',
  updated: 'Vừa cập nhật trước',
};

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.message : fallback;
}

export function RequestList({ scope, params, onParamsChange }: RequestListProps) {
  const { me } = useSession();
  const isGlobal = scope.type === 'global';
  const query = useQuery(requestsQueryOptions(scope, params));
  const projectsQuery = useQuery({
    ...projectsQueryOptions({
      page: 1,
      pageSize: 100,
      includeArchived: me?.user.systemRole === 'admin',
    }),
    enabled: isGlobal,
  });

  const update = (partial: Partial<RequestListParams>) =>
    onParamsChange({ ...params, ...partial, page: 1 });

  const activeKeys = getActiveFilterKeys(params, { includeProjectFilter: isGlobal });
  const hasActiveFilters = activeKeys.length > 0;
  const isFiltered = Boolean(params.q || params.kind || hasActiveFilters);

  const resetFilters = () =>
    onParamsChange({
      ...params,
      status: undefined,
      priority: undefined,
      projectId: undefined,
      mine: false,
      openOnly: true,
      sort: 'priority',
      page: 1,
    });

  const chipLabel = (key: RequestFilterKey): string => {
    switch (key) {
      case 'status':
        return REQUEST_STATUS_LABELS[params.status!];
      case 'priority':
        return REQUEST_PRIORITY_LABELS[params.priority!];
      case 'project': {
        const project = projectsQuery.data?.items.find((item) => item.id === params.projectId);
        return project ? `${project.code} — ${project.name}` : 'Đã chọn dự án';
      }
      case 'mine':
        return 'Của tôi';
      case 'openOnly':
        return 'Mọi trạng thái';
      case 'sort':
        return SORT_LABELS[params.sort];
    }
  };

  const chips: FilterChip[] = activeKeys.map((key) => ({
    key,
    label: chipLabel(key),
    onRemove: () => {
      switch (key) {
        case 'status':
          update({ status: undefined, openOnly: true });
          break;
        case 'priority':
          update({ priority: undefined });
          break;
        case 'project':
          update({ projectId: undefined });
          break;
        case 'mine':
          update({ mine: false });
          break;
        case 'openOnly':
          update({ openOnly: true });
          break;
        case 'sort':
          update({ sort: 'priority' });
          break;
      }
    },
  }));

  const statusValue = params.status ?? (params.openOnly ? 'open' : 'all');

  const canCreate = canCreateRequest(me, scope);
  const createLink = isGlobal ? (
    <Link to="/requests/new" className={buttonVariants()}>
      <Plus aria-hidden="true" />
      Tạo yêu cầu
    </Link>
  ) : (
    <Link
      to="/projects/$projectId/requests/new"
      params={{ projectId: scope.type === 'project' ? scope.projectId : '' }}
      className={buttonVariants()}
    >
      <Plus aria-hidden="true" />
      Tạo yêu cầu
    </Link>
  );

  const titleCell = (row: RequestListItem) => (
    <Link
      to="/requests/$requestId"
      params={{ requestId: row.id }}
      search={{ from: isGlobal ? 'global' : 'project' }}
      className="line-clamp-2 font-medium break-words text-ink hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
    >
      {row.title}
    </Link>
  );

  const columns: ColumnDef<RequestListItem>[] = [
    {
      id: 'title',
      header: 'Tiêu đề',
      cell: ({ row }) => (
        <div className="min-w-48">
          {titleCell(row.original)}
          <div className="mt-1 text-xs text-muted">
            {row.original.kind === 'server'
              ? `${row.original.mode === 'test' ? 'Test' : 'Draft'} · ${row.original.durationMinutes ?? 0} phút`
              : row.original.estimatedMinutes
                ? `Ước lượng ${row.original.estimatedMinutes} phút`
                : 'Chưa ước lượng thời gian'}
          </div>
        </div>
      ),
    },
    ...(isGlobal
      ? [
          {
            id: 'project',
            header: 'Dự án',
            meta: { hideOnTablet: true },
            cell: ({ row }: { row: { original: RequestListItem } }) => (
              <div className="min-w-28">
                <div className="font-medium text-body">{row.original.project.code}</div>
                <div className="truncate text-xs text-muted">{row.original.project.name}</div>
              </div>
            ),
          } satisfies ColumnDef<RequestListItem>,
        ]
      : []),
    {
      id: 'kind',
      header: 'Loại',
      meta: { hideOnMobile: true },
      cell: ({ row }) => <RequestKindBadge kind={row.original.kind} />,
    },
    {
      id: 'priority',
      header: 'Ưu tiên',
      cell: ({ row }) => <RequestPriorityBadge priority={row.original.priority} />,
    },
    {
      id: 'status',
      header: 'Trạng thái',
      cell: ({ row }) => <RequestStatusBadge status={row.original.status} />,
    },
    {
      id: 'requester',
      header: 'Người tạo',
      meta: { hideOnTablet: true },
      cell: ({ row }) => (
        <div className="flex min-w-32 items-center gap-2">
          <Avatar className="size-6 shrink-0">
            <AvatarFallback className="text-xs">
              {getInitials(row.original.requester.displayName)}
            </AvatarFallback>
          </Avatar>
          <span className="truncate text-body">{row.original.requester.displayName}</span>
        </div>
      ),
    },
    {
      id: 'created',
      header: 'Ngày tạo',
      meta: { hideOnMobile: true },
      cell: ({ row }) => (
        <time dateTime={row.original.createdAt} title={formatDateTime(row.original.createdAt)}>
          {formatRelativeTimeVI(row.original.createdAt)}
        </time>
      ),
    },
  ];

  const renderMobileRow = (row: RequestListItem) => (
    <div className="space-y-2">
      {titleCell(row)}
      <div className="flex flex-wrap items-center gap-1.5">
        <RequestKindBadge kind={row.kind} />
        <RequestPriorityBadge priority={row.priority} />
        <RequestStatusBadge status={row.status} />
      </div>
      {isGlobal ? (
        <div className="text-sm text-body">
          <span className="font-medium">{row.project.code}</span>{' '}
          <span className="text-muted">{row.project.name}</span>
        </div>
      ) : null}
      <div className="flex items-center gap-2 text-xs text-muted">
        <Avatar className="size-5">
          <AvatarFallback className="text-[10px]">
            {getInitials(row.requester.displayName)}
          </AvatarFallback>
        </Avatar>
        <span>{row.requester.displayName}</span>
        <span aria-hidden="true">·</span>
        <time dateTime={row.createdAt} title={formatDateTime(row.createdAt)}>
          {formatRelativeTimeVI(row.createdAt)}
        </time>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {isGlobal ? (
        <PageHeader
          title="Yêu cầu QA"
          description="Yêu cầu của mọi dự án bạn được phép xem, sắp theo mức ưu tiên."
          actions={canCreate ? createLink : undefined}
        />
      ) : canCreate ? (
        <div className="flex justify-end">{createLink}</div>
      ) : null}

      <Tabs
        value={params.kind ?? 'all'}
        onValueChange={(value) =>
          update({ kind: value === 'all' ? undefined : (value as RequestListItem['kind']) })
        }
      >
        <TabsList aria-label="Loại yêu cầu">
          {buildKindTabs(query.data?.facets).map((tab) => (
            <TabsTrigger key={tab.key} value={tab.key}>
              {tab.label}
              <span className="text-xs text-muted">{query.data ? tab.count : '—'}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <FilterBar
        search={
          <SearchInput
            value={params.q ?? ''}
            placeholder={isGlobal ? 'Tìm tiêu đề, dự án…' : 'Tìm theo tiêu đề…'}
            className="w-full sm:w-80"
            onSearch={(q) => onParamsChange({ ...params, q: q || undefined, page: 1 })}
          />
        }
        activeFilterCount={activeKeys.length}
        activeFilterChips={chips}
        onResetFilters={resetFilters}
      >
        <div className="space-y-3">
          <Select
            value={statusValue}
            onValueChange={(value) => {
              if (value === 'open') update({ status: undefined, openOnly: true });
              else if (value === 'all') update({ status: undefined, openOnly: false });
              else update({ status: value as RequestStatus, openOnly: false });
            }}
          >
            <SelectTrigger className="w-full" aria-label="Trạng thái yêu cầu">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="open">Đang mở</SelectItem>
              <SelectItem value="all">Mọi trạng thái</SelectItem>
              {(Object.keys(REQUEST_STATUS_LABELS) as RequestStatus[]).map((status) => (
                <SelectItem key={status} value={status}>
                  {REQUEST_STATUS_LABELS[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={params.priority ?? 'all'}
            onValueChange={(value) =>
              update({ priority: value === 'all' ? undefined : (value as RequestPriority) })
            }
          >
            <SelectTrigger className="w-full" aria-label="Mức ưu tiên">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Mọi mức ưu tiên</SelectItem>
              {(Object.keys(REQUEST_PRIORITY_LABELS) as RequestPriority[]).map((priority) => (
                <SelectItem key={priority} value={priority}>
                  {REQUEST_PRIORITY_LABELS[priority]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {isGlobal ? (
            <Select
              value={params.projectId ?? 'all'}
              onValueChange={(value) => update({ projectId: value === 'all' ? undefined : value })}
            >
              <SelectTrigger className="w-full" aria-label="Dự án">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tất cả dự án</SelectItem>
                {(projectsQuery.data?.items ?? []).map((project) => (
                  <SelectItem key={project.id} value={project.id}>
                    {project.code} — {project.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}

          <Select
            value={params.mine ? 'mine' : 'all'}
            onValueChange={(value) => update({ mine: value === 'mine' })}
          >
            <SelectTrigger className="w-full" aria-label="Phạm vi người tạo">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Mọi người tạo</SelectItem>
              <SelectItem value="mine">Của tôi</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={params.sort}
            onValueChange={(value) => update({ sort: value as RequestSort })}
          >
            <SelectTrigger className="w-full" aria-label="Sắp xếp">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(SORT_LABELS) as RequestSort[]).map((sort) => (
                <SelectItem key={sort} value={sort}>
                  {SORT_LABELS[sort]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </FilterBar>

      {query.isError && !query.data ? (
        <ErrorState
          title="Không thể tải danh sách yêu cầu"
          message={errorMessage(query.error, 'Không thể tải danh sách yêu cầu.')}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <div className="space-y-4">
          <DataTable
            columns={columns}
            data={query.data?.items ?? []}
            getRowId={(row) => row.id}
            renderMobileRow={renderMobileRow}
            isLoading={query.isPending}
            emptyTitle={isFiltered ? 'Không có yêu cầu nào khớp bộ lọc' : 'Chưa có yêu cầu nào'}
            emptyDescription={
              isFiltered
                ? 'Thử từ khóa khác hoặc xóa bớt bộ lọc đang áp.'
                : isGlobal
                  ? 'Chưa có yêu cầu nào trong các dự án bạn được phép xem.'
                  : 'Dự án này chưa có yêu cầu nào.'
            }
            emptyAction={
              isFiltered ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    onParamsChange({
                      ...params,
                      q: undefined,
                      kind: undefined,
                      status: undefined,
                      priority: undefined,
                      projectId: undefined,
                      mine: false,
                      openOnly: true,
                      sort: 'priority',
                      page: 1,
                    })
                  }
                >
                  Xóa tìm kiếm và bộ lọc
                </Button>
              ) : canCreate ? (
                createLink
              ) : undefined
            }
          />
          {query.data && query.data.total > 0 ? (
            <Pagination
              page={params.page}
              pageSize={params.pageSize}
              total={query.data.total}
              onPageChange={(page) => onParamsChange({ ...params, page })}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
