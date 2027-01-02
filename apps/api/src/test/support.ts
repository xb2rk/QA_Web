import { loadApiEnv, type ApiEnv, type EnvSource } from '@aether/config';
import {
  createDatabase,
  migrateDatabase,
  resetDatabase,
  seedDevDatabase,
  type DatabaseConnection,
} from '@aether/db';
import type { FastifyInstance } from 'fastify';
import type {
  IdentityClaims,
  IdentityProvider,
  AuthorizationUrlInput,
  ExchangeCodeInput,
} from '../modules/identity/index.js';
import { buildServer } from '../server.js';

export const testDatabaseUrl = process.env.TEST_DATABASE_URL ?? '';
export const hasTestDb = testDatabaseUrl.length > 0;

export function makeTestEnv(overrides: EnvSource = {}): ApiEnv {
  return loadApiEnv({
    APP_ENV: 'test',
    PUBLIC_APP_URL: 'http://localhost:3000',
    DATABASE_URL: testDatabaseUrl,
    AUTH_COOKIE_SECURE: 'false',
    DEV_AUTH_ENABLED: 'true',
    DEBUG_TOOLS_ENABLED: 'true',
    OPENAPI_ENABLED: 'true',
    ALLOWED_EMAIL_DOMAIN: 'garena.vn',
    SESSION_TTL_HOURS: '1',
    ...overrides,
  });
}

export function makeProductionEnv(overrides: EnvSource = {}): ApiEnv {
  return loadApiEnv({
    APP_ENV: 'production',
    PUBLIC_APP_URL: 'https://aether.example.com',
    DATABASE_URL: testDatabaseUrl,
    GOOGLE_CLIENT_ID: 'client-id',
    GOOGLE_CLIENT_SECRET: 'client-secret',
    AUTH_COOKIE_SECURE: 'true',
    DEV_AUTH_ENABLED: 'false',
    DEBUG_TOOLS_ENABLED: 'false',
    OPENAPI_ENABLED: 'false',
    ALLOWED_EMAIL_DOMAIN: 'garena.vn',
    SESSION_TTL_HOURS: '1',
    ...overrides,
  });
}

export class FakeIdentityProvider implements IdentityProvider {
  claims: IdentityClaims | null = {
    issuer: 'https://accounts.google.com',
    subject: 'sub-qa',
    email: 'qa@garena.vn',
    emailVerified: true,
    name: 'QA Aether',
  };

  async buildAuthorizationUrl(input: AuthorizationUrlInput): Promise<string> {
    const url = new URL('http://fake-idp.local/authorize');
    url.searchParams.set('redirect_uri', input.redirectUri);
    url.searchParams.set('state', input.state);
    url.searchParams.set('nonce', input.nonce);
    url.searchParams.set('code_challenge', input.codeChallenge);
    return url.toString();
  }

  async exchangeCode(input: ExchangeCodeInput): Promise<IdentityClaims> {
    if (input.code !== 'valid-code') {
      throw new Error('Invalid authorization code');
    }
    if (!this.claims) {
      throw new Error('No claims configured');
    }
    return this.claims;
  }
}

export interface TestAppOptions {
  env?: ApiEnv;
  envOverrides?: EnvSource;
  provider?: FakeIdentityProvider | null;
  now?: () => Date;
  resetDb?: boolean;
  seed?: boolean;
}

export interface TestAppContext {
  app: FastifyInstance;
  env: ApiEnv;
  connection: DatabaseConnection;
  provider: FakeIdentityProvider | null;
  close: () => Promise<void>;
}

export async function createTestApp(options: TestAppOptions = {}): Promise<TestAppContext> {
  const env = options.env ?? makeTestEnv(options.envOverrides);
  if (options.resetDb !== false) {
    await resetDatabase(testDatabaseUrl);
    await migrateDatabase(testDatabaseUrl);
    if (options.seed !== false) {
      // Chỉ seed tài khoản: dự án DEMO sẽ làm nhiễu các kỳ vọng về phạm vi.
      await seedDevDatabase(testDatabaseUrl, { demoProject: false });
    }
  }

  const connection = createDatabase(testDatabaseUrl);
  const provider = options.provider === undefined ? new FakeIdentityProvider() : options.provider;
  const app = await buildServer({
    env,
    db: connection.db,
    identityProvider: provider,
    now: options.now ?? (() => new Date()),
  });
  await app.ready();

  return {
    app,
    env,
    connection,
    provider,
    close: async () => {
      await app.close();
      await connection.close();
    },
  };
}

export function getSetCookies(headers: Record<string, unknown>): string[] {
  const raw = headers['set-cookie'];
  if (!raw) return [];
  return Array.isArray(raw) ? raw.map(String) : [String(raw)];
}

export function getCookieValue(headers: Record<string, unknown>, name: string): string | null {
  for (const line of getSetCookies(headers)) {
    const pair = line.split(';')[0] ?? '';
    if (!pair.startsWith(`${name}=`)) continue;
    const value = pair.slice(name.length + 1);
    if (!value) continue;
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return null;
}

export function getCookieLine(headers: Record<string, unknown>, name: string): string | undefined {
  return getSetCookies(headers).find((cookie) => cookie.startsWith(`${name}=`));
}

export async function devLogin(app: FastifyInstance, email: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/v1/debug/auth/login',
    payload: { email },
    headers: { origin: 'http://localhost:3000' },
  });
  if (response.statusCode !== 200) {
    throw new Error(`devLogin failed (${response.statusCode}): ${response.body}`);
  }
  const token = getCookieValue(response.headers, 'qa_session');
  if (!token) throw new Error('devLogin did not return a session cookie');
  return token;
}
