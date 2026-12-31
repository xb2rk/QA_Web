import { Link } from '@tanstack/react-router';
import { ShieldAlert } from 'lucide-react';
import { EmptyState } from '@/components/patterns/empty-state';
import { PageHeader } from '@/components/patterns/page-header';
import { Button } from '@/components/ui/button';

export function ForbiddenPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Không có quyền"
        description="Trang này yêu cầu quyền truy cập mà tài khoản của bạn chưa có."
      />
      <EmptyState
        className="border-line bg-surface shadow-panel"
        icon={ShieldAlert}
        title="Bạn không có quyền truy cập trang này"
        description="Nếu bạn cho rằng đây là nhầm lẫn, hãy liên hệ Admin để được cấp quyền phù hợp."
        action={
          <Button asChild variant="outline">
            <Link to="/">Về Tổng quan</Link>
          </Button>
        }
      />
    </div>
  );
}
