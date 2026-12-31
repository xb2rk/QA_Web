import { loadRootEnv } from '@aether/config';
import { migrateDatabase } from './migrate.js';

loadRootEnv();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL là bắt buộc để chạy migration.');
}

await migrateDatabase(databaseUrl);
console.log('Migration hoàn tất.');
