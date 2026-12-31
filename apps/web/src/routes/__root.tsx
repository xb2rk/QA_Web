import { useQueryClient } from '@tanstack/react-query';
import {
  Outlet,
  createRootRouteWithContext,
  useMatches,
  useRouter,
  type ErrorComponentProps,
} from '@tanstack/react-router';
import type { RouterContext } from '@/app/router-context';
import { FullPageLoading } from '@/components/layout/full-page-loading';
import { ErrorState } from '@/components/patterns/error-state';
import { NotFoundPage } from '@/features/not-found/not-found-page';
import { ApiRequestError } from '@/lib/auth/session';

const DEFAULT_DOCUMENT_TITLE = 'Aether — Nền tảng vận hành QA nội bộ';

function RootLayout() {
  const matches = useMatches();
  const hasNotFound = matches.some((match) => match.status === 'notFound');
  const leafTitle = hasNotFound
    ? 'Không tìm thấy trang'
    : [...matches].reverse().find((match) => match.staticData?.title)?.staticData?.title;

  return (
    <>
      <title>{leafTitle ? `${leafTitle} · Aether` : DEFAULT_DOCUMENT_TITLE}</title>
      <Outlet />
    </>
  );
}

function RootError({ error }: ErrorComponentProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const message =
    error instanceof ApiRequestError
      ? error.message
      : 'Không kết nối được máy chủ Aether. Vui lòng thử lại.';

  function handleRetry() {
    void queryClient.resetQueries().then(() => router.invalidate());
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-4">
      <div className="w-full max-w-md">
        <ErrorState title="Không thể kiểm tra đăng nhập" message={message} onRetry={handleRetry} />
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  pendingComponent: FullPageLoading,
  errorComponent: RootError,
  notFoundComponent: NotFoundPage,
});
