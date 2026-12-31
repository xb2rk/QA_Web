import { createFileRoute, redirect } from '@tanstack/react-router';
import { z } from 'zod';
import { LoginPage } from '@/features/auth/login-page';
import { sessionQueryOptions } from '@/lib/auth/session';

const loginSearchSchema = z.object({
  error: z.string().optional(),
  redirect: z.string().optional(),
});

function LoginRoute() {
  const search = Route.useSearch();
  return <LoginPage errorCode={search.error} redirectTo={search.redirect} />;
}

export const Route = createFileRoute('/login')({
  staticData: {
    title: 'Đăng nhập',
  },
  validateSearch: (search: Record<string, unknown>) => loginSearchSchema.parse(search),
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(sessionQueryOptions);
    if (me) {
      throw redirect({ to: '/', replace: true });
    }
  },
  component: LoginRoute,
});
