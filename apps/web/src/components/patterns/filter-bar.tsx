import * as React from 'react';
import { cn } from '@/lib/utils';

export interface FilterBarProps {
  children?: React.ReactNode;
  className?: string;
}

/** Thanh lọc: ô tìm và các control lọc xếp hàng, tự xuống dòng trên mobile. */
export function FilterBar({ children, className }: FilterBarProps) {
  return (
    <div data-slot="filter-bar" className={cn('flex flex-wrap items-center gap-2.5', className)}>
      {children}
    </div>
  );
}
