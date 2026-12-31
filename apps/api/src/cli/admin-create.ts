import { loadRootEnv } from '@aether/config';
import { createDatabase } from '@aether/db';
import { createProvisionedUser, parseAdminCreateArgs } from '../modules/identity/index.js';

loadRootEnv();

const args = parseAdminCreateArgs(process.argv.slice(2));
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL là bắt buộc để tạo tài khoản.');
}

const allowedDomain = process.env.ALLOWED_EMAIL_DOMAIN ?? 'garena.vn';
const connection = createDatabase(databaseUrl);

try {
  const user = await createProvisionedUser(connection.db, {
    email: args.email,
    displayName: args.displayName,
    role: args.role,
    allowedDomain,
  });
  console.log(`Đã tạo tài khoản ${user.email} với vai trò ${user.systemRole}.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Không thể tạo tài khoản.');
  process.exitCode = 1;
} finally {
  await connection.close();
}
