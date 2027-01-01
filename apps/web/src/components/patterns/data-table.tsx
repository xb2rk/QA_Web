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
  /** Hàng dạng danh sách cho mobile (<sm); khi có, bảng chỉ hiện từ sm trở lên. */
  renderMobileRow?: (row: TData) => React.ReactNode;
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
  renderMobileRow,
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

  const mobileList = renderMobileRow ? (
    isLoading ? (
      <ul className="space-y-2 sm:hidden" aria-label="Đang tải danh sách">
        {Array.from({ length: 4 }, (_, index) => (
          <li key={index} className="rounded-panel border border-line bg-surface p-4">
            <Skeleton className="h-10 w-full" />
          </li>
        ))}
      </ul>
    ) : data.length === 0 ? (
      <div className="sm:hidden">
        <EmptyState
          title={emptyTitle}
          {...(emptyDescription ? { description: emptyDescription } : {})}
          action={emptyAction}
        />
      </div>
    ) : (
      <ul className="space-y-2 sm:hidden">
        {data.map((row, index) => (
          <li
            key={getRowId ? getRowId(row) : index}
            className="rounded-panel border border-line bg-surface px-4 py-3"
          >
            {renderMobileRow(row)}
          </li>
        ))}
      </ul>
    )
  ) : null;

  return (
    <div data-slot="data-table" className={className}>
      {mobileList}
      <div
        className={cn(
          'overflow-hidden rounded-panel border border-line bg-surface',
          renderMobileRow && 'hidden sm:block',
        )}
      >
        <Table className="max-sm:min-w-[560px]">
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
    </div>
  );
}
