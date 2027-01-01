import { queryOptions } from '@tanstack/react-query';
import type {
  AdminUserDto,
  AuditListQuery,
  AuditLogEntry,
  PaginationQuery,
  ProvisionUserRequest,
  SystemRole,
  UpdateAdminUserRequest,
  UserStatus,
} from '@aether/contracts';
import { apiClient, withoutUndefined, type ListResult } from '@/lib/api/client';
import { ApiRequestError, getApiErrorCode, getApiErrorMessage } from '@/lib/auth/session';

function throwOnError(response: Response, error: unknown, fallback: string): void {
  if (response.ok) return;
  throw new ApiRequestError(
    getApiErrorMessage(error, fallback),
    response.status,
    getApiErrorCode(error),
  );
}

export type AdminUserListParams = PaginationQuery & {
  status?: UserStatus | undefined;
  systemRole?: SystemRole | undefined;
};

export async function fetchAdminUsers(
  params: AdminUserListParams,
): Promise<ListResult<AdminUserDto>> {
  const result = await apiClient.GET('/admin/users', {
    params: { query: withoutUndefined(params) },
  });
  throwOnError(result.response, result.error, 'Không thể tải danh sách tài khoản.');
  return result.data as ListResult<AdminUserDto>;
}

export function adminUsersQueryOptions(params: AdminUserListParams) {
  return queryOptions({
    queryKey: ['admin', 'users', params],
    queryFn: () => fetchAdminUsers(params),
  });
}

export async function provisionUser(input: ProvisionUserRequest): Promise<AdminUserDto> {
  const result = await apiClient.POST('/admin/users', { body: withoutUndefined(input) });
  throwOnError(result.response, result.error, 'Không thể cấp tài khoản.');
  return result.data as AdminUserDto;
}

export async function updateAdminUser(
  userId: string,
  input: UpdateAdminUserRequest,
): Promise<AdminUserDto> {
  const result = await apiClient.PATCH('/admin/users/{userId}', {
    params: { path: { userId } },
    body: withoutUndefined(input),
  });
  throwOnError(result.response, result.error, 'Không thể cập nhật tài khoản.');
  return result.data as AdminUserDto;
}

export async function lockAdminUser(userId: string): Promise<AdminUserDto> {
  const result = await apiClient.POST('/admin/users/{userId}/lock', {
    params: { path: { userId } },
  });
  throwOnError(result.response, result.error, 'Không thể khóa tài khoản.');
  return result.data as AdminUserDto;
}

export async function unlockAdminUser(userId: string): Promise<AdminUserDto> {
  const result = await apiClient.POST('/admin/users/{userId}/unlock', {
    params: { path: { userId } },
  });
  throwOnError(result.response, result.error, 'Không thể mở khóa tài khoản.');
  return result.data as AdminUserDto;
}

export async function fetchAuditEntries(
  params: AuditListQuery,
): Promise<ListResult<AuditLogEntry>> {
  const result = await apiClient.GET('/admin/audit', {
    params: { query: withoutUndefined(params) },
  });
  throwOnError(result.response, result.error, 'Không thể tải nhật ký kiểm toán.');
  return result.data as ListResult<AuditLogEntry>;
}

export function auditQueryOptions(params: AuditListQuery) {
  return queryOptions({
    queryKey: ['admin', 'audit', params],
    queryFn: () => fetchAuditEntries(params),
  });
}
