import type { Capability, MeResponse } from '@aether/contracts';

export function hasPermission(me: MeResponse | null, capability: Capability): boolean {
  return me?.permissions.includes(capability) ?? false;
}

export function safeRedirect(value: string | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return '/';
  }
  return value;
}

export function buildGoogleStartUrl(returnTo: string | undefined): string {
  const safe = safeRedirect(returnTo);
  const params = new URLSearchParams();
  if (safe !== '/') {
    params.set('returnTo', safe);
  }
  const query = params.toString();
  return `/api/v1/auth/google/start${query ? `?${query}` : ''}`;
}
