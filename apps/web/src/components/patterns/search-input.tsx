import { Search, X } from 'lucide-react';
import * as React from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface SearchInputProps {
  value: string;
  onSearch: (value: string) => void;
  placeholder?: string;
  debounceMs?: number;
  className?: string;
  id?: string;
}

/** Ô tìm kiếm có debounce mặc định 300ms và nút xóa; giá trị bên ngoài là nguồn sự thật. */
export function SearchInput({
  value,
  onSearch,
  placeholder = 'Tìm kiếm…',
  debounceMs = 300,
  className,
  id,
}: SearchInputProps) {
  const [draft, setDraft] = React.useState(value);

  // Điều chỉnh state ngay trong render khi giá trị từ URL thay đổi (pattern
  // React khuyến nghị thay cho effect đồng bộ) để ô tìm không bị lệch.
  const [previousValue, setPreviousValue] = React.useState(value);
  if (value !== previousValue) {
    setPreviousValue(value);
    setDraft(value);
  }

  React.useEffect(() => {
    if (draft === value) return;
    const timer = setTimeout(() => onSearch(draft), debounceMs);
    return () => clearTimeout(timer);
  }, [draft, value, debounceMs, onSearch]);

  return (
    <div className={cn('relative', className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
      />
      <Input
        id={id}
        type="search"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-10 pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
      />
      {draft ? (
        <button
          type="button"
          aria-label="Xóa tìm kiếm"
          onClick={() => {
            setDraft('');
            onSearch('');
          }}
          className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted transition-colors hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
