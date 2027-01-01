import { useQuery } from '@tanstack/react-query';
import { Link, Outlet, useLocation } from '@tanstack/react-router';
import { Activity, MailPlus, ScrollText, Users, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { hasPermission } from '@/lib/auth/permissions';
import { useSession } from '@/lib/auth/session';
import { accessRequestsQueryOptions } from './api';

type AdminNavTarget = '/admin/users' | '/admin/access-requests' | '/admin/audit' | '/admin/system';

interface AdminNavItem {
  to: AdminNavTarget;
  label: string;
  icon: LucideIcon;
}

const ITEMS: readonly AdminNavItem[] = [
  { to: '/admin/users', label: 'Tài khoản', icon: Users },
  { to: '/admin/access-requests', label: 'Yêu cầu truy cập', icon: MailPlus },
  { to: '/admin/audit', label: 'Nhật ký kiểm toán', icon: ScrollText },
  { to: '/admin/system', label: 'Hệ thống', icon: Activity },
];

function AdminNavLink({
  item,
  active,
  badgeCount,
}: {
  item: AdminNavItem;
  active: boolean;
  badgeCount?: number | undefined;
}) {
  const Icon = item.icon;
  const className = cn(
    'inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-control px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-10',
    active ? 'bg-brand-tint text-brand' : 'text-muted hover:bg-hover hover:text-ink',
  );
  const content = (
    <>
      <Icon className={cn('size-4', active ? 'text-brand' : 'text-muted')} aria-hidden="true" />
      {item.label}
      {badgeCount !== undefined && badgeCount > 0 ? (
        <span
          className="rounded-full bg-brand px-1.5 py-0.5 text-[11px] leading-none font-semibold text-surface"
          aria-label={`${badgeCount} yêu cầu đang chờ`}
        >
          {badgeCount}
        </span>
      ) : null}
    </>
  );

  if (item.to === '/admin/users') {
    return (
      <Link
        to="/admin/users"
        search={{ page: 1, pageSize: 20 }}
        aria-current={active ? 'page' : undefined}
        className={className}
      >
        {content}
      </Link>
    );
  }

  if (item.to === '/admin/system') {
    return (
      <Link to="/admin/system" aria-current={active ? 'page' : undefined} className={className}>
        {content}
      </Link>
    );
  }

  if (item.to === '/admin/access-requests') {
    return (
      <Link
        to="/admin/access-requests"
        search={{ page: 1, pageSize: 20, status: 'pending' }}
        aria-current={active ? 'page' : undefined}
        className={className}
      >
        {content}
      </Link>
    );
  }

  return (
    <Link
      to="/admin/audit"
      search={{ page: 1, pageSize: 20 }}
      aria-current={active ? 'page' : undefined}
      className={className}
    >
      {content}
    </Link>
  );
}

export function AdminLayout() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const { me } = useSession();
  const pendingQuery = useQuery({
    ...accessRequestsQueryOptions({ page: 1, pageSize: 1, status: 'pending' }),
    enabled: hasPermission(me, 'user:manage'),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] text-brand uppercase">Hệ thống</p>
          <h1 className="mt-1 text-[28px] leading-tight font-semibold tracking-[-0.02em] text-ink sm:text-3xl">
            Quản trị
          </h1>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Tài khoản, quyền hệ thống và nhật ký thao tác toàn workspace.
          </p>
        </div>
        <nav aria-label="Khu quản trị" className="flex flex-wrap gap-1">
          {ITEMS.map((item) => (
            <AdminNavLink
              key={item.to}
              item={item}
              active={pathname.startsWith(item.to)}
              badgeCount={
                item.to === '/admin/access-requests' ? pendingQuery.data?.total : undefined
              }
            />
          ))}
        </nav>
      </div>

      <Outlet />
    </div>
  );
}
