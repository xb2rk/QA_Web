import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { createDatabase } from './client.js';

const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url));

export async function migrateDatabase(databaseUrl: string): Promise<void> {
  const connection = createDatabase(databaseUrl);
  try {
    await migrate(connection.db, { migrationsFolder });
  } finally {
    await connection.close();
  }
}
