import type { ApiEnv } from '@aether/config';
import type { FastifyInstance } from 'fastify';
import { authError } from './errors.js';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Host thuộc loopback hoặc mạng riêng: localhost, IPv4 private
 * (10/8, 172.16/12, 192.168/16), dải CGNAT 100.64/10 (Tailscale) và ::1.
 */
export function isPrivateOrLoopbackHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  if (host === '::1') return true;

  const parts = host.split('.');
  if (parts.length !== 4) return false;
  const octets = parts.map((part) => (/^\d+$/.test(part) ? Number(part) : Number.NaN));
  if (octets.some((octet) => Number.isNaN(octet) || octet < 0 || octet > 255)) return false;
  const [a, b] = octets as [number, number, number, number];
  return (
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

/**
 * Origin được chấp nhận cho request ghi:
 * - đúng origin cấu hình (`PUBLIC_APP_URL`) hoặc có trong `ALLOWED_ORIGINS`;
 * - ngoài production: thêm origin mạng riêng/loopback có cùng giao thức và
 *   cổng với `PUBLIC_APP_URL` (điện thoại test qua LAN/`--host`, Tailscale).
 * Production không dùng ngoại lệ mạng riêng.
 */
export function isAllowedOrigin(origin: string | undefined, env: ApiEnv): boolean {
  if (!origin) return false;

  let candidate: URL;
  try {
    candidate = new URL(origin);
  } catch {
    return false;
  }

  const expected = new URL(env.PUBLIC_APP_URL);
  if (candidate.origin === expected.origin) return true;
  if (env.ALLOWED_ORIGINS.includes(candidate.origin)) return true;
  if (env.APP_ENV === 'production') return false;

  return (
    candidate.protocol === expected.protocol &&
    candidate.port === expected.port &&
    isPrivateOrLoopbackHostname(candidate.hostname)
  );
}

export function registerOriginGuard(app: FastifyInstance, env: ApiEnv): void {
  app.addHook('onRequest', async (request) => {
    if (!UNSAFE_METHODS.has(request.method)) {
      return;
    }

    if (!isAllowedOrigin(request.headers.origin, env)) {
      throw authError('AUTH_ORIGIN_INVALID', 403);
    }
  });
}
