import { sql } from 'drizzle-orm';
import { createDatabase } from './client.js';

// Phải liệt kê đủ mọi bảng do migration tạo (kiểm tra khi thêm migration mới).
const TABLES = [
  'evidence_files',
  'server_run_events',
  'server_runs',
  'server_queue_state',
  'notifications',
  'qa_session_events',
  'qa_sessions',
  'request_events',
  'requests',
  'audit_events',
  'project_member_grants',
  'project_qa_positions',
  'project_members',
  'project_links',
  'projects',
  'access_requests',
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
