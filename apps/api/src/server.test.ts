import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadApiEnv } from '@aether/config';
import { createDatabase } from '@aether/db';
import { describe, expect, it } from 'vitest';
import { buildServer, createBaseServer } from './server.js';

describe('API bootstrap', () => {
  it('returns 200 for the liveness endpoint', async () => {
    const app = createBaseServer();
    const response = await app.inject({ method: 'GET', url: '/health/live' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });

    await app.close();
  });

  it('sets security headers on API responses', async () => {
    const app = createBaseServer();
    const response = await app.inject({ method: 'GET', url: '/health/live' });

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('DENY');
    expect(response.headers['content-security-policy']).toContain("default-src 'self'");

    await app.close();
  });

  it('returns 404 for an unknown route', async () => {
    const app = createBaseServer();
    const response = await app.inject({ method: 'GET', url: '/api/v1/unknown' });

    expect(response.statusCode).toBe(404);

    await app.close();
  });

  it('serves the SPA and API 404 envelope when WEB_DIST_DIR is set', async () => {
    const distDir = await mkdtemp(join(tmpdir(), 'aether-spa-'));
    await writeFile(join(distDir, 'index.html'), '<html>ok</html>');
    const env = loadApiEnv({
      APP_ENV: 'production',
      PUBLIC_APP_URL: 'https://aether.example.com',
      DATABASE_URL: 'mysql://root@127.0.0.1:3306/aether',
      GOOGLE_CLIENT_ID: 'x',
      GOOGLE_CLIENT_SECRET: 'y',
      AUTH_COOKIE_SECURE: 'true',
      WEB_DIST_DIR: distDir,
    });
    const connection = createDatabase(env.DATABASE_URL);

    try {
      const app = await buildServer({ env, db: connection.db, identityProvider: null });

      const page = await app.inject({
        method: 'GET',
        url: '/',
        headers: { accept: 'text/html' },
      });
      expect(page.statusCode).toBe(200);
      expect(page.body).toContain('<html>ok</html>');
      expect(page.headers['content-security-policy']).toContain("default-src 'self'");

      const api404 = await app.inject({ method: 'GET', url: '/api/v1/unknown' });
      expect(api404.statusCode).toBe(404);
      expect(api404.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });

      await app.close();
    } finally {
      await connection.close();
      await rm(distDir, { recursive: true, force: true });
    }
  });
});
