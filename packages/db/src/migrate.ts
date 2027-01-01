import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { createDatabase } from './client.js';

const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url));

const TRANSIENT_CONNECTION_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'ETIMEDOUT',
  'EAI_AGAIN',
]);

export function isTransientConnectionError(error: unknown, depth = 0): boolean {
  if (depth > 5 || typeof error !== 'object' || error === null) {
    return false;
  }
  const candidate = error as { code?: unknown; cause?: unknown };
  if (typeof candidate.code === 'string' && TRANSIENT_CONNECTION_CODES.has(candidate.code)) {
    return true;
  }
  return isTransientConnectionError(candidate.cause, depth + 1);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function migrateDatabase(databaseUrl: string): Promise<void> {
  // Database có thể chưa listen ở lần thử đầu (container đang khởi động);
  // chỉ retry lỗi kết nối tạm thời, lỗi auth/SQL vẫn throw ngay.
  const maxAttempts = 30;
  for (let attempt = 1; ; attempt += 1) {
    const connection = createDatabase(databaseUrl);
    try {
      await migrate(connection.db, { migrationsFolder });
      return;
    } catch (error) {
      if (attempt >= maxAttempts || !isTransientConnectionError(error)) {
        throw error;
      }
    } finally {
      await connection.close();
    }
    await delay(2000);
  }
}
