import { useQuery } from '@tanstack/react-query';
import { Activity, Database, FolderKanban, ScrollText, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/patterns/error-state';
import { apiBaseUrl } from '@/lib/api/client';
import { ApiRequestError } from '@/lib/auth/session';
import { formatDateTime } from '@/lib/utils';
import { adminUsersQueryOptions, auditQueryOptions } from './api';
import { projectsQueryOptions } from '@/features/projects';

interface HealthProbe {
  label: string;
  path: string;
}

const PROBES: readonly HealthProbe[] = [
  { label: 'Liveness (/health/live)', path: '/health/live' },
  { label: 'Readiness — database (/health/ready)', path: '/health/ready' },
];

async function probeHealth(path: string): Promise<{ ok: boolean; status: number; ms: number }> {
  const started = performance.now();
  const base = apiBaseUrl.replace(/\/api\/v1\/?$/, '');
  const response = await fetch(`${base}${path}`, { cache: 'no-store' });
  return { ok: response.ok, status: response.status, ms: Math.round(performance.now() - started) };
}

export function SystemPage() {
  const usersQuery = useQuery(adminUsersQueryOptions({ page: 1, pageSize: 1 }));
  const projectsQuery = useQuery(
    projectsQueryOptions({ page: 1, pageSize: 1, includeArchived: true }),
  );
  const auditQuery = useQuery(auditQueryOptions({ page: 1, pageSize: 1 }));

  return (
    <div className="space-y-5">
      <p className="max-w-xl text-sm text-muted">
        Tình trạng vận hành của hệ thống trong môi trường hiện tại. Chỉ hiển thị thông tin tổng hợp,
        không chứa dữ liệu nhạy cảm.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="size-4 text-brand" aria-hidden="true" />
              Kiểm tra sức khỏe
            </CardTitle>
            <CardDescription>Kiểm tra tại thời điểm mở trang này.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {PROBES.map((probe) => (
              <HealthRow key={probe.path} probe={probe} />
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="size-4 text-brand" aria-hidden="true" />
              Môi trường triển khai
            </CardTitle>
            <CardDescription>Thông tin build đang phục vụ trang này.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <dt className="text-xs font-medium text-muted">Phiên bản web</dt>
                <dd className="mt-0.5 font-semibold text-ink">v{__APP_VERSION__}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Môi trường build</dt>
                <dd className="mt-0.5 font-semibold text-ink">{import.meta.env.MODE}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Chế độ production</dt>
                <dd className="mt-0.5 font-semibold text-ink">
                  {import.meta.env.PROD ? 'Có' : 'Không'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">API base</dt>
                <dd className="mt-0.5 font-semibold break-all text-ink">{apiBaseUrl}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <CountCard
          icon={Users}
          label="Tài khoản"
          isPending={usersQuery.isPending}
          isError={usersQuery.isError}
          total={usersQuery.data?.total}
          onRetry={() => void usersQuery.refetch()}
        />
        <CountCard
          icon={FolderKanban}
          label="Dự án (kèm lưu trữ)"
          isPending={projectsQuery.isPending}
          isError={projectsQuery.isError}
          total={projectsQuery.data?.total}
          onRetry={() => void projectsQuery.refetch()}
        />
        <CountCard
          icon={ScrollText}
          label="Bản ghi nhật ký"
          isPending={auditQuery.isPending}
          isError={auditQuery.isError}
          total={auditQuery.data?.total}
          onRetry={() => void auditQuery.refetch()}
        />
      </div>

      <p className="text-xs text-muted">Cập nhật lúc {formatDateTime(new Date())}.</p>
    </div>
  );
}

function HealthRow({ probe }: { probe: HealthProbe }) {
  const query = useQuery({
    queryKey: ['admin', 'health', probe.path],
    queryFn: () => probeHealth(probe.path),
    staleTime: 0,
    refetchOnWindowFocus: false,
  });

  return (
    <div className="flex items-center justify-between gap-3 rounded-control border border-line bg-soft px-3 py-2.5">
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-ink">{probe.label}</span>
        <span className="block text-xs text-muted">
          {query.isPending
            ? 'Đang kiểm tra…'
            : query.isError
              ? query.error instanceof ApiRequestError
                ? query.error.message
                : 'Không kiểm tra được'
              : `HTTP ${query.data?.status} · ${query.data?.ms} ms`}
        </span>
      </span>
      {query.isPending ? (
        <Skeleton className="h-6 w-16 shrink-0" />
      ) : query.data?.ok ? (
        <Badge variant="success">Đạt</Badge>
      ) : (
        <Badge variant="danger">Lỗi</Badge>
      )}
    </div>
  );
}

function CountCard({
  icon: Icon,
  label,
  total,
  isPending,
  isError,
  onRetry,
}: {
  icon: typeof Users;
  label: string;
  total: number | undefined;
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted">
          <Icon className="size-4 text-brand" aria-hidden="true" />
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isPending ? (
          <Skeleton className="h-8 w-20" />
        ) : isError || total === undefined ? (
          <ErrorState
            title="Chưa tải được"
            message="Không thể tải số lượng này."
            onRetry={onRetry}
            className="border-0 bg-transparent px-0 py-2"
          />
        ) : (
          <p className="text-2xl font-semibold text-ink">{total}</p>
        )}
      </CardContent>
    </Card>
  );
}
