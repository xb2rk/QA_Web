import { loadApiEnv } from '@aether/config';
import { createDatabase } from '@aether/db';
import { buildServer } from './server.js';

export function createOpenApiEnv() {
  return loadApiEnv({
    APP_ENV: 'development',
    PUBLIC_APP_URL: 'http://localhost:3000',
    DATABASE_URL: 'mysql://root@127.0.0.1:3306/aether',
    AUTH_COOKIE_SECURE: 'false',
    DEV_AUTH_ENABLED: 'true',
    DEBUG_TOOLS_ENABLED: 'true',
    OPENAPI_ENABLED: 'true',
  });
}

export async function buildOpenApiDocument() {
  const env = createOpenApiEnv();
  const connection = createDatabase(env.DATABASE_URL);

  try {
    const app = await buildServer({
      env,
      db: connection.db,
      identityProvider: null,
    });
    await app.ready();
    const document = app.swagger();
    await app.close();
    return document;
  } finally {
    await connection.close();
  }
}
