import { SlidersHorizontal } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export interface FilterBarProps {
  /** Ô tìm kiếm (hoặc nội dung luôn hiển thị cạnh nút Bộ lọc trên mobile). */
  search?: React.ReactNode;
  /** Số bộ lọc đang áp dụng (hiển thị badge trên nút Bộ lọc ở mobile). */
  activeFilterCount?: number;
  /** Xóa mọi bộ lọc; khi có hàm này dialog hiện nút tương ứng. */
  onResetFilters?: (() => void) | undefined;
  /** Các control lọc: desktop hiện inline, mobile nằm trong dialog. */
  children?: React.ReactNode;
  className?: string;
}

/**
 * Thanh lọc dùng chung: desktop hiện search + các select cùng hàng;
 * dưới sm chỉ còn search + nút "Bộ lọc" mở dialog xếp dọc các control,
 * tránh ép nhiều select vào một hàng chật trên điện thoại.
 */
export function FilterBar({
  search,
  activeFilterCount = 0,
  onResetFilters,
  children,
  className,
}: FilterBarProps) {
  const [open, setOpen] = React.useState(false);
  const hasFilters = children !== undefined && children !== null;

  const filterFields = hasFilters ? (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">{children}</div>
  ) : null;

  return (
    <div data-slot="filter-bar" className={cn('flex flex-wrap items-center gap-2.5', className)}>
      {/* Desktop: search + lọc cùng hàng */}
      <div className="hidden w-full flex-wrap items-center gap-2.5 sm:flex">
        {search}
        {filterFields}
      </div>

      {/* Mobile: search + nút Bộ lọc */}
      <div className="flex w-full items-center gap-2.5 sm:hidden">
        {search ? <div className="min-w-0 flex-1">{search}</div> : null}
        {hasFilters ? (
          <Button
            type="button"
            variant="outline"
            className={search ? 'shrink-0' : 'flex-1'}
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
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
          </Button>
        ) : null}
      </div>

      {hasFilters ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="p-5 sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Bộ lọc</DialogTitle>
              <DialogDescription>Chọn điều kiện lọc cho danh sách này.</DialogDescription>
            </DialogHeader>
            <div className="mt-4">{filterFields}</div>
            <DialogFooter className="mt-2">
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
                Áp dụng
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
