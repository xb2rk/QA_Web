import { randomUUID } from 'node:crypto';
import { inArray } from 'drizzle-orm';
import { createDatabase } from './client.js';
import { users, type SystemRole } from './schema.js';

export interface SeedAccount {
  email: string;
  displayName: string;
  systemRole: SystemRole;
}

export const DEV_SEED_ACCOUNTS: SeedAccount[] = [
  { email: 'admin@garena.vn', displayName: 'Quản trị Aether', systemRole: 'admin' },
  { email: 'qa@garena.vn', displayName: 'QA Aether', systemRole: 'qa' },
  { email: 'member@garena.vn', displayName: 'Thành viên Aether', systemRole: 'member' },
];

export async function seedDevDatabase(databaseUrl: string): Promise<void> {
  const connection = createDatabase(databaseUrl);
  try {
    const emails = DEV_SEED_ACCOUNTS.map((account) => account.email);
    const existing = await connection.db
      .select({ email: users.email })
      .from(users)
      .where(inArray(users.email, emails));
    const existingEmails = new Set(existing.map((row) => row.email));
    const now = new Date();

    for (const account of DEV_SEED_ACCOUNTS) {
      if (existingEmails.has(account.email)) {
        continue;
      }
      await connection.db.insert(users).values({
        id: randomUUID(),
        email: account.email,
        displayName: account.displayName,
        systemRole: account.systemRole,
        status: 'active',
        createdAt: now,
        updatedAt: now,
        lastLoginAt: null,
      });
    }
  } finally {
    await connection.close();
  }
}
