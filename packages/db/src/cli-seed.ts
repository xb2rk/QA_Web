import { loadRootEnv } from '@aether/config';
import { seedDevDatabase } from './seed.js';

loadRootEnv();

if (process.env.APP_ENV === 'production') {
  throw new Error('Không được chạy db:seed ở production.');
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL là bắt buộc để seed database.');
}

await seedDevDatabase(databaseUrl);
console.log('Seed dev hoàn tất.');
