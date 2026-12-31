import { Link } from '@tanstack/react-router';
import { Compass } from 'lucide-react';
import { BrandLockup } from '@/components/layout/brand';
import { EmptyState } from '@/components/patterns/empty-state';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  return (
    <div
      data-slot="not-found-page"
      className="flex min-h-svh flex-col items-center justify-center bg-page px-4 py-10"
    >
      <Link
        to="/"
        aria-label="Aether — về Tổng quan"
        className="mb-6 cursor-pointer rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <BrandLockup tone="dark" size="md" />
      </Link>
      <div className="w-full max-w-lg">
        <EmptyState
          className="border-line bg-surface shadow-panel"
          titleAs="h1"
          icon={Compass}
          title="Không tìm thấy trang"
          description="Đường dẫn bạn truy cập không tồn tại hoặc đã thay đổi."
          action={
            <Button asChild variant="outline">
              <Link to="/">Về Tổng quan</Link>
            </Button>
          }
        />
      </div>
    </div>
  );
}
