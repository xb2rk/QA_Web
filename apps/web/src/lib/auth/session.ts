import { queryOptions, useQuery } from '@tanstack/react-query';
import type { AuthConfigResponse, MeResponse, UserDto } from '@aether/contracts';
import {
  apiClient,
  ApiRequestError,
  getApiErrorCode,
  getApiErrorDetails,
  getApiErrorMessage,
  throwOnApiError,
} from '@/lib/api/client';

// Re-export để các feature cũ import từ session không phải đổi hàng loạt;
// định nghĩa chuẩn nằm ở lib/api/client (tầng API dùng chung).
export { ApiRequestError, getApiErrorCode, getApiErrorDetails, getApiErrorMessage };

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
      getApiErrorDetails(result.error),
    );
  }

  return result.data;
}

export async function fetchAuthConfig(): Promise<AuthConfigResponse> {
  const result = await apiClient.GET('/auth/config');

  throwOnApiError(result.response, result.error, 'Không thể tải cấu hình đăng nhập.');
  if (!result.data) {
    throw new ApiRequestError('Không thể tải cấu hình đăng nhập.', result.response.status);
  }

  return result.data;
}

export async function updateMyDisplayName(displayName: string): Promise<UserDto> {
  const result = await apiClient.PATCH('/me/profile', { body: { displayName } });
  throwOnApiError(result.response, result.error, 'Không thể cập nhật tên hiển thị.');
  if (!result.data) {
    throw new ApiRequestError('Không thể cập nhật tên hiển thị.', result.response.status);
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
