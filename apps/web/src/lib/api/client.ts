import createClient from 'openapi-fetch';
import { webEnv } from '@/lib/env';
import type { paths } from './generated';

export const apiBaseUrl = webEnv.VITE_API_BASE_URL;

export const apiClient = createClient<paths>({
  baseUrl: apiBaseUrl,
});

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
