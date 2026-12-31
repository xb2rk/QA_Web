import type { MeResponse } from '@aether/contracts';
import { Outlet, useLocation } from '@tanstack/react-router';
import { useState } from 'react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { AppFooter } from './app-footer';
import { AppHeader } from './app-header';
import { AppSidebar } from './app-sidebar';

const SIDEBAR_COLLAPSED_KEY = 'aether:sidebar-collapsed';

function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

export interface AppShellProps {
  me: MeResponse;
}

export function AppShell({ me }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(readSidebarCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  function toggleSidebarCollapsed() {
    setCollapsed((value) => {
      const next = !value;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // Lưu lựa chọn chỉ là tiện ích, không chặn khi storage lỗi.
      }
      return next;
    });
  }

  return (
    <div data-slot="app-shell" className="flex min-h-screen bg-page">
      <a
        href="#main-content"
        className="sr-only z-50 cursor-pointer rounded-control bg-brand px-3 py-2 text-sm font-medium text-surface focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        Bỏ qua điều hướng
      </a>

      <aside
        id="app-navigation"
        className={cn(
          'hidden shrink-0 transition-[width] duration-200 lg:block',
          collapsed ? 'w-[72px]' : 'w-[260px]',
        )}
      >
        <div className="fixed inset-y-0 left-0 z-20">
          <AppSidebar
            me={me}
            collapsed={collapsed}
            onToggleCollapse={toggleSidebarCollapsed}
            className={cn('transition-[width] duration-200', collapsed ? 'w-[72px]' : 'w-[260px]')}
          />
        </div>
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 max-w-[85vw] border-r border-line p-0">
          <SheetTitle className="sr-only">Điều hướng</SheetTitle>
          <SheetDescription className="sr-only">Menu điều hướng chính của Aether</SheetDescription>
          <AppSidebar me={me} collapsed={false} onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <AppHeader me={me} onOpenMobileNav={() => setMobileOpen(true)} />
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 py-5 focus:outline-none lg:px-6 lg:py-6"
        >
          <div key={location.pathname} className="animate-page-in mx-auto w-full max-w-[1440px]">
            <Outlet />
          </div>
        </main>
        <AppFooter />
      </div>
    </div>
  );
}
