import type { Capability, MeResponse } from '@aether/contracts';

export function hasPermission(me: MeResponse | null, capability: Capability): boolean {
  return me?.permissions.includes(capability) ?? false;
}

export function projectAccess(me: MeResponse | null, projectId: string) {
  return me?.projects.find((project) => project.id === projectId) ?? null;
}

/**
 * Vai trò hệ thống có phạm vi toàn workspace (điểm gom duy nhất phía web;
 * phía API dùng `hasGlobalScope` trong `@aether/access`).
 */
export function hasGlobalRole(me: MeResponse | null): boolean {
  return me?.user.systemRole === 'admin' || me?.user.systemRole === 'qa';
}

/**
 * Quyền hiệu lực trong một dự án. Khi là thành viên chỉ tin quyền của
 * chính dự án đó (đã gồm quyền hệ thống); khi không phải thành viên,
 * chỉ Admin/QA hệ thống mới được dùng hợp nhất toàn cục của `/me`
 * (tránh rò quyền từ dự án khác qua tập quyền hợp nhất).
 */
export function hasProjectPermission(
  me: MeResponse | null,
  projectId: string,
  capability: Capability,
): boolean {
  if (!me) return false;
  const access = projectAccess(me, projectId);
  if (access) return access.permissions.includes(capability);
  if (!hasGlobalRole(me)) return false;
  return me.permissions.includes(capability);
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
