import type { MeResponse } from '@aether/contracts';
import { useMatches } from '@tanstack/react-router';
import { ChevronDown, LogOut, Menu, Search, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getHeaderLocation } from '@/app/navigation';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLogout } from '@/lib/auth/use-logout';
import { getInitials } from '@/lib/utils';
import { CommandPalette } from './command-palette';
import { ProfileDialog } from './profile-dialog';

export interface AppHeaderProps {
  me: MeResponse;
  onOpenMobileNav: () => void;
}

export function AppHeader({ me, onOpenMobileNav }: AppHeaderProps) {
  const matches = useMatches();
  const { logout, loggingOut } = useLogout();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const locationLabel = getHeaderLocation(matches);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((value) => !value);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <header
      data-slot="app-header"
      className="sticky top-0 z-30 flex h-[60px] shrink-0 items-center gap-2 border-b border-line bg-surface px-3 sm:px-4 lg:px-6"
    >
      <Button
        variant="ghost"
        size="icon"
        className="-ml-1 shrink-0 lg:hidden"
        onClick={onOpenMobileNav}
        aria-label="Mở điều hướng"
        aria-controls="app-navigation"
      >
        <Menu aria-hidden="true" />
      </Button>

      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Button
          variant="secondary"
          onClick={() => setPaletteOpen(true)}
          className="hidden h-9 w-full max-w-md justify-between px-3 font-normal text-muted md:inline-flex"
          aria-label="Tìm kiếm nhanh"
          aria-keyshortcuts="Control+K Meta+K"
          aria-haspopup="dialog"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Tìm trang, công cụ…</span>
          </span>
          <kbd className="shrink-0 rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-muted">
            Ctrl K
          </kbd>
        </Button>

        <Button
          variant="ghost"
          size="icon"
          className="shrink-0 md:hidden"
          onClick={() => setPaletteOpen(true)}
          aria-label="Tìm kiếm nhanh"
          aria-haspopup="dialog"
        >
          <Search aria-hidden="true" />
        </Button>

        {locationLabel ? (
          <p
            data-slot="header-location"
            className="hidden truncate text-sm font-medium text-muted xl:block"
          >
            {locationLabel}
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {!import.meta.env.PROD ? (
          <Badge variant="outline" className="shrink-0 border-brand/30 bg-brand-tint text-brand">
            DEV
          </Badge>
        ) : null}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="h-auto min-h-11 shrink-0 gap-2 px-2 py-1.5 sm:min-h-10"
              aria-label={`Tài khoản ${me.user.displayName}`}
            >
              <Avatar className="size-8">
                <AvatarFallback>{getInitials(me.user.displayName)}</AvatarFallback>
              </Avatar>
              <span className="hidden min-w-0 text-left sm:block">
                <span className="block max-w-36 truncate text-sm leading-tight font-semibold text-ink">
                  {me.user.displayName}
                </span>
                <span className="block max-w-44 truncate text-xs leading-tight font-normal text-muted">
                  {me.user.email}
                </span>
              </span>
              <ChevronDown className="hidden size-4 text-muted sm:block" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel>
              <span className="block truncate">{me.user.displayName}</span>
              <span className="block truncate text-xs font-normal text-muted">{me.user.email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setProfileOpen(true)}>
              <UserRound aria-hidden="true" />
              Hồ sơ của bạn
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => void logout()}
              disabled={loggingOut}
              className="text-danger focus:bg-danger-soft focus:text-danger data-[highlighted]:bg-danger-soft data-[highlighted]:text-danger"
            >
              <LogOut aria-hidden="true" />
              {loggingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} me={me} />
      <ProfileDialog me={me} open={profileOpen} onOpenChange={setProfileOpen} />
    </header>
  );
}
