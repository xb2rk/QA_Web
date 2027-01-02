import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export interface FilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

export interface FilterBarProps {
  /** Ô tìm kiếm (hoặc nội dung luôn hiển thị cạnh nút Bộ lọc). */
  search?: React.ReactNode;
  /** Số bộ lọc đang áp dụng (hiển thị badge trên nút Bộ lọc). */
  activeFilterCount?: number;
  /** Chip cho từng bộ lọc đang áp dụng, hiện dưới toolbar khi popover đóng. */
  activeFilterChips?: readonly FilterChip[];
  /** Xóa mọi bộ lọc; khi có hàm này popover hiện nút tương ứng. */
  onResetFilters?: (() => void) | undefined;
  /** Các control lọc nằm trong popover neo dưới nút Bộ lọc. */
  children?: React.ReactNode;
  /** Hành động chính của trang (ví dụ Thêm thành viên) — luôn hiện trên toolbar, không nằm trong bộ lọc. */
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Thanh lọc dùng chung: hàng đầu là Search + nút "Bộ lọc"; bấm nút mở
 * Popover nhỏ neo ngay dưới nút chứa các control xếp dọc gọn, nút
 * Xóa/Đóng đặt sát ngay dưới control để thao tác ngắn và nhất quán
 * ở mọi kích thước màn hình.
 */
export function FilterBar({
  search,
  activeFilterCount = 0,
  activeFilterChips = [],
  onResetFilters,
  children,
  actions,
  className,
}: FilterBarProps) {
  const [open, setOpen] = React.useState(false);
  const hasFilters = children !== undefined && children !== null;

  const keepOpenForSelect = (event: {
    target: EventTarget | null;
    preventDefault: () => void;
  }): void => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('[data-slot="select-content"]')) {
      event.preventDefault();
    }
  };

  return (
    <div data-slot="filter-bar" className={cn('space-y-2.5', className)}>
      <div className="flex flex-wrap items-center gap-2.5">
        {search ? (
          <div
            className={cn(
              'min-w-0 flex-1',
              // Có nút hành động trên toolbar: mobile cho search chiếm trọn hàng đầu,
              // nút hành động xuống hàng dưới căn phải — tránh search bị bóp hẹp.
              actions && 'basis-full sm:basis-auto sm:flex-none',
            )}
          >
            {search}
          </div>
        ) : null}
        {hasFilters ? (
          <Popover open={open} onOpenChange={setOpen} modal={false}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                className={cn(!search && 'flex-1 sm:flex-none')}
                aria-expanded={open}
              >
                <SlidersHorizontal aria-hidden="true" />
                Bộ lọc
                {activeFilterCount > 0 ? (
                  <Badge
                    variant="default"
                    className="px-1.5"
                    aria-label={`${activeFilterCount} bộ lọc đang áp dụng`}
                  >
                    {activeFilterCount}
                  </Badge>
                ) : null}
                <ChevronDown
                  aria-hidden="true"
                  className={cn('transition-transform', open && 'rotate-180')}
                />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              side="bottom"
              sideOffset={6}
              className="w-[min(92vw,380px)] p-4"
              onInteractOutside={keepOpenForSelect}
              onFocusOutside={keepOpenForSelect}
            >
              <div className="flex flex-col gap-3">{children}</div>
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                {onResetFilters ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={activeFilterCount === 0}
                    onClick={onResetFilters}
                  >
                    Xóa bộ lọc
                  </Button>
                ) : (
                  <span />
                )}
                <Button type="button" size="sm" onClick={() => setOpen(false)}>
                  Đóng
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        ) : null}
        {actions ? (
          <div className="ms-auto flex flex-wrap items-center gap-2.5">{actions}</div>
        ) : null}
      </div>

      {!open && activeFilterChips.length > 0 ? (
        <ul className="flex flex-wrap items-center gap-1.5" aria-label="Bộ lọc đang áp dụng">
          {activeFilterChips.map((chip) => (
            <li
              key={chip.key}
              className="flex items-center gap-1 rounded-full border border-line bg-soft py-1 pr-1.5 pl-2.5 text-xs font-medium text-body"
            >
              {chip.label}
              <button
                type="button"
                aria-label={`Gỡ bộ lọc ${chip.label}`}
                onClick={chip.onRemove}
                className="flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted transition-colors hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
