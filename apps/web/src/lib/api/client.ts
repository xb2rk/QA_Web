import createClient from 'openapi-fetch';
import { webEnv } from '@/lib/env';
import type { paths } from './generated';

export const apiBaseUrl = webEnv.VITE_API_BASE_URL;

export const apiClient = createClient<paths>({
  baseUrl: apiBaseUrl,
});

/** Lỗi API đã chuẩn hoá ở web: giữ cả status, mã lỗi và `details` nghiệp vụ để UI hiển thị đúng lý do (vd fieldErrors, revision hiện tại). */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly details: Record<string, unknown> | undefined;

  constructor(
    message: string,
    status: number,
    code: string | null = null,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function readNestedString(value: unknown, parentKey: string, childKey: string): string | null {
  if (!value || typeof value !== 'object' || !(parentKey in value)) return null;
  const parent = (value as Record<string, unknown>)[parentKey];
  if (!parent || typeof parent !== 'object' || !(childKey in parent)) return null;
  const child = (parent as Record<string, unknown>)[childKey];
  return typeof child === 'string' ? child : null;
}

function readNestedDetails(
  value: unknown,
  parentKey: string,
  childKey: string,
): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || !(parentKey in value)) return undefined;
  const parent = (value as Record<string, unknown>)[parentKey];
  if (!parent || typeof parent !== 'object' || !(childKey in parent)) return undefined;
  const child = (parent as Record<string, unknown>)[childKey];
  if (!child || typeof child !== 'object' || Array.isArray(child)) return undefined;
  return child as Record<string, unknown>;
}

export function getApiErrorCode(error: unknown): string | null {
  return readNestedString(error, 'error', 'code');
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
  return readNestedString(error, 'error', 'message') ?? fallback;
}

/** `details` chỉ được tin ở mức đã parse phòng thủ; nơi dùng phải tự kiểm tra từng khóa trước khi hiển thị. */
export function getApiErrorDetails(error: unknown): Record<string, unknown> | undefined {
  return readNestedDetails(error, 'error', 'details');
}

/** Helper dùng chung cho mọi feature: response lỗi thì ném ApiRequestError mang đủ code/details. */
export function throwOnApiError(
  response: { ok: boolean; status: number },
  error: unknown,
  fallback: string,
): void {
  if (response.ok) return;
  throw new ApiRequestError(
    getApiErrorMessage(error, fallback),
    response.status,
    getApiErrorCode(error),
    getApiErrorDetails(error),
  );
}

type WithoutUndefined<T> = {
  [K in keyof T as undefined extends T[K] ? K : never]?: Exclude<T[K], undefined>;
} & {
  [K in keyof T as undefined extends T[K] ? never : K]: T[K];
};

export interface ListResult<Item> {
  items: Item[];
  total: number;
  page: number;
  pageSize: number;
}

/** Loại bỏ khóa undefined để biên openapi-fetch (exactOptionalPropertyTypes) chấp nhận object lọc. */
export function withoutUndefined<T extends Record<string, unknown>>(value: T): WithoutUndefined<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as WithoutUndefined<T>;
}
