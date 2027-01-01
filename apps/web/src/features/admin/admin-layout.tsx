import { Link, Outlet, useLocation } from '@tanstack/react-router';
import { ScrollText, ShieldCheck, Users, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

type AdminNavTarget = '/admin/users' | '/admin/audit';

interface AdminNavItem {
  to: AdminNavTarget;
  label: string;
  icon: LucideIcon;
}

const ITEMS: readonly AdminNavItem[] = [
  { to: '/admin/users', label: 'Người dùng', icon: Users },
  { to: '/admin/audit', label: 'Nhật ký kiểm toán', icon: ScrollText },
];

interface AdminNavLinkProps {
  item: AdminNavItem;
  active: boolean;
  variant: 'sidebar' | 'tab';
}

function AdminNavLink({ item, active, variant }: AdminNavLinkProps) {
  const Icon = item.icon;
  const className =
    variant === 'sidebar'
      ? cn(
          'flex cursor-pointer items-center gap-2.5 rounded-control px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand',
          active ? 'bg-brand-tint text-brand' : 'text-body hover:bg-hover hover:text-ink',
        )
      : cn(
          '-mb-px flex cursor-pointer items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-brand',
          active ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink',
        );

  const content = (
    <>
      <Icon className="size-4" aria-hidden="true" />
      {item.label}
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

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-panel bg-brand-tint text-brand">
          <ShieldCheck className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Quản trị</h1>
          <p className="mt-0.5 text-sm text-muted">
            Tài khoản, quyền hệ thống và nhật ký thao tác.
          </p>
        </div>
      </div>

      <div className="flex items-start gap-5">
        <nav aria-label="Khu quản trị" className="sticky top-24 hidden w-52 shrink-0 lg:block">
          <ul className="space-y-1 rounded-panel border border-line bg-surface p-2">
            {ITEMS.map((item) => (
              <li key={item.to}>
                <AdminNavLink item={item} active={pathname.startsWith(item.to)} variant="sidebar" />
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 flex-1 space-y-5">
          <nav
            aria-label="Khu quản trị"
            className="flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none] lg:hidden [&::-webkit-scrollbar]:hidden"
          >
            {ITEMS.map((item) => (
              <AdminNavLink
                key={item.to}
                item={item}
                active={pathname.startsWith(item.to)}
                variant="tab"
              />
            ))}
          </nav>
          <Outlet />
        </div>
      </div>
    </div>
  );
}
