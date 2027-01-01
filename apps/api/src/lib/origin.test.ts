import { loadApiEnv, type ApiEnv, type EnvSource } from '@aether/config';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { isAllowedOrigin, registerOriginGuard } from './origin.js';

const DEV_BASE: EnvSource = {
  APP_ENV: 'development',
  PUBLIC_APP_URL: 'http://localhost:3000',
  DATABASE_URL: 'mysql://aether:aether@127.0.0.1:3306/aether',
  AUTH_COOKIE_SECURE: 'false',
  DEV_AUTH_ENABLED: 'true',
  DEBUG_TOOLS_ENABLED: 'true',
  OPENAPI_ENABLED: 'true',
};

const PROD_BASE: EnvSource = {
  APP_ENV: 'production',
  PUBLIC_APP_URL: 'https://aether.example.com',
  DATABASE_URL: 'mysql://aether:secret@db:3306/aether',
  GOOGLE_CLIENT_ID: 'client-id',
  GOOGLE_CLIENT_SECRET: 'client-secret',
  AUTH_COOKIE_SECURE: 'true',
};

function makeEnv(overrides: EnvSource = {}): ApiEnv {
  return loadApiEnv({ ...DEV_BASE, ...overrides });
}

describe('isAllowedOrigin', () => {
  it('allows the configured public origin in every environment', () => {
    expect(isAllowedOrigin('http://localhost:3000', makeEnv())).toBe(true);
    expect(isAllowedOrigin('https://aether.example.com', loadApiEnv(PROD_BASE))).toBe(true);
  });

  it('allows private-network origins on the same protocol and port outside production', () => {
    const env = makeEnv();
    expect(isAllowedOrigin('http://192.168.1.20:3000', env)).toBe(true);
    expect(isAllowedOrigin('http://10.0.0.5:3000', env)).toBe(true);
    expect(isAllowedOrigin('http://172.16.0.9:3000', env)).toBe(true);
    expect(isAllowedOrigin('http://100.100.1.2:3000', env)).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:3000', env)).toBe(true);
  });

  it('rejects public hosts, wrong ports, and wrong protocols in development', () => {
    const env = makeEnv();
    expect(isAllowedOrigin('https://evil.example.com', env)).toBe(false);
    expect(isAllowedOrigin('http://8.8.8.8:3000', env)).toBe(false);
    expect(isAllowedOrigin('http://172.32.0.1:3000', env)).toBe(false);
    expect(isAllowedOrigin('http://192.168.1.20:9999', env)).toBe(false);
    expect(isAllowedOrigin('https://192.168.1.20:3000', env)).toBe(false);
    expect(isAllowedOrigin(undefined, env)).toBe(false);
    expect(isAllowedOrigin('not-a-url', env)).toBe(false);
  });

  it('keeps production strict unless the origin is explicitly listed', () => {
    const prod = loadApiEnv(PROD_BASE);
    expect(isAllowedOrigin('https://192.168.1.20', prod)).toBe(false);

    const prodWithList = loadApiEnv({
      ...PROD_BASE,
      ALLOWED_ORIGINS: 'https://app.example.com',
    });
    expect(isAllowedOrigin('https://app.example.com', prodWithList)).toBe(true);
    expect(isAllowedOrigin('https://other.example.com', prodWithList)).toBe(false);
  });
});

describe('registerOriginGuard', () => {
  let app: FastifyInstance | null = null;

  afterEach(async () => {
    await app?.close();
    app = null;
  });

  async function buildApp(env: ApiEnv): Promise<FastifyInstance> {
    app = Fastify();
    registerOriginGuard(app, env);
    app.post('/probe', async () => ({ ok: true }));
    app.get('/probe', async () => ({ ok: true }));
    await app.ready();
    return app;
  }

  it('lets a phone on the LAN POST in development', async () => {
    const instance = await buildApp(makeEnv());
    const response = await instance.inject({
      method: 'POST',
      url: '/probe',
      headers: { origin: 'http://192.168.1.20:3000' },
    });
    expect(response.statusCode).toBe(200);
  });

  it('rejects foreign origins and missing Origin on writes but allows reads', async () => {
    const instance = await buildApp(makeEnv());

    const foreign = await instance.inject({
      method: 'POST',
      url: '/probe',
      headers: { origin: 'https://evil.example.com' },
    });
    expect(foreign.statusCode).toBe(403);

    const missing = await instance.inject({ method: 'POST', url: '/probe' });
    expect(missing.statusCode).toBe(403);

    const read = await instance.inject({ method: 'GET', url: '/probe' });
    expect(read.statusCode).toBe(200);
  });
});
