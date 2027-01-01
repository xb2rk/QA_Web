import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  /** Chip cho từng bộ lọc đang áp dụng, hiện khi panel đóng. */
  activeFilterChips?: readonly FilterChip[];
  /** Xóa mọi bộ lọc; khi có hàm này panel hiện nút tương ứng. */
  onResetFilters?: (() => void) | undefined;
  /** Các control lọc nằm trong panel mở bên dưới toolbar. */
  children?: React.ReactNode;
  className?: string;
}

/**
 * Thanh lọc dùng chung mọi màn hình: hàng đầu là Search + nút "Bộ lọc";
 * bấm nút mở panel ngay bên dưới chứa các control dạng lưới, đẩy nội
 * dung phía dưới xuống thay vì dialog hay ép select vào một hàng chật.
 */
export function FilterBar({
  search,
  activeFilterCount = 0,
  activeFilterChips = [],
  onResetFilters,
  children,
  className,
}: FilterBarProps) {
  const [open, setOpen] = React.useState(false);
  const hasFilters = children !== undefined && children !== null;

  return (
    <div data-slot="filter-bar" className={cn('space-y-2.5', className)}>
      <div className="flex flex-wrap items-center gap-2.5">
        {search ? <div className="min-w-0 flex-1 sm:flex-none">{search}</div> : null}
        {hasFilters ? (
          <Button
            type="button"
            variant="outline"
            className={cn(!search && 'flex-1 sm:flex-none')}
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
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

      {hasFilters && open ? (
        <div className="rounded-panel border border-line bg-surface p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
          <div className="mt-4 flex justify-end gap-2">
            {onResetFilters ? (
              <Button
                type="button"
                variant="outline"
                disabled={activeFilterCount === 0}
                onClick={onResetFilters}
              >
                Xóa bộ lọc
              </Button>
            ) : null}
            <Button type="button" onClick={() => setOpen(false)}>
              Đóng
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
