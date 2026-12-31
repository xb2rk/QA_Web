function readString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

const debugFlag = readString(import.meta.env.VITE_ENABLE_DEBUG);
const apiBaseUrl = readString(import.meta.env.VITE_API_BASE_URL);

export const webEnv = {
  VITE_ENABLE_DEBUG: debugFlag === 'true',
  VITE_API_BASE_URL: apiBaseUrl && apiBaseUrl.length > 0 ? apiBaseUrl : '/api/v1',
} as const;
