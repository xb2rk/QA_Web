import { queryOptions } from '@tanstack/react-query';
import type {
  AccessRequestDto,
  AccessRequestListQuery,
  AdminUserDto,
  ApproveAccessRequestRequest,
  AuditListQuery,
  AuditLogEntry,
  RejectAccessRequestRequest,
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

export async function fetchAccessRequests(
  params: AccessRequestListQuery,
): Promise<ListResult<AccessRequestDto>> {
  const result = await apiClient.GET('/admin/access-requests', {
    params: { query: withoutUndefined(params) },
  });
  throwOnError(result.response, result.error, 'Không thể tải danh sách yêu cầu truy cập.');
  return result.data as ListResult<AccessRequestDto>;
}

export function accessRequestsQueryOptions(params: AccessRequestListQuery) {
  return queryOptions({
    queryKey: ['admin', 'access-requests', params],
    queryFn: () => fetchAccessRequests(params),
  });
}

export async function approveAccessRequest(
  requestId: string,
  input: ApproveAccessRequestRequest,
): Promise<AccessRequestDto> {
  const result = await apiClient.POST('/admin/access-requests/{requestId}/approve', {
    params: { path: { requestId } },
    body: withoutUndefined(input),
  });
  throwOnError(result.response, result.error, 'Không thể duyệt yêu cầu truy cập.');
  return result.data as AccessRequestDto;
}

export async function rejectAccessRequest(
  requestId: string,
  input: RejectAccessRequestRequest,
): Promise<AccessRequestDto> {
  const result = await apiClient.POST('/admin/access-requests/{requestId}/reject', {
    params: { path: { requestId } },
    body: withoutUndefined(input),
  });
  throwOnError(result.response, result.error, 'Không thể từ chối yêu cầu truy cập.');
  return result.data as AccessRequestDto;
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
