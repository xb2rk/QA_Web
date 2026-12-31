import createClient from 'openapi-fetch';
import type { paths } from './generated';

export const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

export const apiClient = createClient<paths>({
  baseUrl: apiBaseUrl,
});
