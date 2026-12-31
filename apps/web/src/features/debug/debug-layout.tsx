import { Link, Outlet, useLocation } from '@tanstack/react-router';
import { Activity, LayoutDashboard, UserCog, Blocks, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DebugTabLink {
  id: 'overview' | 'system' | 'dev' | 'ui-kit';
  label: string;
  icon: LucideIcon;
  to: '/debug' | '/debug/ui-kit';
  search?: { tab: 'system' | 'dev' };
}

const DEBUG_TABS: readonly DebugTabLink[] = [
  { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard, to: '/debug' },
  { id: 'system', label: 'Hệ thống', icon: Activity, to: '/debug', search: { tab: 'system' } },
  { id: 'dev', label: 'Tài khoản dev', icon: UserCog, to: '/debug', search: { tab: 'dev' } },
  { id: 'ui-kit', label: 'UI Kit', icon: Blocks, to: '/debug/ui-kit' },
];

export function DebugLayout() {
  const location = useLocation();
  const tabParam = new URLSearchParams(location.searchStr).get('tab');
  const isUiKit = location.pathname.startsWith('/debug/ui-kit');
  const activeTab: DebugTabLink['id'] = isUiKit
    ? 'ui-kit'
    : tabParam === 'system'
      ? 'system'
      : tabParam === 'dev'
        ? 'dev'
        : 'overview';

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] text-debug-strong/80 uppercase">
            Phát triển
          </p>
          <h1 className="mt-1 text-[28px] leading-tight font-semibold tracking-[-0.02em] text-ink sm:text-3xl">
            Debug
          </h1>
        </div>
        <nav aria-label="Mục Debug" className="flex flex-wrap gap-1">
          {DEBUG_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const linkClass = cn(
              'inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-control px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-10',
              active
                ? 'bg-debug-soft text-debug-strong'
                : 'text-muted hover:bg-hover hover:text-ink',
            );
            const content = (
              <>
                <Icon
                  className={cn('size-4', active ? 'text-debug-strong' : 'text-muted')}
                  aria-hidden="true"
                />
                {tab.label}
              </>
            );

            if (tab.id === 'ui-kit') {
              return (
                <Link
                  key={tab.id}
                  to="/debug/ui-kit"
                  aria-current={active ? 'page' : undefined}
                  className={linkClass}
                >
                  {content}
                </Link>
              );
            }

            return (
              <Link
                key={tab.id}
                to="/debug"
                search={tab.search ?? {}}
                aria-current={active ? 'page' : undefined}
                className={linkClass}
              >
                {content}
              </Link>
            );
          })}
        </nav>
      </div>

      <Outlet />
    </div>
  );
}
