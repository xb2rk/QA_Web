import type { MeResponse } from '@aether/contracts';
import { useQuery } from '@tanstack/react-query';
import { Link, useRouter } from '@tanstack/react-router';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { ReactNode } from 'react';
import { buildMenuSections, type NavItem } from '@/app/navigation';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { DEFAULT_REQUEST_LIST_PARAMS, requestsQueryOptions } from '@/features/requests';
import { webEnv } from '@/lib/env';
import { hasGlobalRole } from '@/lib/auth/permissions';
import { cn } from '@/lib/utils';
import { AetherMark, BrandLockup } from './brand';

export interface AppSidebarProps {
  me: MeResponse;
  collapsed: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  className?: string;
}

export function AppSidebar({
  me,
  collapsed,
  onToggleCollapse,
  onNavigate,
  className,
}: AppSidebarProps) {
  const router = useRouter();
  // Badge "chờ tiếp nhận" chỉ dành cho vai trò toàn cục (QA/Admin); query dùng chung key với Home/list.
  const pendingQuery = useQuery({
    ...requestsQueryOptions({ type: 'global' }, DEFAULT_REQUEST_LIST_PARAMS),
    enabled: hasGlobalRole(me),
  });
  const pendingCount = pendingQuery.data?.facets.byStatus.submitted ?? 0;
  const sections = buildMenuSections(
    router,
    me.permissions,
    webEnv.VITE_ENABLE_DEBUG,
    me.user.systemRole,
    pendingCount > 0 ? { '/requests': pendingCount } : undefined,
  );
  const mainSections = sections.filter((section) => section.label !== 'Phát triển');
  const debugSection = sections.find((section) => section.label === 'Phát triển');

  function renderItem(item: NavItem, debug: boolean): ReactNode {
    const Icon = item.icon;
    const link = (
      <Link
        key={item.id}
        to={item.to}
        onClick={onNavigate}
        activeOptions={{ exact: item.to === '/' }}
        activeProps={{
          className: debug
            ? 'bg-debug-nav-active font-semibold text-debug-bright before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-debug'
            : 'relative bg-nav-active font-semibold text-surface before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-mint',
        }}
        inactiveProps={{
          className: debug
            ? 'text-debug-bright hover:bg-debug-nav-hover hover:text-debug-bright'
            : 'text-nav-text hover:bg-nav-hover hover:text-surface',
        }}
        className={cn(
          'relative flex cursor-pointer items-center gap-3 rounded-control text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 lg:min-h-10',
          debug ? 'focus-visible:outline-debug' : 'focus-visible:outline-mint active:bg-nav-active',
          collapsed ? 'h-11 w-full justify-center px-0' : 'min-h-11 px-3 py-2',
        )}
        aria-label={
          collapsed
            ? item.badge
              ? `${item.title}, ${item.badge} yêu cầu đang chờ tiếp nhận`
              : item.title
            : undefined
        }
      >
        <Icon
          className={cn('size-[18px] shrink-0', debug ? 'text-debug' : 'text-mint')}
          aria-hidden="true"
        />
        {collapsed ? <span className="sr-only">{item.title}</span> : <span>{item.title}</span>}
        {!collapsed && item.badge ? (
          <span className="ml-auto rounded-full bg-mint px-1.5 py-0.5 text-xs leading-none font-semibold text-nav-text">
            {item.badge}
          </span>
        ) : null}
        {collapsed && item.badge ? (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 size-2 rounded-full bg-mint"
          />
        ) : null}
      </Link>
    );

    if (!collapsed) return link;

    return (
      <Tooltip>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right">{item.title}</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <div
      data-slot="app-sidebar"
      className={cn('flex h-full flex-col bg-nav text-nav-text', className)}
    >
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-surface/10',
          collapsed ? 'justify-center px-2' : 'px-4',
        )}
      >
        <Link
          to="/"
          onClick={onNavigate}
          className={cn(
            'cursor-pointer rounded-control text-surface transition-opacity duration-150 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint active:opacity-80',
            collapsed
              ? 'flex size-11 items-center justify-center'
              : 'flex min-h-11 min-w-0 items-center gap-2.5',
          )}
          aria-label="Aether — về Tổng quan"
        >
          {collapsed ? (
            <AetherMark accent="mint" className="size-8" />
          ) : (
            <BrandLockup tone="light" size="md" />
          )}
        </Link>
      </div>

      <nav aria-label="Điều hướng chính" className="flex-1 space-y-3 overflow-y-auto p-2 py-3">
        {mainSections.map((section) => (
          <div key={section.label} className="space-y-1">
            {collapsed ? (
              <span className="sr-only">{section.label}</span>
            ) : (
              <p className="px-3 pt-2 pb-1 text-xs font-semibold tracking-[0.14em] text-nav-text/65 uppercase">
                {section.label}
              </p>
            )}
            <ul className="space-y-1">
              {section.items.map((item) => (
                <li key={item.id}>{renderItem(item, false)}</li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {debugSection ? (
        <div className="shrink-0 border-t border-surface/10 p-2">
          {!collapsed ? (
            <p className="px-3 pt-1 pb-1.5 text-xs font-semibold tracking-[0.14em] text-debug-bright/75 uppercase">
              {debugSection.label}
            </p>
          ) : null}
          <ul className="space-y-1">
            {debugSection.items.map((item) => (
              <li key={item.id}>{renderItem(item, true)}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div
        className={cn(
          'border-t border-surface/10 text-xs text-nav-text/75',
          collapsed ? 'p-2' : 'flex min-h-11 items-center gap-2 px-4 py-3',
        )}
        title="Google Workspace · @garena.vn"
      >
        {collapsed ? (
          <span className="flex h-11 w-full items-center justify-center">
            <span className="size-2 shrink-0 rounded-full bg-mint" aria-hidden="true" />
            <span className="sr-only">Google Workspace · @garena.vn</span>
          </span>
        ) : (
          <>
            <span className="size-2 shrink-0 rounded-full bg-mint" aria-hidden="true" />
            <span>Google Workspace · @garena.vn</span>
          </>
        )}
      </div>

      {onToggleCollapse ? (
        <div className="hidden shrink-0 border-t border-surface/10 p-2 lg:block">
          <Button
            variant="ghost"
            size={collapsed ? 'icon' : 'default'}
            onClick={onToggleCollapse}
            className={cn(
              'text-nav-text hover:bg-nav-hover hover:text-surface active:bg-nav-active focus-visible:outline-mint [&_svg]:size-[18px]',
              collapsed
                ? 'flex h-11 w-full items-center justify-center p-0'
                : 'h-10 w-full justify-start gap-3 px-3',
            )}
            aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            aria-controls="app-navigation"
            aria-expanded={!collapsed}
            title={collapsed ? 'Mở rộng' : 'Thu gọn'}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" />
            ) : (
              <>
                <PanelLeftClose aria-hidden="true" />
                <span>Thu gọn</span>
              </>
            )}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
