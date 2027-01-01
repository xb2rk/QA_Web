import { describe, expect, it } from 'vitest';
import { ConfigError, loadApiEnv, loadWebEnv, type EnvSource } from './env.js';

const baseEnv: EnvSource = {
  APP_ENV: 'development',
  PORT: '3001',
  PUBLIC_APP_URL: 'http://localhost:3000',
  DATABASE_URL: 'mysql://aether:aether@127.0.0.1:3306/aether',
  AUTH_COOKIE_SECURE: 'false',
  DEV_AUTH_ENABLED: 'true',
  DEBUG_TOOLS_ENABLED: 'true',
  OPENAPI_ENABLED: 'true',
};

const productionEnv: EnvSource = {
  APP_ENV: 'production',
  PUBLIC_APP_URL: 'https://aether.example.com',
  DATABASE_URL: 'mysql://aether:secret@db:3306/aether',
  GOOGLE_CLIENT_ID: 'client-id',
  GOOGLE_CLIENT_SECRET: 'client-secret',
  AUTH_COOKIE_SECURE: 'true',
  DEV_AUTH_ENABLED: 'false',
  DEBUG_TOOLS_ENABLED: 'false',
  OPENAPI_ENABLED: 'false',
};

describe('loadApiEnv', () => {
  it('loads a valid local config with safe defaults', () => {
    const env = loadApiEnv(baseEnv);

    expect(env.PORT).toBe(3001);
    expect(env.SESSION_TTL_HOURS).toBe(168);
    expect(env.ALLOWED_EMAIL_DOMAIN).toBe('garena.vn');
    expect(env.GOOGLE_REDIRECT_URI).toBe('http://localhost:3000/api/v1/auth/google/callback');
    expect(env.DEV_AUTH_ENABLED).toBe(true);
  });

  it('treats blank Google credentials in .env.example as unset locally', () => {
    const env = loadApiEnv({
      ...baseEnv,
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
    });

    expect(env.GOOGLE_CLIENT_ID).toBeUndefined();
    expect(env.GOOGLE_CLIENT_SECRET).toBeUndefined();
  });

  it('normalizes the allowed email domain', () => {
    const env = loadApiEnv({ ...baseEnv, ALLOWED_EMAIL_DOMAIN: ' @Garena.VN ' });

    expect(env.ALLOWED_EMAIL_DOMAIN).toBe('garena.vn');
  });

  it('rejects production without Google credentials', () => {
    expect(() =>
      loadApiEnv({ ...productionEnv, GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' }),
    ).toThrow(ConfigError);
  });

  it('rejects debug/dev auth and insecure cookie in production', () => {
    expect(() =>
      loadApiEnv({
        ...productionEnv,
        AUTH_COOKIE_SECURE: 'false',
        DEV_AUTH_ENABLED: 'true',
        DEBUG_TOOLS_ENABLED: 'true',
      }),
    ).toThrow(/AUTH_COOKIE_SECURE/);
  });

  it('rejects a partial Google configuration', () => {
    expect(() => loadApiEnv({ ...baseEnv, GOOGLE_CLIENT_ID: 'client-id' })).toThrow(
      /GOOGLE_CLIENT_SECRET/,
    );
  });

  it('parses ALLOWED_ORIGINS as a trimmed, deduplicated origin list', () => {
    const env = loadApiEnv({
      ...baseEnv,
      ALLOWED_ORIGINS:
        ' http://192.168.1.20:3000, https://phone.example.com ,http://192.168.1.20:3000 ',
    });

    expect(env.ALLOWED_ORIGINS).toEqual(['http://192.168.1.20:3000', 'https://phone.example.com']);
    expect(loadApiEnv(baseEnv).ALLOWED_ORIGINS).toEqual([]);
  });

  it('rejects malformed allowed origins and http origins in production', () => {
    expect(() => loadApiEnv({ ...baseEnv, ALLOWED_ORIGINS: 'không-phải-url' })).toThrow(
      /ALLOWED_ORIGINS/,
    );
    expect(() =>
      loadApiEnv({ ...productionEnv, ALLOWED_ORIGINS: 'http://app.example.com' }),
    ).toThrow(/ALLOWED_ORIGINS/);
  });

  it('rejects a non-MySQL database URL', () => {
    expect(() => loadApiEnv({ ...baseEnv, DATABASE_URL: 'postgres://localhost/aether' })).toThrow(
      /DATABASE_URL/,
    );
  });
});

describe('loadWebEnv', () => {
  it('defaults debug off and keeps the API base path', () => {
    expect(loadWebEnv({})).toEqual({ VITE_ENABLE_DEBUG: false, VITE_API_BASE_URL: '/api/v1' });
  });
});
