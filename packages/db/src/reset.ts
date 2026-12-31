import { sql } from 'drizzle-orm';
import { createDatabase } from './client.js';

const TABLES = [
  'audit_events',
  'auth_transactions',
  'sessions',
  'user_identities',
  'users',
  '__drizzle_migrations',
];

export async function resetDatabase(databaseUrl: string): Promise<void> {
  const connection = createDatabase(databaseUrl);
  try {
    await connection.db.execute(sql.raw('SET FOREIGN_KEY_CHECKS = 0'));
    for (const table of TABLES) {
      await connection.db.execute(sql.raw(`DROP TABLE IF EXISTS \`${table}\``));
    }
    await connection.db.execute(sql.raw('SET FOREIGN_KEY_CHECKS = 1'));
  } finally {
    await connection.close();
  }
}
