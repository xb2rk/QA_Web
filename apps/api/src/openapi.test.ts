import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadApiEnv } from '@aether/config';
import { createDatabase } from '@aether/db';
import { describe, expect, it } from 'vitest';
import { buildOpenApiDocument } from './openapi.js';
import { buildServer } from './server.js';

const committedDocumentPath = fileURLToPath(
  new URL('../../web/src/lib/api/openapi.json', import.meta.url),
);

function makeOpenApiServerEnv(overrides: Record<string, string> = {}) {
  return loadApiEnv({
    APP_ENV: 'development',
    PUBLIC_APP_URL: 'http://localhost:3000',
    DATABASE_URL: 'mysql://root@127.0.0.1:3306/aether',
    AUTH_COOKIE_SECURE: 'false',
    DEV_AUTH_ENABLED: 'true',
    DEBUG_TOOLS_ENABLED: 'true',
    OPENAPI_ENABLED: 'true',
    ...overrides,
  });
}

describe('OpenAPI contract', () => {
  it('matches the committed openapi.json used to generate the web client', async () => {
    const document = await buildOpenApiDocument();
    const committed = JSON.parse(readFileSync(committedDocumentPath, 'utf8')) as unknown;

    expect(document).toEqual(committed);
  });

  it('exposes the docs endpoint only when OpenAPI is enabled outside production', async () => {
    const connection = createDatabase('mysql://root@127.0.0.1:3306/aether');

    try {
      const enabledApp = await buildServer({
        env: makeOpenApiServerEnv(),
        db: connection.db,
        identityProvider: null,
      });
      const enabled = await enabledApp.inject({ method: 'GET', url: '/api/v1/openapi.json' });
      expect(enabled.statusCode).toBe(200);
      expect(enabled.json()).toMatchObject({
        openapi: '3.0.3',
        servers: [{ url: '/api/v1' }],
      });
      expect(Object.keys(enabled.json().paths)).toEqual(
        expect.arrayContaining([
          '/me',
          '/auth/config',
          '/auth/google/start',
          '/auth/google/callback',
          '/auth/logout',
          '/debug/auth/login',
        ]),
      );
      expect(enabled.json().paths).not.toHaveProperty('/health/ready');
      await enabledApp.close();

      const disabledApp = await buildServer({
        env: makeOpenApiServerEnv({ OPENAPI_ENABLED: 'false' }),
        db: connection.db,
        identityProvider: null,
      });
      const disabled = await disabledApp.inject({ method: 'GET', url: '/api/v1/openapi.json' });
      expect(disabled.statusCode).toBe(404);
      expect(disabled.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
      await disabledApp.close();

      const productionApp = await buildServer({
        env: loadApiEnv({
          APP_ENV: 'production',
          PUBLIC_APP_URL: 'https://aether.example.com',
          DATABASE_URL: 'mysql://root@127.0.0.1:3306/aether',
          GOOGLE_CLIENT_ID: 'client-id',
          GOOGLE_CLIENT_SECRET: 'client-secret',
          AUTH_COOKIE_SECURE: 'true',
          DEV_AUTH_ENABLED: 'false',
          DEBUG_TOOLS_ENABLED: 'false',
          OPENAPI_ENABLED: 'false',
        }),
        db: connection.db,
        identityProvider: null,
      });
      const productionDocs = await productionApp.inject({
        method: 'GET',
        url: '/api/v1/openapi.json',
      });
      expect(productionDocs.statusCode).toBe(404);
      const productionDebug = await productionApp.inject({
        method: 'POST',
        url: '/api/v1/debug/auth/login',
        payload: { email: 'admin@garena.vn' },
        headers: { origin: 'https://aether.example.com' },
      });
      expect(productionDebug.statusCode).toBe(404);
      await productionApp.close();
    } finally {
      await connection.close();
    }
  });
});
