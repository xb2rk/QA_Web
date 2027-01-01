import { queryOptions } from '@tanstack/react-query';
import type { MemberDirectoryEntry, PaginationQuery } from '@aether/contracts';
import { apiClient, withoutUndefined, type ListResult } from '@/lib/api/client';
import { ApiRequestError, getApiErrorCode, getApiErrorMessage } from '@/lib/auth/session';

export async function fetchMemberDirectory(
  params: PaginationQuery,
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

export function memberDirectoryQueryOptions(params: PaginationQuery) {
  return queryOptions({
    queryKey: ['members', params],
    queryFn: () => fetchMemberDirectory(params),
  });
}
