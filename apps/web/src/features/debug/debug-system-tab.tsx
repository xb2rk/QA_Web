import { useQuery } from '@tanstack/react-query';
import { ExternalLink, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { webEnv } from '@/lib/env';
import { cn } from '@/lib/utils';

interface HealthResult {
  ok: boolean;
  status: number;
  state: string;
  durationMs: number;
}

async function checkHealth(path: string): Promise<HealthResult> {
  const startedAt = performance.now();
  try {
    const response = await fetch(path, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    let state = `HTTP ${response.status}`;
    try {
      const body = (await response.json()) as { status?: string };
      if (typeof body.status === 'string') state = body.status;
    } catch {
      // Body không phải JSON: giữ trạng thái theo mã HTTP.
    }
    return {
      ok: response.ok,
      status: response.status,
      state,
      durationMs: Math.round(performance.now() - startedAt),
    };
  } catch {
    return {
      ok: false,
      status: 0,
      state: 'unavailable',
      durationMs: Math.round(performance.now() - startedAt),
    };
  }
}

async function checkOpenApi(): Promise<boolean> {
  try {
    const response = await fetch('/api/v1/openapi.json', { cache: 'no-store' });
    return response.ok;
  } catch {
    return false;
  }
}

function HealthRow({
  label,
  path,
  result,
  loading,
}: {
  label: string;
  path: string;
  result: HealthResult | undefined;
  loading: boolean;
}) {
  const ok = result?.ok === true;
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      <span
        className={cn(
          'size-2.5 shrink-0 rounded-full',
          loading ? 'bg-line' : ok ? 'bg-success' : 'bg-danger',
        )}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <p className="text-sm font-medium text-ink">{label}</p>
          <code className="text-xs text-muted">{path}</code>
        </div>
      </div>
      {loading ? (
        <Skeleton className="h-5 w-24" />
      ) : (
        <div className="flex items-center gap-3 text-right">
          <span className="font-mono text-xs text-muted">
            {result?.status ? `HTTP ${result.status}` : 'no response'} · {result?.durationMs ?? 0}{' '}
            ms
          </span>
          <Badge variant={ok ? 'success' : 'danger'}>{ok ? 'OK' : (result?.state ?? 'Lỗi')}</Badge>
        </div>
      )}
    </div>
  );
}

function MetaRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="shrink-0 text-sm text-muted">{label}</dt>
      <dd className="min-w-0 text-right text-sm text-ink">{value}</dd>
    </div>
  );
}

export function DebugSystemTab() {
  const liveQuery = useQuery({
    queryKey: ['debug', 'health', '/health/live'],
    queryFn: () => checkHealth('/health/live'),
    retry: false,
  });
  const readyQuery = useQuery({
    queryKey: ['debug', 'health', '/health/ready'],
    queryFn: () => checkHealth('/health/ready'),
    retry: false,
  });
  const openApiQuery = useQuery({
    queryKey: ['debug', 'openapi'],
    queryFn: checkOpenApi,
    retry: false,
  });

  const checking = liveQuery.isFetching || readyQuery.isFetching;

  return (
    <div className="space-y-4">
      <section className="rounded-panel border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Sức khỏe dịch vụ</h2>
            <p className="text-xs text-muted">Kiểm tra trực tiếp qua endpoint health.</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void liveQuery.refetch();
              void readyQuery.refetch();
            }}
            loading={checking}
          >
            <RefreshCw aria-hidden="true" />
            Kiểm tra lại
          </Button>
        </div>
        <div className="divide-y divide-line">
          <HealthRow
            label="API sống"
            path="/health/live"
            result={liveQuery.data}
            loading={liveQuery.isPending}
          />
          <HealthRow
            label="Database sẵn sàng"
            path="/health/ready"
            result={readyQuery.data}
            loading={readyQuery.isPending}
          />
        </div>
      </section>

      <section className="rounded-panel border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Build & môi trường</h2>
        </div>
        <dl className="divide-y divide-line px-4">
          <MetaRow
            label="Phiên bản web"
            value={<span className="font-mono">v{__APP_VERSION__}</span>}
          />
          <MetaRow
            label="Chế độ build"
            value={<span className="font-medium">{import.meta.env.MODE}</span>}
          />
          <MetaRow
            label="Môi trường"
            value={
              <Badge variant={import.meta.env.PROD ? 'secondary' : 'warning'}>
                {import.meta.env.PROD ? 'Production' : 'Phát triển'}
              </Badge>
            }
          />
          <MetaRow
            label="API base"
            value={
              <span className="break-all font-mono text-[13px]">{webEnv.VITE_API_BASE_URL}</span>
            }
          />
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="text-sm text-muted">OpenAPI</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {openApiQuery.isPending ? (
                <Skeleton className="h-5 w-20" />
              ) : (
                <Badge variant={openApiQuery.data ? 'success' : 'secondary'}>
                  {openApiQuery.data ? 'Đang bật' : 'Tắt'}
                </Badge>
              )}
              {openApiQuery.data ? (
                <Button asChild variant="outline" size="sm">
                  <a href="/api/v1/openapi.json" target="_blank" rel="noreferrer">
                    <ExternalLink aria-hidden="true" />
                    Mở JSON
                  </a>
                </Button>
              ) : null}
            </div>
          </div>
        </dl>
      </section>
    </div>
  );
}
