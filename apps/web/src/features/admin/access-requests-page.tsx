import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Check, X } from 'lucide-react';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { DataTable } from '@/components/patterns/data-table';
import { FilterBar } from '@/components/patterns/filter-bar';
import { FormField } from '@/components/patterns/form-field';
import { Pagination } from '@/components/patterns/pagination';
import type {
  AccessRequestDto,
  AccessRequestListQuery,
  AccessRequestStatus,
  SystemRole,
} from '@aether/contracts';
import { SYSTEM_ROLE_LABELS } from '@/lib/auth/labels';
import { ApiRequestError, sessionQueryKey } from '@/lib/auth/session';
import { formatDateTime, getInitials } from '@/lib/utils';
import { accessRequestsQueryOptions, approveAccessRequest, rejectAccessRequest } from './api';

function mutationMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.message : fallback;
}

const STATUS_FILTERS: readonly { value: AccessRequestStatus | 'all'; label: string }[] = [
  { value: 'pending', label: 'Chờ duyệt' },
  { value: 'approved', label: 'Đã duyệt' },
  { value: 'rejected', label: 'Đã từ chối' },
  { value: 'all', label: 'Mọi trạng thái' },
];

function StatusBadge({ status }: { status: AccessRequestStatus }) {
  if (status === 'pending') return <Badge variant="warning">Chờ duyệt</Badge>;
  if (status === 'approved') return <Badge variant="success">Đã duyệt</Badge>;
  return <Badge variant="danger">Đã từ chối</Badge>;
}

export interface AccessRequestsPageProps {
  params: AccessRequestListQuery;
  onParamsChange: (params: AccessRequestListQuery) => void;
}

export function AccessRequestsPage({ params, onParamsChange }: AccessRequestsPageProps) {
  const queryClient = useQueryClient();
  const [approveTarget, setApproveTarget] = React.useState<AccessRequestDto | null>(null);
  const [approveRole, setApproveRole] = React.useState<SystemRole>('member');
  const [approveError, setApproveError] = React.useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = React.useState<AccessRequestDto | null>(null);
  const [rejectReason, setRejectReason] = React.useState('');
  const [rejectError, setRejectError] = React.useState<string | null>(null);

  const effectiveStatus = params.status ?? 'pending';
  const query = useQuery(accessRequestsQueryOptions({ ...params, status: effectiveStatus }));

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'access-requests'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
  };

  const approveMutation = useMutation({
    mutationFn: (target: AccessRequestDto) =>
      approveAccessRequest(target.id, { systemRole: approveRole }),
    onSuccess: () => {
      setApproveTarget(null);
      setApproveError(null);
      invalidate();
      toast.success('Đã duyệt và cấp tài khoản.');
    },
    onError: (error) => setApproveError(mutationMessage(error, 'Không thể duyệt yêu cầu.')),
  });

  const rejectMutation = useMutation({
    mutationFn: (target: AccessRequestDto) =>
      rejectAccessRequest(target.id, { reason: rejectReason.trim() || null }),
    onSuccess: () => {
      setRejectTarget(null);
      setRejectReason('');
      setRejectError(null);
      invalidate();
      toast.success('Đã từ chối yêu cầu truy cập.');
    },
    onError: (error) => setRejectError(mutationMessage(error, 'Không thể từ chối yêu cầu.')),
  });

  const columns: ColumnDef<AccessRequestDto>[] = [
    {
      id: 'requester',
      header: 'Người yêu cầu',
      cell: ({ row }) => (
        <div className="flex min-w-44 items-center gap-3">
          <Avatar className="size-9 shrink-0">
            <AvatarFallback>{getInitials(row.original.displayName)}</AvatarFallback>
          </Avatar>
          <span className="min-w-0">
            <span className="block truncate font-medium text-ink">{row.original.displayName}</span>
            <span className="block truncate text-xs text-muted">{row.original.email}</span>
          </span>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Trạng thái',
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: 'count',
      header: 'Số lần gửi',
      cell: ({ row }) => <span className="text-muted">{row.original.requestCount}</span>,
    },
    {
      id: 'updatedAt',
      meta: { hideOnMobile: true },
      header: 'Gửi lần cuối',
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-muted">
          {formatDateTime(row.original.updatedAt)}
        </span>
      ),
    },
    {
      id: 'decidedBy',
      meta: { hideOnMobile: true },
      header: 'Người duyệt',
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-muted">
          {row.original.decidedBy ? row.original.decidedBy.displayName : '—'}
        </span>
      ),
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) =>
        row.original.status === 'pending' ? (
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setApproveTarget(row.original);
                setApproveRole('member');
                setApproveError(null);
              }}
            >
              <Check aria-hidden="true" />
              Duyệt
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-danger hover:text-danger"
              onClick={() => {
                setRejectTarget(row.original);
                setRejectReason('');
                setRejectError(null);
              }}
            >
              <X aria-hidden="true" />
              Từ chối
            </Button>
          </div>
        ) : (
          <span className="block text-right text-muted">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <p className="max-w-xl text-sm text-muted">
        Người dùng Google thuộc miền Garena chưa được cấp tài khoản sẽ gửi yêu cầu tại đây. Duyệt
        một yêu cầu sẽ cấp tài khoản tương ứng.
      </p>

      <FilterBar
        activeFilterCount={params.status ? 1 : 0}
        activeFilterChips={
          params.status
            ? [
                {
                  key: 'status',
                  label:
                    STATUS_FILTERS.find((option) => option.value === params.status)?.label ??
                    params.status,
                  onRemove: () => onParamsChange({ ...params, status: undefined, page: 1 }),
                },
              ]
            : []
        }
        onResetFilters={() => onParamsChange({ ...params, status: undefined, page: 1 })}
      >
        <Select
          value={effectiveStatus}
          onValueChange={(value) =>
            onParamsChange({
              ...params,
              status: value === 'all' ? undefined : (value as AccessRequestStatus),
              page: 1,
            })
          }
        >
          <SelectTrigger className="w-full" aria-label="Lọc theo trạng thái yêu cầu">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_FILTERS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterBar>

      <DataTable
        columns={columns}
        data={query.data?.items ?? []}
        getRowId={(entry) => entry.id}
        renderMobileRow={(entry) => (
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <Avatar className="size-10 shrink-0">
                <AvatarFallback>{getInitials(entry.displayName)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-ink">{entry.displayName}</p>
                <p className="truncate text-xs text-muted">{entry.email}</p>
              </div>
              <StatusBadge status={entry.status} />
            </div>
            <p className="text-xs text-muted">
              Gửi {entry.requestCount} lần · lần cuối {formatDateTime(entry.updatedAt)}
              {entry.decidedBy ? ` · ${entry.decidedBy.displayName}` : ''}
            </p>
            {entry.status === 'pending' ? (
              <div className="flex gap-2 pt-1">
                <Button
                  size="sm"
                  className="flex-1"
                  onClick={() => {
                    setApproveTarget(entry);
                    setApproveRole('member');
                    setApproveError(null);
                  }}
                >
                  <Check aria-hidden="true" />
                  Duyệt
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 text-danger hover:text-danger"
                  onClick={() => {
                    setRejectTarget(entry);
                    setRejectReason('');
                    setRejectError(null);
                  }}
                >
                  <X aria-hidden="true" />
                  Từ chối
                </Button>
              </div>
            ) : null}
          </div>
        )}
        isLoading={query.isPending}
        errorMessage={
          query.isError
            ? mutationMessage(query.error, 'Không thể tải danh sách yêu cầu truy cập.')
            : null
        }
        onRetry={() => void query.refetch()}
        emptyTitle="Không có yêu cầu nào ở trạng thái này"
        emptyDescription="Người dùng mới gửi yêu cầu sau khi đăng nhập Google bằng email Garena chưa được cấp."
      />

      {query.data ? (
        <Pagination
          page={params.page}
          pageSize={params.pageSize}
          total={query.data.total}
          onPageChange={(page) => onParamsChange({ ...params, page })}
        />
      ) : null}

      <Dialog
        open={approveTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setApproveTarget(null);
            setApproveError(null);
          }
        }}
      >
        <DialogContent className="p-5 sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Duyệt yêu cầu truy cập</DialogTitle>
            <DialogDescription>
              {approveTarget ? `${approveTarget.displayName} · ${approveTarget.email}` : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4">
            <FormField label="Vai trò hệ thống khi cấp tài khoản" htmlFor="approve-role">
              <Select
                value={approveRole}
                onValueChange={(value) => setApproveRole(value as SystemRole)}
              >
                <SelectTrigger id="approve-role" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(['member', 'qa', 'admin'] as const).map((role) => (
                    <SelectItem key={role} value={role}>
                      {SYSTEM_ROLE_LABELS[role]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            {approveError ? (
              <p role="alert" className="text-sm text-danger">
                {approveError}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                variant="outline"
                disabled={approveMutation.isPending}
                onClick={() => setApproveTarget(null)}
              >
                Hủy
              </Button>
              <Button
                loading={approveMutation.isPending}
                onClick={() => approveTarget && approveMutation.mutate(approveTarget)}
              >
                Duyệt và cấp tài khoản
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={rejectTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRejectTarget(null);
            setRejectError(null);
          }
        }}
      >
        <DialogContent className="p-5 sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Từ chối yêu cầu truy cập</DialogTitle>
            <DialogDescription>
              {rejectTarget ? `${rejectTarget.displayName} · ${rejectTarget.email}` : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4">
            <FormField
              label="Lý do (tùy chọn)"
              htmlFor="reject-reason"
              hint="Được ghi vào nhật ký kiểm toán."
            >
              <Textarea
                id="reject-reason"
                rows={3}
                maxLength={200}
                value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)}
                placeholder="Ví dụ: Chưa đúng đối tượng được cấp tài khoản"
              />
            </FormField>
            {rejectError ? (
              <p role="alert" className="text-sm text-danger">
                {rejectError}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                variant="outline"
                disabled={rejectMutation.isPending}
                onClick={() => setRejectTarget(null)}
              >
                Hủy
              </Button>
              <Button
                variant="destructive"
                loading={rejectMutation.isPending}
                onClick={() => rejectTarget && rejectMutation.mutate(rejectTarget)}
              >
                Từ chối yêu cầu
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
