import { sql } from 'drizzle-orm';
import { drizzle, type MySql2Database } from 'drizzle-orm/mysql2';
import mysql, { type Pool } from 'mysql2/promise';
import * as schema from './schema.js';

export type Database = MySql2Database<typeof schema>;

export interface DatabaseConnection {
  db: Database;
  pool: Pool;
  close: () => Promise<void>;
}

export function createDatabase(databaseUrl: string): DatabaseConnection {
  const pool = mysql.createPool({
    uri: databaseUrl,
    connectionLimit: 10,
    waitForConnections: true,
    timezone: 'Z',
    supportBigNumbers: true,
    // MySQL 8 caching_sha2_password cần RSA public key ở lần đăng nhập đầu
    // qua kết nối không TLS. Chỉ bật trên mạng tin cậy (localhost/Docker network);
    // production đi qua mạng không tin cậy phải dùng TLS (ssl) thay thế.
    allowPublicKeyRetrieval: true,
  });
  const db = drizzle(pool, { schema, mode: 'default' });

  return {
    db,
    pool,
    close: async () => {
      await pool.end();
    },
  };
}

export async function checkDatabase(db: Database): Promise<void> {
  await db.execute(sql`select 1`);
}
