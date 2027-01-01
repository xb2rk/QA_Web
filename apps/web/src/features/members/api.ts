import { queryOptions } from '@tanstack/react-query';
import type {
  MemberDirectoryDetail,
  MemberDirectoryEntry,
  MemberDirectoryListQuery,
} from '@aether/contracts';
import { apiClient, withoutUndefined, type ListResult } from '@/lib/api/client';
import { ApiRequestError, getApiErrorCode, getApiErrorMessage } from '@/lib/auth/session';

export async function fetchMemberDirectory(
  params: MemberDirectoryListQuery,
): Promise<ListResult<MemberDirectoryEntry>> {
  const result = await apiClient.GET('/members', {
    params: { query: withoutUndefined(params) },
  });
  if (!result.response.ok || !result.data) {
    throw new ApiRequestError(
      getApiErrorMessage(result.error, 'Không thể tải danh bạ thành viên.'),
      result.response.status,
      getApiErrorCode(result.error),
    );
  }
  return result.data as ListResult<MemberDirectoryEntry>;
}

export function memberDirectoryQueryOptions(params: MemberDirectoryListQuery) {
  return queryOptions({
    queryKey: ['members', params],
    queryFn: () => fetchMemberDirectory(params),
  });
}

export async function fetchMemberDetail(userId: string): Promise<MemberDirectoryDetail> {
  const result = await apiClient.GET('/members/{userId}', {
    params: { path: { userId } },
  });
  if (!result.response.ok || !result.data) {
    throw new ApiRequestError(
      getApiErrorMessage(result.error, 'Không thể tải thông tin thành viên.'),
      result.response.status,
      getApiErrorCode(result.error),
    );
  }
  return result.data as MemberDirectoryDetail;
}

export function memberDetailQueryOptions(userId: string | null) {
  return queryOptions({
    queryKey: ['members', 'detail', userId],
    queryFn: () => fetchMemberDetail(userId!),
    enabled: userId !== null,
  });
}
