import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ScrollText } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DataTable } from '@/components/patterns/data-table';
import { FilterBar } from '@/components/patterns/filter-bar';
import { Pagination } from '@/components/patterns/pagination';
import {
  auditActionSchema,
  type AuditAction,
  type AuditListQuery,
  type AuditLogEntry,
} from '@aether/contracts';
import { ApiRequestError } from '@/lib/auth/session';
import { formatDateTime } from '@/lib/utils';
import { adminUsersQueryOptions, auditQueryOptions } from './api';

const ACTION_LABELS: Record<
  AuditAction | 'auth.login_succeeded' | 'auth.login_failed' | 'auth.logout',
  string
> = {
  'auth.login_succeeded': 'Đăng nhập',
  'auth.login_failed': 'Đăng nhập thất bại',
  'auth.logout': 'Đăng xuất',
  'user.provisioned': 'Cấp tài khoản',
  'user.updated': 'Cập nhật tài khoản',
  'user.system_role_changed': 'Đổi vai trò hệ thống',
  'user.locked': 'Khóa tài khoản',
  'user.unlocked': 'Mở khóa tài khoản',
  'user.profile_updated': 'Đổi tên hiển thị',
  'user.access_requested': 'Gửi yêu cầu truy cập',
  'user.access_request_approved': 'Duyệt yêu cầu truy cập',
  'user.access_request_rejected': 'Từ chối yêu cầu truy cập',
  'project.created': 'Tạo dự án',
  'project.updated': 'Sửa dự án',
  'project.archived': 'Lưu trữ dự án',
  'project.restored': 'Khôi phục dự án',
  'project_link.created': 'Thêm liên kết',
  'project_link.updated': 'Sửa liên kết',
  'project_link.deleted': 'Xóa liên kết',
  'project_member.added': 'Thêm thành viên',
  'project_member.role_changed': 'Đổi vai trò thành viên',
  'project_member.removed': 'Gỡ thành viên',
  'project_member_grant.granted': 'Cấp quyền xem lịch',
  'project_member_grant.revoked': 'Thu hồi quyền xem lịch',
  'project.pic_changed': 'Đổi PIC dự án',
  'project.qa_positions_changed': 'Đổi QA phụ trách',
  'request.created': 'Tạo yêu cầu',
  'request.updated': 'Sửa yêu cầu',
  'request.accepted': 'Tiếp nhận yêu cầu',
  'request.completed': 'Hoàn tất yêu cầu',
  'request.cancelled': 'Hủy yêu cầu',
  'qa_session.created': 'Tạo phiên QA',
  'qa_session.updated': 'Cập nhật phiên QA',
  'qa_session.completed': 'Hoàn tất phiên QA',
  'qa_session.cancelled': 'Hủy phiên QA',
  'server_run.created': 'Tạo lượt Server',
  'server_run.placed': 'Xếp lượt Server vào lịch',
  'server_run.rescheduled': 'Đổi lịch lượt Server',
  'server_run.unplaced': 'Lượt Server mất chỗ trong lịch',
  'server_run.reordered': 'Đổi thứ tự hàng đợi Server',
  'server_run.started': 'Bắt đầu lượt Server',
  'server_run.blocked': 'Tạm dừng lượt Server',
  'server_run.requeued': 'Đưa lượt Server lại hàng đợi',
  'server_run.completed': 'Hoàn tất lượt Server',
  'server_run.cancelled': 'Hủy lượt Server',
  'evidence.uploaded': 'Tải bằng chứng lượt Server',
};

export interface AuditPageProps {
  params: AuditListQuery;
  onParamsChange: (params: AuditListQuery) => void;
}

const ALL_ACTORS = '__all_actors__';
const ALL_ACTIONS = '__all_actions__';
const ALL_TARGET_TYPES = '__all_target_types__';

const TARGET_TYPE_LABELS: Record<string, string> = {
  user: 'Tài khoản',
  project: 'Dự án',
  project_link: 'Liên kết dự án',
  project_member: 'Thành viên dự án',
  session: 'Phiên đăng nhập',
  auth: 'Xác thực',
};

export function AuditPage({ params, onParamsChange }: AuditPageProps) {
  const [viewing, setViewing] = React.useState<AuditLogEntry | null>(null);

  const actorsQuery = useQuery(adminUsersQueryOptions({ page: 1, pageSize: 100 }));
  const query = useQuery(auditQueryOptions(params));

  const columns = React.useMemo<ColumnDef<AuditLogEntry>[]>(
    () => [
      {
        id: 'createdAt',
        header: 'Thời gian',
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted">
            {formatDateTime(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'actor',
        header: 'Người thực hiện',
        cell: ({ row }) =>
          row.original.actor ? (
            <span className="min-w-36">
              <span className="block font-medium text-ink">{row.original.actor.displayName}</span>
              <span className="block text-xs text-muted">{row.original.actor.email}</span>
            </span>
          ) : (
            <span className="text-muted">Hệ thống</span>
          ),
      },
      {
        id: 'action',
        header: 'Hành động',
        cell: ({ row }) => {
          const action = row.original.action as AuditAction;
          return (
            <span className="font-medium text-ink">
              {ACTION_LABELS[action] ?? row.original.action}
            </span>
          );
        },
      },
      {
        id: 'target',
        header: 'Đối tượng',
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted">
            {row.original.targetType} · {row.original.targetId.slice(0, 8)}…
          </span>
        ),
      },
      {
        id: 'detail',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={() => setViewing(row.original)}>
              Chi tiết
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-5">
      <p className="max-w-xl text-sm text-muted">
        Mọi thao tác quản trị và thay đổi dự án đều được ghi lại tại đây.
      </p>

      <FilterBar
        activeFilterCount={
          (params.actorUserId ? 1 : 0) +
          (params.action ? 1 : 0) +
          (params.targetType ? 1 : 0) +
          (params.from || params.to ? 1 : 0)
        }
        activeFilterChips={[
          ...(params.actorUserId
            ? [
                {
                  key: 'actor',
                  label:
                    (actorsQuery.data?.items ?? []).find((user) => user.id === params.actorUserId)
                      ?.displayName ?? 'Người thực hiện đã chọn',
                  onRemove: () => onParamsChange({ ...params, actorUserId: undefined, page: 1 }),
                },
              ]
            : []),
          ...(params.action
            ? [
                {
                  key: 'action',
                  label: ACTION_LABELS[params.action] ?? params.action,
                  onRemove: () => onParamsChange({ ...params, action: undefined, page: 1 }),
                },
              ]
            : []),
          ...(params.targetType
            ? [
                {
                  key: 'targetType',
                  label: TARGET_TYPE_LABELS[params.targetType] ?? params.targetType,
                  onRemove: () => onParamsChange({ ...params, targetType: undefined, page: 1 }),
                },
              ]
            : []),
          ...(params.from || params.to
            ? [
                {
                  key: 'period',
                  label: [
                    params.from ? `Từ ${formatDateTime(params.from)}` : null,
                    params.to ? `Đến ${formatDateTime(params.to)}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · '),
                  onRemove: () =>
                    onParamsChange({ ...params, from: undefined, to: undefined, page: 1 }),
                },
              ]
            : []),
        ]}
        onResetFilters={() =>
          onParamsChange({
            ...params,
            actorUserId: undefined,
            action: undefined,
            targetType: undefined,
            from: undefined,
            to: undefined,
            page: 1,
          })
        }
      >
        <Select
          value={params.actorUserId ?? ALL_ACTORS}
          onValueChange={(value) =>
            onParamsChange({
              ...params,
              actorUserId: value === ALL_ACTORS ? undefined : value,
              page: 1,
            })
          }
        >
          <SelectTrigger className="w-full" aria-label="Lọc theo người thực hiện">
            <SelectValue placeholder="Mọi người thực hiện" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_ACTORS}>Mọi người thực hiện</SelectItem>
            {(actorsQuery.data?.items ?? []).map((user) => (
              <SelectItem key={user.id} value={user.id}>
                {user.displayName} · {user.email}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={params.action ?? ALL_ACTIONS}
          onValueChange={(value) =>
            onParamsChange({
              ...params,
              action: value === ALL_ACTIONS ? undefined : auditActionSchema.parse(value),
              page: 1,
            })
          }
        >
          <SelectTrigger className="w-full" aria-label="Lọc theo hành động">
            <SelectValue placeholder="Mọi hành động" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_ACTIONS}>Mọi hành động</SelectItem>
            {auditActionSchema.options.map((action) => (
              <SelectItem key={action} value={action}>
                {ACTION_LABELS[action]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={params.targetType ?? ALL_TARGET_TYPES}
          onValueChange={(value) =>
            onParamsChange({
              ...params,
              targetType: value === ALL_TARGET_TYPES ? undefined : value,
              page: 1,
            })
          }
        >
          <SelectTrigger className="w-full" aria-label="Lọc theo loại đối tượng">
            <SelectValue placeholder="Mọi loại đối tượng" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_TARGET_TYPES}>Mọi loại đối tượng</SelectItem>
            {Object.entries(TARGET_TYPE_LABELS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <label className="flex min-w-0 flex-col gap-1 text-sm text-muted">
          Từ
          <Input
            type="datetime-local"
            className="w-full"
            value={params.from ? params.from.slice(0, 16) : ''}
            onChange={(event) =>
              onParamsChange({
                ...params,
                from: event.target.value ? new Date(event.target.value).toISOString() : undefined,
                page: 1,
              })
            }
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm text-muted">
          Đến
          <Input
            type="datetime-local"
            className="w-full"
            value={params.to ? params.to.slice(0, 16) : ''}
            onChange={(event) =>
              onParamsChange({
                ...params,
                to: event.target.value ? new Date(event.target.value).toISOString() : undefined,
                page: 1,
              })
            }
          />
        </label>
      </FilterBar>

      <DataTable
        columns={columns}
        data={query.data?.items ?? []}
        getRowId={(entry) => entry.id}
        renderMobileRow={(entry) => (
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-ink">
                {ACTION_LABELS[entry.action as AuditAction] ?? entry.action}
              </p>
              <p className="mt-0.5 text-xs text-muted">
                {entry.actor ? `${entry.actor.displayName} · ${entry.actor.email}` : 'Hệ thống'}
              </p>
              <p className="mt-0.5 text-xs break-all text-muted">
                {entry.targetType} · {entry.targetId}
              </p>
              <p className="mt-0.5 text-xs text-muted">{formatDateTime(entry.createdAt)}</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={() => setViewing(entry)}
            >
              Chi tiết
            </Button>
          </div>
        )}
        isLoading={query.isPending}
        errorMessage={
          query.isError
            ? query.error instanceof ApiRequestError
              ? query.error.message
              : 'Không thể tải nhật ký kiểm toán.'
            : null
        }
        onRetry={() => void query.refetch()}
        emptyTitle="Chưa có bản ghi phù hợp"
        emptyDescription="Thử nới bộ lọc thời gian hoặc chọn hành động khác."
      />

      {query.data ? (
        <Pagination
          page={params.page}
          pageSize={params.pageSize}
          total={query.data.total}
          onPageChange={(page) => onParamsChange({ ...params, page })}
        />
      ) : null}

      <Dialog open={viewing !== null} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="p-5 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ScrollText className="size-5 text-brand" aria-hidden="true" />
              Chi tiết nhật ký
            </DialogTitle>
            <DialogDescription>
              {viewing
                ? `${ACTION_LABELS[viewing.action as AuditAction] ?? viewing.action} · ${formatDateTime(viewing.createdAt)}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          {viewing ? (
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-xs font-medium text-muted">Người thực hiện</dt>
                <dd className="mt-0.5 text-ink">
                  {viewing.actor
                    ? `${viewing.actor.displayName} (${viewing.actor.email})`
                    : 'Hệ thống'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Đối tượng</dt>
                <dd className="mt-0.5 font-mono text-meta break-all text-body">
                  {viewing.targetType} / {viewing.targetId}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Mã yêu cầu</dt>
                <dd className="mt-0.5 font-mono text-meta break-all text-body">
                  {viewing.requestId ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Dữ liệu kèm theo</dt>
                <dd>
                  <pre className="mt-1 max-h-56 overflow-auto rounded-control border border-line bg-soft p-3 text-meta break-words whitespace-pre-wrap text-body">
                    {viewing.metadata
                      ? JSON.stringify(viewing.metadata, null, 2)
                      : 'Không có thêm dữ liệu.'}
                  </pre>
                </dd>
              </div>
            </dl>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
