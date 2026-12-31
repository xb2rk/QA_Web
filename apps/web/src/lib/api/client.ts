import createClient from 'openapi-fetch';
import { webEnv } from '@/lib/env';
import type { paths } from './generated';

export const apiBaseUrl = webEnv.VITE_API_BASE_URL;

export const apiClient = createClient<paths>({
  baseUrl: apiBaseUrl,
});
