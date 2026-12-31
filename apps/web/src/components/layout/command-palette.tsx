import type { MeResponse } from '@aether/contracts';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { Blocks, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { buildMenuSections, type RoutePath } from '@/app/navigation';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { webEnv } from '@/lib/env';
import { cn } from '@/lib/utils';

interface PaletteItem {
  id: string;
  to: RoutePath;
  label: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords: string;
  debug?: boolean;
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  me: MeResponse;
}

const EXTRA_KEYWORDS: Record<string, string> = {
  '/': 'trang chu home tong quan',
  '/debug': 'debug phat trien cong cu chan doan',
  '/debug/ui-kit': 'ui kit giao dien thanh phan thu vien',
};

function foldText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function CommandPalette({ open, onClose, me }: CommandPaletteProps) {
  const router = useRouter();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const items = useMemo<PaletteItem[]>(() => {
    const sections = buildMenuSections(router, me.permissions, webEnv.VITE_ENABLE_DEBUG);
    const result: PaletteItem[] = sections.flatMap((section) =>
      section.items.map((item) => ({
        id: item.id,
        to: item.to,
        label: item.title,
        group: section.label,
        icon: item.icon,
        keywords: foldText(`${item.title} ${section.label} ${EXTRA_KEYWORDS[item.to] ?? ''}`),
        debug: item.to.startsWith('/debug'),
      })),
    );

    if (webEnv.VITE_ENABLE_DEBUG && !result.some((item) => item.to === '/debug/ui-kit')) {
      result.push({
        id: 'debug-ui-kit',
        to: '/debug/ui-kit',
        label: 'UI Kit',
        group: 'Phát triển',
        icon: Blocks,
        keywords: foldText(`UI Kit Phát triển ${EXTRA_KEYWORDS['/debug/ui-kit'] ?? ''}`),
        debug: true,
      });
    }

    return result;
  }, [router, me.permissions]);

  const filtered = useMemo(() => {
    const term = foldText(query.trim());
    if (!term) return items;
    return items.filter((item) => item.keywords.includes(term));
  }, [items, query]);

  const safeActiveIndex = Math.min(activeIndex, Math.max(filtered.length - 1, 0));

  function resetPalette() {
    setQuery('');
    setActiveIndex(0);
  }

  function selectItem(item: PaletteItem) {
    resetPalette();
    onClose();
    void navigate({ to: item.to });
  }

  function handleOpenChange(next: boolean) {
    if (!next) {
      resetPalette();
      onClose();
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex(Math.min(Math.max(filtered.length - 1, 0), safeActiveIndex + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex(Math.max(0, safeActiveIndex - 1));
    } else if (event.key === 'Enter' && filtered[safeActiveIndex]) {
      event.preventDefault();
      selectItem(filtered[safeActiveIndex]);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="p-0">
        <DialogHeader className="sr-only">
          <DialogTitle>Tìm kiếm nhanh</DialogTitle>
          <DialogDescription>Tìm trang hoặc công cụ hiện có trong Aether.</DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2 border-b border-line px-4 py-3 pr-14">
          <Search className="size-4 shrink-0 text-muted" aria-hidden="true" />
          <Input
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Tìm trang, công cụ…"
            aria-label="Tìm kiếm nhanh"
            role="combobox"
            aria-expanded={filtered.length > 0}
            aria-controls="command-palette-list"
            aria-activedescendant={
              filtered[safeActiveIndex] ? `palette-item-${filtered[safeActiveIndex].id}` : undefined
            }
            className="h-8 border-0 bg-transparent px-0 shadow-none focus-visible:outline-none"
          />
        </div>

        <div
          id="command-palette-list"
          className="max-h-80 space-y-1 overflow-y-auto p-2"
          role="listbox"
          aria-label="Kết quả tìm kiếm"
        >
          {filtered.length === 0 ? (
            <p className="px-2 py-6 text-center text-sm text-muted">
              Không tìm thấy kết quả cho “{query.trim()}”.
            </p>
          ) : (
            filtered.map((item, index) => {
              const Icon = item.icon;
              const active = index === safeActiveIndex;
              const previousGroup = index > 0 ? filtered[index - 1]?.group : undefined;
              return (
                <div key={item.id}>
                  {previousGroup !== item.group ? (
                    <p className="px-3 pt-2 pb-1 text-xs font-semibold tracking-[0.12em] text-muted uppercase">
                      {item.group}
                    </p>
                  ) : null}
                  <button
                    id={`palette-item-${item.id}`}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    aria-selected={active}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => selectItem(item)}
                    className={cn(
                      'flex w-full cursor-pointer items-center gap-3 rounded-control px-3 py-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                      active ? 'bg-hover' : 'hover:bg-soft',
                    )}
                  >
                    <Icon
                      className={cn(
                        'size-4 shrink-0',
                        item.debug ? 'text-debug-strong' : 'text-brand',
                      )}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                      {item.label}
                    </span>
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-2 text-xs text-muted">
          <span>↑↓ chọn · Enter mở · Esc đóng</span>
          <span>Ctrl K</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
