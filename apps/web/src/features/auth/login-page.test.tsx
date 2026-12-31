// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { apiErrorMessages } from '@aether/contracts';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getLoginErrorMessage, LoginPage } from './login-page';

const envState = vi.hoisted(() => ({ debug: false }));

vi.mock('@/lib/env', () => ({
  webEnv: {
    get VITE_ENABLE_DEBUG() {
      return envState.debug;
    },
    VITE_API_BASE_URL: '/api/v1',
  },
}));

const authState = vi.hoisted(() => ({
  config: { googleLoginEnabled: true, devLoginEnabled: true } as {
    googleLoginEnabled: boolean;
    devLoginEnabled: boolean;
  } | null,
}));

vi.mock('@/lib/auth/session', () => ({
  useAuthConfig: () => ({
    config: authState.config,
    isLoading: false,
    isError: false,
  }),
  getApiErrorMessage: (_error: unknown, fallback: string) => fallback,
}));

describe('LoginPage', () => {
  beforeEach(() => {
    envState.debug = false;
    authState.config = { googleLoginEnabled: true, devLoginEnabled: true };
  });

  afterEach(() => {
    cleanup();
  });

  it('maps known error codes to Vietnamese messages and hides unknown codes', () => {
    expect(getLoginErrorMessage('AUTH_ACCOUNT_LOCKED')).toBe(apiErrorMessages.AUTH_ACCOUNT_LOCKED);
    expect(getLoginErrorMessage('SOMETHING_UNKNOWN')).toBe(
      'Không thể đăng nhập. Vui lòng thử lại.',
    );
    expect(getLoginErrorMessage(undefined)).toBeNull();
  });

  it('renders the Google button, note and error message without dev tools outside debug builds', () => {
    render(<LoginPage errorCode="AUTH_ACCOUNT_NOT_PROVISIONED" redirectTo="/requests" />);

    expect(screen.getByRole('heading', { level: 1, name: 'Đăng nhập' })).toBeInTheDocument();
    expect(screen.getByText(/Dùng tài khoản Google/)).toHaveTextContent(
      'Dùng tài khoản Google @garena.vn.',
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      apiErrorMessages.AUTH_ACCOUNT_NOT_PROVISIONED,
    );
    expect(screen.getByRole('link', { name: 'Đăng nhập bằng Google' })).toHaveAttribute(
      'href',
      '/api/v1/auth/google/start?returnTo=%2Frequests',
    );
    expect(screen.getByText('Tài khoản do Admin cấp trước.')).toBeInTheDocument();
    expect(screen.queryByText('Công cụ phát triển')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Email tài khoản')).not.toBeInTheDocument();
  });

  it('disables Google login with an explanation when the server has no Google config', () => {
    authState.config = { googleLoginEnabled: false, devLoginEnabled: false };
    render(<LoginPage />);

    expect(screen.getByRole('button', { name: 'Đăng nhập bằng Google' })).toBeDisabled();
    expect(screen.queryByRole('link', { name: 'Đăng nhập bằng Google' })).not.toBeInTheDocument();
    expect(
      screen.getByText('Đăng nhập Google chưa được cấu hình ở môi trường này.'),
    ).toBeInTheDocument();
  });

  it('shows dev tools only when both the build flag and server flag allow it', () => {
    envState.debug = true;
    authState.config = { googleLoginEnabled: true, devLoginEnabled: false };
    const { rerender } = render(<LoginPage />);
    expect(screen.queryByText('Công cụ phát triển')).not.toBeInTheDocument();

    authState.config = { googleLoginEnabled: true, devLoginEnabled: true };
    rerender(<LoginPage />);
    expect(screen.getByText('Công cụ phát triển')).toBeInTheDocument();
    expect(screen.getByLabelText('Email tài khoản')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Đăng nhập bằng tài khoản phát triển' }),
    ).toBeInTheDocument();
  });

  it('validates the dev login email in Vietnamese', async () => {
    envState.debug = true;
    authState.config = { googleLoginEnabled: true, devLoginEnabled: true };
    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText('Email tài khoản'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập bằng tài khoản phát triển' }));

    expect(await screen.findByText('Vui lòng nhập email.')).toBeInTheDocument();
  });
});
