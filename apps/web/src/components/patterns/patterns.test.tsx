// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './confirm-dialog';
import { DataTable } from './data-table';
import { Pagination } from './pagination';
import { SearchInput } from './search-input';
import { ProjectStatusBadge } from './status-badge';
import type { ColumnDef } from '@tanstack/react-table';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Pagination', () => {
  it('shows the visible range and navigates between pages', () => {
    const onPageChange = vi.fn();
    render(<Pagination page={2} pageSize={20} total={95} onPageChange={onPageChange} />);

    expect(screen.getByText(/Hiển thị 21–40 trong 95 mục/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Trang 3' }));
    expect(onPageChange).toHaveBeenCalledWith(3);
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });
});

describe('SearchInput', () => {
  it('debounces typing and clears immediately', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    render(<SearchInput value="" onSearch={onSearch} placeholder="Tìm dự án" />);

    const input = screen.getByRole('searchbox', { name: 'Tìm dự án' });
    fireEvent.change(input, { target: { value: 'abc' } });
    expect(onSearch).not.toHaveBeenCalled();
    vi.advanceTimersByTime(300);
    expect(onSearch).toHaveBeenCalledWith('abc');

    fireEvent.click(screen.getByRole('button', { name: 'Xóa tìm kiếm' }));
    expect(onSearch).toHaveBeenCalledWith('');
  });
});

describe('ConfirmDialog', () => {
  it('calls onConfirm and keeps the dialog open while pending', async () => {
    const onConfirm = vi.fn();
    const { rerender } = render(
      <ConfirmDialog
        open
        onOpenChange={vi.fn()}
        title="Xóa liên kết này?"
        description="Liên kết sẽ không còn hiển thị."
        confirmLabel="Xóa liên kết"
        onConfirm={onConfirm}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Xóa liên kết' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    rerender(
      <ConfirmDialog
        open
        onOpenChange={vi.fn()}
        title="Xóa liên kết này?"
        description="Liên kết sẽ không còn hiển thị."
        confirmLabel="Xóa liên kết"
        pending
        errorMessage="Không thể xóa liên kết."
        onConfirm={onConfirm}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Không thể xóa liên kết.');
    expect(screen.getByRole('button', { name: 'Xóa liên kết' })).toBeDisabled();
  });
});

describe('DataTable and status badges', () => {
  it('renders rows and the empty state', () => {
    const columns: ColumnDef<{ name: string }>[] = [
      { accessorKey: 'name', header: 'Tên', cell: ({ row }) => row.original.name },
    ];
    const { rerender } = render(<DataTable columns={columns} data={[{ name: 'Dự án A' }]} />);
    expect(screen.getByText('Dự án A')).toBeInTheDocument();

    rerender(<DataTable columns={columns} data={[]} emptyTitle="Chưa có dự án" />);
    expect(screen.getByText('Chưa có dự án')).toBeInTheDocument();
  });

  it('maps project statuses to Vietnamese labels', () => {
    render(
      <>
        <ProjectStatusBadge status="active" />
        <ProjectStatusBadge status="archived" />
      </>,
    );
    expect(screen.getAllByText('Đang hoạt động')).toHaveLength(1);
    expect(screen.getByText('Đã lưu trữ')).toBeInTheDocument();
  });
});
