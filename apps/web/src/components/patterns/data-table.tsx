import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from '@tanstack/react-table';
import * as React from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { EmptyState } from './empty-state';
import { ErrorState } from './error-state';

function mobileHiddenClass<TData>(column: { columnDef: ColumnDef<TData> }): string | undefined {
  const meta = column.columnDef.meta as { hideOnMobile?: boolean } | undefined;
  return meta?.hideOnMobile ? 'hidden sm:table-cell' : undefined;
}

export interface DataTableProps<TData> {
  columns: ColumnDef<TData>[];
  data: readonly TData[];
  getRowId?: (row: TData) => string;
  isLoading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  className?: string;
}

export function DataTable<TData>({
  columns,
  data,
  getRowId,
  isLoading = false,
  errorMessage = null,
  onRetry,
  emptyTitle = 'Chưa có dữ liệu',
  emptyDescription,
  emptyAction,
  className,
}: DataTableProps<TData>) {
  // TanStack Table giữ instance bằng ref nội bộ nên React Compiler bỏ qua hook này.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: [...data],
    columns,
    getCoreRowModel: getCoreRowModel(),
    ...(getRowId ? { getRowId: (row: TData) => getRowId(row) } : {}),
    manualPagination: true,
  });

  if (errorMessage) {
    return (
      <ErrorState
        title="Không thể tải danh sách"
        message={errorMessage}
        onRetry={onRetry}
        className={className}
      />
    );
  }

  return (
    <div
      data-slot="data-table"
      className={cn('overflow-hidden rounded-panel border border-line bg-surface', className)}
    >
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id} className="hover:bg-transparent">
              {headerGroup.headers.map((header) => (
                <TableHead key={header.id} className={mobileHiddenClass(header.column)}>
                  {header.isPlaceholder
                    ? null
                    : flexRender(header.column.columnDef.header, header.getContext())}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {isLoading ? (
            Array.from({ length: 5 }, (_, index) => (
              <TableRow key={`skeleton-${index}`} className="hover:bg-transparent">
                {columns.map((column, columnIndex) => (
                  <TableCell
                    key={columnIndex}
                    className={
                      (column.meta as { hideOnMobile?: boolean } | undefined)?.hideOnMobile
                        ? 'hidden sm:table-cell'
                        : undefined
                    }
                  >
                    <Skeleton className="h-4 w-full max-w-40" />
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : table.getRowModel().rows.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={columns.length} className="p-0">
                <EmptyState
                  title={emptyTitle}
                  {...(emptyDescription ? { description: emptyDescription } : {})}
                  action={emptyAction}
                  className="rounded-none border-0 bg-transparent"
                />
              </TableCell>
            </TableRow>
          ) : (
            table.getRowModel().rows.map((row) => (
              <TableRow key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id} className={mobileHiddenClass(cell.column)}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
