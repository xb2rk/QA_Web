import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import {
  createDatabase,
  migrateDatabase,
  projectMembers,
  projects,
  resetDatabase,
  seedDevDatabase,
  sessions,
  userIdentities,
  users,
} from './index.js';

const testUrl = process.env.TEST_DATABASE_URL ?? '';
const hasTestDb = testUrl.length > 0;

describe.skipIf(!hasTestDb)('database foundation', () => {
  it('migrates from an empty database and enforces core uniqueness', async () => {
    await resetDatabase(testUrl);
    await migrateDatabase(testUrl);
    const connection = createDatabase(testUrl);

    try {
      const now = new Date();
      await connection.db.insert(users).values({
        id: 'user-1',
        email: 'first@garena.vn',
        displayName: 'First User',
        systemRole: 'member',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      });

      await expect(
        connection.db.insert(users).values({
          id: 'user-2',
          email: 'first@garena.vn',
          displayName: 'Duplicate Email',
          systemRole: 'member',
          status: 'active',
          createdAt: now,
          updatedAt: now,
        }),
      ).rejects.toThrow();

      await connection.db.insert(userIdentities).values({
        id: 'identity-1',
        userId: 'user-1',
        provider: 'google',
        issuer: 'https://accounts.google.com',
        subject: 'subject-1',
        emailAtLink: 'first@garena.vn',
        createdAt: now,
      });

      await expect(
        connection.db.insert(userIdentities).values({
          id: 'identity-2',
          userId: 'user-1',
          provider: 'google',
          issuer: 'https://accounts.google.com',
          subject: 'subject-1',
          emailAtLink: 'first@garena.vn',
          createdAt: now,
        }),
      ).rejects.toThrow();

      await connection.db.insert(sessions).values({
        id: 'session-1',
        userId: 'user-1',
        tokenHash: 'a'.repeat(64),
        createdAt: now,
        expiresAt: new Date(now.getTime() + 60_000),
        revokedAt: null,
        lastSeenAt: null,
        userAgent: null,
      });

      const storedUsers = await connection.db
        .select()
        .from(users)
        .where(eq(users.email, 'first@garena.vn'));

      expect(storedUsers).toHaveLength(1);
    } finally {
      await connection.close();
    }
  });

  it('enforces project code and project membership uniqueness', async () => {
    await resetDatabase(testUrl);
    await migrateDatabase(testUrl);
    const connection = createDatabase(testUrl);

    try {
      const now = new Date();
      const project = {
        id: 'project-1',
        code: 'DUP1',
        name: 'Dự án một',
        description: null,
        status: 'active' as const,
        revision: 1,
        createdBy: 'user-creator',
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      await connection.db.insert(projects).values(project);

      await expect(
        connection.db.insert(projects).values({ ...project, id: 'project-2' }),
      ).rejects.toThrow();

      const member = {
        id: 'member-1',
        projectId: 'project-1',
        userId: 'user-member',
        role: 'member' as const,
        status: 'active' as const,
        createdBy: 'user-creator',
        createdAt: now,
        updatedAt: now,
      };
      await connection.db.insert(projectMembers).values(member);

      await expect(
        connection.db.insert(projectMembers).values({ ...member, id: 'member-2' }),
      ).rejects.toThrow();
    } finally {
      await connection.close();
    }
  });

  it('rolls back transaction inserts when the callback throws and commits otherwise', async () => {
    await resetDatabase(testUrl);
    await migrateDatabase(testUrl);
    const connection = createDatabase(testUrl);

    try {
      const now = new Date();
      const txUser = {
        id: 'tx-user-1',
        email: 'tx-rollback@garena.vn',
        displayName: 'Tx User',
        systemRole: 'member' as const,
        status: 'active' as const,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: null,
      };

      await expect(
        connection.db.transaction(async (tx) => {
          await tx.insert(users).values(txUser);
          throw new Error('force rollback');
        }),
      ).rejects.toThrow('force rollback');

      const afterRollback = await connection.db
        .select()
        .from(users)
        .where(eq(users.email, 'tx-rollback@garena.vn'));
      expect(afterRollback).toHaveLength(0);

      await connection.db.transaction(async (tx) => {
        await tx.insert(users).values(txUser);
      });

      const afterCommit = await connection.db
        .select()
        .from(users)
        .where(eq(users.email, 'tx-rollback@garena.vn'));
      expect(afterCommit).toHaveLength(1);
    } finally {
      await connection.close();
    }
  });

  it('seeds provisioned development accounts idempotently', async () => {
    await resetDatabase(testUrl);
    await migrateDatabase(testUrl);

    await seedDevDatabase(testUrl);
    await seedDevDatabase(testUrl);

    const connection = createDatabase(testUrl);
    try {
      const storedUsers = await connection.db.select().from(users);
      expect(storedUsers).toHaveLength(4);
      expect(storedUsers.map((user) => user.systemRole).sort()).toEqual([
        'admin',
        'member',
        'member',
        'qa',
      ]);
    } finally {
      await connection.close();
    }
  });
});
