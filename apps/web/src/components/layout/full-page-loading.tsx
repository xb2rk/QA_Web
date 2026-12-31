import { Skeleton } from '@/components/ui/skeleton';

export function FullPageLoading() {
  return (
    <div
      role="status"
      aria-label="Đang tải"
      className="flex min-h-screen items-center justify-center bg-page p-6"
    >
      <div className="w-full max-w-sm space-y-4 rounded-panel border border-line bg-surface p-6 shadow-panel">
        <div className="flex items-center gap-3">
          <Skeleton className="size-9 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-5/6" />
        </div>
      </div>
    </div>
  );
}
