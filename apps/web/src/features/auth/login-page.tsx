import { zodResolver } from '@hookform/resolvers/zod';
import {
  apiErrorCodeSchema,
  apiErrorMessages,
  devLoginRequestSchema,
  type DevLoginRequest,
} from '@aether/contracts';
import { AlertCircle, Info, LogIn, Wrench } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AuthLayout } from '@/components/layout/auth-layout';
import { FormField } from '@/components/patterns/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiClient } from '@/lib/api/client';
import { buildGoogleStartUrl, safeRedirect } from '@/lib/auth/permissions';
import { getApiErrorMessage, useAuthConfig } from '@/lib/auth/session';
import { webEnv } from '@/lib/env';

export function getLoginErrorMessage(code: string | undefined): string | null {
  if (!code) return null;
  const parsed = apiErrorCodeSchema.safeParse(code);
  if (!parsed.success) {
    return 'Không thể đăng nhập. Vui lòng thử lại.';
  }
  return apiErrorMessages[parsed.data];
}

const devLoginFormSchema = devLoginRequestSchema.extend({
  email: z.string().trim().min(1, 'Vui lòng nhập email.').pipe(z.email('Email không hợp lệ.')),
});

export interface LoginPageProps {
  errorCode?: string | undefined;
  redirectTo?: string | undefined;
}

function PendingBanner({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-control border border-info/25 bg-info-soft px-3 py-2.5 text-sm text-info"
    >
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>{message}</p>
    </div>
  );
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-control border border-danger/25 bg-danger-soft px-3 py-2.5 text-sm text-danger"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>{message}</p>
    </div>
  );
}

export function LoginPage({ errorCode, redirectTo }: LoginPageProps) {
  const { config } = useAuthConfig();
  const [devError, setDevError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const pageError = getLoginErrorMessage(errorCode);
  const googleEnabled = config?.googleLoginEnabled !== false;
  const showDevTools = webEnv.VITE_ENABLE_DEBUG && config?.devLoginEnabled === true;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<DevLoginRequest>({
    resolver: zodResolver(devLoginFormSchema),
    defaultValues: { email: 'admin@garena.vn' },
  });

  async function handleDevLogin(values: DevLoginRequest) {
    setDevError(null);
    setSubmitting(true);
    try {
      const result = await apiClient.POST('/debug/auth/login', {
        body: values,
      });
      if (!result.response.ok || !result.data) {
        setDevError(
          getApiErrorMessage(result.error, 'Không thể đăng nhập bằng tài khoản phát triển.'),
        );
        return;
      }
      window.location.assign(safeRedirect(redirectTo));
    } catch {
      setDevError('Không thể kết nối máy chủ. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div data-slot="login-card" className="animate-login-fade-up w-full">
        <h1 className="text-[clamp(34px,2.6vw,40px)] leading-[1.2] font-bold tracking-[-0.038em] text-ink">
          Đăng nhập
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted">
          Dùng tài khoản Google{' '}
          <strong className="font-semibold whitespace-nowrap text-ink">@garena.vn</strong>.
        </p>

        {pageError ? (
          <div className="mt-6">
            {errorCode === 'ACCESS_REQUEST_PENDING' ? (
              <PendingBanner message={pageError} />
            ) : (
              <ErrorBanner message={pageError} />
            )}
          </div>
        ) : null}

        <div className="mt-7 space-y-3">
          {googleEnabled ? (
            <Button asChild size="lg" className="h-11 w-full text-base">
              <a href={buildGoogleStartUrl(redirectTo)}>
                <LogIn aria-hidden="true" />
                Đăng nhập bằng Google
              </a>
            </Button>
          ) : (
            <Button size="lg" className="h-11 w-full text-base" disabled>
              <LogIn aria-hidden="true" />
              Đăng nhập bằng Google
            </Button>
          )}
          {!googleEnabled ? (
            <p className="text-sm leading-relaxed text-muted">
              Đăng nhập Google chưa được cấu hình ở môi trường này.
            </p>
          ) : null}
        </div>

        <p className="mt-6 text-sm text-muted">Tài khoản do Admin cấp trước.</p>

        {showDevTools ? (
          <div className="mt-6 border-t border-dashed border-line pt-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Wrench className="size-4 text-muted" aria-hidden="true" />
              Công cụ phát triển
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
              Đăng nhập nhanh bằng tài khoản đã provision ở local/test.
            </p>
            {devError ? (
              <div className="mt-3">
                <ErrorBanner message={devError} />
              </div>
            ) : null}
            <form
              className="mt-3 space-y-3"
              onSubmit={(event) => void handleSubmit(handleDevLogin)(event)}
              noValidate
            >
              <FormField
                label="Email tài khoản"
                htmlFor="dev-login-email"
                error={errors.email?.message}
              >
                <Input
                  id="dev-login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="admin@garena.vn"
                  {...register('email')}
                />
              </FormField>
              <Button type="submit" variant="secondary" className="w-full" loading={submitting}>
                Đăng nhập bằng tài khoản phát triển
              </Button>
            </form>
          </div>
        ) : null}
      </div>
    </AuthLayout>
  );
}
