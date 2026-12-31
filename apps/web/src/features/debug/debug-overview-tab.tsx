import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { SYSTEM_ROLE_LABELS, USER_STATUS_LABELS, groupCapabilities } from '@/lib/auth/labels';
import { useAuthConfig, useSession } from '@/lib/auth/session';

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="shrink-0 text-sm text-muted">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-medium text-ink">{value}</dd>
    </div>
  );
}

export function DebugOverviewTab() {
  const { me } = useSession();
  const { config, isLoading: configLoading } = useAuthConfig();

  if (!me) {
    return null;
  }

  const permissionGroups = groupCapabilities(me.permissions);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <section className="rounded-panel border border-line bg-surface">
          <div className="border-b border-line px-4 py-3">
            <h2 className="text-sm font-semibold text-ink">Phiên hiện tại</h2>
          </div>
          <dl className="divide-y divide-line px-4">
            <InfoRow label="Tên" value={me.user.displayName} />
            <InfoRow
              label="Email"
              value={<span className="break-all font-mono text-[13px]">{me.user.email}</span>}
            />
            <InfoRow
              label="Vai trò"
              value={<Badge>{SYSTEM_ROLE_LABELS[me.user.systemRole]}</Badge>}
            />
            <InfoRow
              label="Trạng thái"
              value={
                <Badge variant={me.user.status === 'active' ? 'success' : 'secondary'}>
                  {USER_STATUS_LABELS[me.user.status]}
                </Badge>
              }
            />
            <InfoRow label="Quyền" value={`${me.permissions.length} quyền`} />
          </dl>
        </section>

        <section className="rounded-panel border border-line bg-surface">
          <div className="border-b border-line px-4 py-3">
            <h2 className="text-sm font-semibold text-ink">Cấu hình xác thực</h2>
          </div>
          <div className="space-y-0 divide-y divide-line px-4">
            {configLoading ? (
              <div className="space-y-3 py-4">
                <Skeleton className="h-5 w-full" />
                <Skeleton className="h-5 w-2/3" />
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-ink">Google OIDC</p>
                    <p className="text-xs text-muted">Đăng nhập Google Workspace @garena.vn</p>
                  </div>
                  <Badge variant={config?.googleLoginEnabled ? 'success' : 'secondary'}>
                    {config?.googleLoginEnabled ? 'Bật' : 'Tắt'}
                  </Badge>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-ink">Đăng nhập dev</p>
                    <p className="text-xs text-muted">Chỉ dùng local/test, bị chặn ở production</p>
                  </div>
                  <Badge variant={config?.devLoginEnabled ? 'warning' : 'secondary'}>
                    {config?.devLoginEnabled ? 'Bật' : 'Tắt'}
                  </Badge>
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      <section className="rounded-panel border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Quyền hiệu lực</h2>
            <p className="text-xs text-muted">Từ phiên `/api/v1/me`, nhóm theo phân hệ.</p>
          </div>
          <Badge variant="secondary">{me.permissions.length}</Badge>
        </div>
        <div className="p-4">
          {permissionGroups.length === 0 ? (
            <p className="text-sm text-muted">Tài khoản chưa có quyền nào.</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {permissionGroups.map((group) => (
                <div key={group.label} className="min-w-0">
                  <p className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">
                    {group.label}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {group.items.map((permission) => (
                      <span
                        key={permission}
                        className="inline-flex rounded-md border border-line bg-soft px-2 py-0.5 font-mono text-[11px] text-body"
                      >
                        {permission}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
