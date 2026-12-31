import { loadRootEnv } from '@aether/config';
import { migrateDatabase } from './migrate.js';
import { resetDatabase } from './reset.js';

loadRootEnv();

if (process.env.APP_ENV === 'production') {
  throw new Error('Không được chạy db:reset ở production.');
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL là bắt buộc để reset database.');
}

await resetDatabase(databaseUrl);
await migrateDatabase(databaseUrl);
console.log('Reset + migrate hoàn tất.');
