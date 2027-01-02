import type {
  RequestFacets,
  RequestKind,
  RequestPriority,
  RequestSort,
  RequestStatus,
} from '@aether/contracts';
import {
  requestKindSchema,
  requestPrioritySchema,
  requestSortSchema,
  requestStatusSchema,
} from '@aether/contracts';
import { z } from 'zod';

export interface RequestListParams {
  q?: string | undefined;
  kind?: RequestKind | undefined;
  status?: RequestStatus | undefined;
  priority?: RequestPriority | undefined;
  projectId?: string | undefined;
  mine: boolean;
  openOnly: boolean;
  sort: RequestSort;
  page: number;
  pageSize: number;
}

export const DEFAULT_REQUEST_LIST_PARAMS: RequestListParams = {
  mine: false,
  openOnly: true,
  sort: 'priority',
  page: 1,
  pageSize: 20,
};

export function withRequestListDefaults(partial: Partial<RequestListParams>): RequestListParams {
  return { ...DEFAULT_REQUEST_LIST_PARAMS, ...partial };
}

export interface KindTab {
  key: 'all' | RequestKind;
  label: string;
  count: number;
}

export function buildKindTabs(facets: RequestFacets | undefined): KindTab[] {
  const qa = facets?.byKind.qa ?? 0;
  const server = facets?.byKind.server ?? 0;
  return [
    { key: 'all', label: 'Tất cả', count: qa + server },
    { key: 'qa', label: 'QA', count: qa },
    { key: 'server', label: 'Server', count: server },
  ];
}

export type RequestFilterKey = 'status' | 'priority' | 'project' | 'mine' | 'openOnly' | 'sort';

export function getActiveFilterKeys(
  params: RequestListParams,
  options: { includeProjectFilter: boolean },
): RequestFilterKey[] {
  const keys: RequestFilterKey[] = [];
  if (params.status) keys.push('status');
  if (params.priority) keys.push('priority');
  if (options.includeProjectFilter && params.projectId) keys.push('project');
  if (params.mine) keys.push('mine');
  if (!params.status && !params.openOnly) keys.push('openOnly');
  if (params.sort !== 'priority') keys.push('sort');
  return keys;
}

const booleanSearchSchema = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional();

/** Search params trên URL của danh sách yêu cầu; mặc định áp ở `requestListParamsFromSearch`. */
export const requestListSearchSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    q: z.string().trim().max(120).optional(),
    kind: requestKindSchema.optional(),
    status: requestStatusSchema.optional(),
    priority: requestPrioritySchema.optional(),
    projectId: z.uuid().optional(),
    mine: booleanSearchSchema,
    openOnly: booleanSearchSchema,
    sort: requestSortSchema.optional(),
  })
  .strict()
  .refine((value) => !(value.status && value.openOnly), {
    message: 'Chọn một cách lọc trạng thái.',
    path: ['status'],
  });

export type RequestListSearch = z.infer<typeof requestListSearchSchema>;

export function requestListParamsFromSearch(search: RequestListSearch): RequestListParams {
  return withRequestListDefaults({
    q: search.q,
    kind: search.kind,
    status: search.status,
    priority: search.priority,
    projectId: search.projectId,
    mine: search.mine ?? false,
    openOnly: search.status ? false : (search.openOnly ?? true),
    sort: search.sort ?? 'priority',
    page: search.page,
    pageSize: search.pageSize,
  });
}

export interface RequestListSearchOut {
  page: number;
  pageSize: number;
  q?: string | undefined;
  kind?: RequestKind | undefined;
  status?: RequestStatus | undefined;
  priority?: RequestPriority | undefined;
  projectId?: string | undefined;
  mine?: boolean | undefined;
  openOnly?: boolean | undefined;
  sort?: RequestSort | undefined;
}

export function requestListSearchFromParams(
  params: RequestListParams,
  options: { includeProjectSearch: boolean },
): RequestListSearchOut {
  return {
    page: params.page,
    pageSize: params.pageSize,
    q: params.q || undefined,
    kind: params.kind,
    status: params.status,
    priority: params.priority,
    projectId: options.includeProjectSearch ? params.projectId : undefined,
    mine: params.mine || undefined,
    // Mặc định của web là đang mở nên chỉ ghi tường minh khi tắt hẳn.
    openOnly: !params.status && !params.openOnly ? false : undefined,
    sort: params.sort === 'priority' ? undefined : params.sort,
  };
}

export type RequestApiQuery = {
  page: number;
  pageSize: number;
  q?: string | undefined;
  kind?: RequestKind | undefined;
  status?: RequestStatus | undefined;
  priority?: RequestPriority | undefined;
  projectId?: string | undefined;
  mine?: 'true' | undefined;
  openOnly?: 'true' | undefined;
  sort: RequestSort;
};

export function toRequestApiQuery(
  params: RequestListParams,
  options: { scopedProjectId?: string | undefined },
): RequestApiQuery {
  return {
    page: params.page,
    pageSize: params.pageSize,
    q: params.q || undefined,
    kind: params.kind,
    status: params.status,
    priority: params.priority,
    projectId: options.scopedProjectId ? undefined : params.projectId,
    mine: params.mine ? 'true' : undefined,
    // Trạng thái cụ thể thay thế openOnly (API từ chối gửi cả hai).
    openOnly: params.openOnly && !params.status ? 'true' : undefined,
    sort: params.sort,
  };
}
