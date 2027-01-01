import { queryOptions, useQuery } from '@tanstack/react-query';
import type { AuthConfigResponse, MeResponse, UserDto } from '@aether/contracts';
import { apiClient } from '@/lib/api/client';

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

function readNestedString(value: unknown, parentKey: string, childKey: string): string | null {
  if (!value || typeof value !== 'object' || !(parentKey in value)) return null;
  const parent = (value as Record<string, unknown>)[parentKey];
  if (!parent || typeof parent !== 'object' || !(childKey in parent)) return null;
  const child = (parent as Record<string, unknown>)[childKey];
  return typeof child === 'string' ? child : null;
}

export function getApiErrorCode(error: unknown): string | null {
  return readNestedString(error, 'error', 'code');
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
  return readNestedString(error, 'error', 'message') ?? fallback;
}

export async function fetchSession(): Promise<MeResponse | null> {
  const result = await apiClient.GET('/me');

  if (result.response.status === 401) {
    return null;
  }

  if (!result.response.ok || !result.data) {
    throw new ApiRequestError(
      getApiErrorMessage(result.error, 'Không thể tải phiên đăng nhập.'),
      result.response.status,
      getApiErrorCode(result.error),
    );
  }

  return result.data;
}

export async function fetchAuthConfig(): Promise<AuthConfigResponse> {
  const result = await apiClient.GET('/auth/config');

  if (!result.response.ok || !result.data) {
    throw new ApiRequestError(
      getApiErrorMessage(result.error, 'Không thể tải cấu hình đăng nhập.'),
      result.response.status,
      getApiErrorCode(result.error),
    );
  }

  return result.data;
}

export async function updateMyDisplayName(displayName: string): Promise<UserDto> {
  const result = await apiClient.PATCH('/me/profile', { body: { displayName } });
  if (!result.response.ok || !result.data) {
    throw new ApiRequestError(
      getApiErrorMessage(result.error, 'Không thể cập nhật tên hiển thị.'),
      result.response.status,
      getApiErrorCode(result.error),
    );
  }
  return result.data as UserDto;
}

export const sessionQueryKey = ['session', 'me'] as const;

export const sessionQueryOptions = queryOptions({
  queryKey: sessionQueryKey,
  queryFn: fetchSession,
  retry: false,
  // Dùng mặc định toàn cục (stale 30s, không refetch khi focus cửa sổ) để alt-tab
  // không gây cảm giác tải lại trang. Mutation đổi quyền của chính người dùng
  // tự invalidate query này; API luôn kiểm tra lại quyền từ DB mỗi request.
});

export const authConfigQueryOptions = queryOptions({
  queryKey: ['auth', 'config'] as const,
  queryFn: fetchAuthConfig,
  retry: false,
  staleTime: 60_000,
});

export function useSession() {
  const query = useQuery(sessionQueryOptions);
  return {
    me: query.data ?? null,
    isLoading: query.isPending,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useAuthConfig() {
  const query = useQuery(authConfigQueryOptions);
  return {
    config: query.data ?? null,
    isLoading: query.isPending,
    isError: query.isError,
  };
}
