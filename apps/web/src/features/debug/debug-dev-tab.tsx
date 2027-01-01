import type { SystemRole } from '@aether/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { LogIn, LogOut } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { apiClient } from '@/lib/api/client';
import { SYSTEM_ROLE_LABELS } from '@/lib/auth/labels';
import { getApiErrorMessage, sessionQueryKey, useAuthConfig, useSession } from '@/lib/auth/session';
import { useLogout } from '@/lib/auth/use-logout';
import { getInitials } from '@/lib/utils';

interface SeedAccount {
  email: string;
  displayName: string;
  systemRole: SystemRole;
}

const SEED_ACCOUNTS: readonly SeedAccount[] = [
  { email: 'admin@garena.vn', displayName: 'Quản trị Aether', systemRole: 'admin' },
  { email: 'qa@garena.vn', displayName: 'QA Aether', systemRole: 'qa' },
  { email: 'member@garena.vn', displayName: 'Thành viên Aether', systemRole: 'member' },
  { email: 'viewer@garena.vn', displayName: 'Người xem Aether', systemRole: 'member' },
];

export function DebugDevTab() {
  const { me } = useSession();
  const { config, isLoading: configLoading } = useAuthConfig();
  const { logout, loggingOut } = useLogout();
  const queryClient = useQueryClient();
  const router = useRouter();
  const [switchingEmail, setSwitchingEmail] = useState<string | null>(null);

  if (!me) {
    return null;
  }

  async function switchAccount(account: SeedAccount) {
    if (switchingEmail) return;
    setSwitchingEmail(account.email);
    try {
      const result = await apiClient.POST('/debug/auth/login', {
        body: { email: account.email },
      });
      if (!result.response.ok) {
        toast.error(
          getApiErrorMessage(result.error, 'Không thể đăng nhập bằng tài khoản phát triển này.'),
        );
        return;
      }
      await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
      await router.invalidate();
      toast.success(`Đã chuyển sang ${account.email}.`);
    } catch {
      toast.error('Không thể kết nối máy chủ. Vui lòng thử lại.');
    } finally {
      setSwitchingEmail(null);
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-panel border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Phiên hiện tại</h2>
          <Button variant="outline" size="sm" onClick={() => void logout()} loading={loggingOut}>
            <LogOut aria-hidden="true" />
            Đăng xuất
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <Avatar className="size-9">
            <AvatarFallback>{getInitials(me.user.displayName)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{me.user.displayName}</p>
            <p className="truncate text-xs text-muted">{me.user.email}</p>
          </div>
          <Badge>{SYSTEM_ROLE_LABELS[me.user.systemRole]}</Badge>
        </div>
      </section>

      <section className="rounded-panel border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Đổi tài khoản seed</h2>
          <p className="text-xs text-muted">
            Chuyển nhanh giữa các tài khoản local/test đã provision.
          </p>
        </div>
        <div className="p-2">
          {configLoading ? (
            <div className="space-y-2 p-2">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : config?.devLoginEnabled ? (
            <ul className="divide-y divide-line">
              {SEED_ACCOUNTS.map((account) => {
                const isCurrent = me.user.email === account.email;
                const switching = switchingEmail === account.email;
                return (
                  <li
                    key={account.email}
                    className="flex flex-wrap items-center justify-between gap-3 px-2 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar className="size-8">
                        <AvatarFallback>{getInitials(account.displayName)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">
                          {account.displayName}
                        </p>
                        <p className="truncate text-xs text-muted">{account.email}</p>
                      </div>
                      <Badge variant="secondary" className="hidden sm:inline-flex">
                        {SYSTEM_ROLE_LABELS[account.systemRole]}
                      </Badge>
                    </div>
                    {isCurrent ? (
                      <Badge variant="success">Đang dùng</Badge>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void switchAccount(account)}
                        loading={switching}
                        disabled={switchingEmail !== null}
                      >
                        <LogIn aria-hidden="true" />
                        Đăng nhập
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-2 py-3 text-sm leading-relaxed text-muted">
              Đăng nhập dev đang tắt (cần <code>DEV_AUTH_ENABLED=true</code>,{' '}
              <code>DEBUG_TOOLS_ENABLED=true</code> và không phải production).
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
