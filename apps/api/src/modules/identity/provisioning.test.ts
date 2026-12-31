import { createDatabase, migrateDatabase, resetDatabase, users, type SystemRole } from '@aether/db';
import { describe, expect, it } from 'vitest';
import { hasTestDb, testDatabaseUrl } from '../../test/support.js';
import { createProvisionedUser, parseAdminCreateArgs } from './provisioning.js';

describe('parseAdminCreateArgs', () => {
  it('parses email, name, and optional role', () => {
    expect(
      parseAdminCreateArgs([
        '--',
        '--email',
        'Admin@Garena.vn',
        '--name',
        'Quản trị',
        '--role',
        'qa',
      ]),
    ).toEqual({
      email: 'admin@garena.vn',
      displayName: 'Quản trị',
      role: 'qa' satisfies SystemRole,
    });
  });

  it('defaults the role to admin and accepts --key=value', () => {
    expect(parseAdminCreateArgs(['--email=admin@garena.vn', '--name=Quản trị'])).toEqual({
      email: 'admin@garena.vn',
      displayName: 'Quản trị',
      role: 'admin',
    });
  });

  it('rejects missing fields, unknown flags, and invalid roles', () => {
    expect(() => parseAdminCreateArgs(['--name', 'Quản trị'])).toThrow(/email/i);
    expect(() => parseAdminCreateArgs(['--email', 'admin@garena.vn'])).toThrow(/tên|name/i);
    expect(() =>
      parseAdminCreateArgs(['--email', 'admin@garena.vn', '--name', 'A', '--role', 'owner']),
    ).toThrow(/role|vai trò/i);
    expect(() =>
      parseAdminCreateArgs(['--email', 'admin@garena.vn', '--name', 'A', '--unknown', 'x']),
    ).toThrow(/không hỗ trợ/i);
  });
});

describe.skipIf(!hasTestDb)('createProvisionedUser', () => {
  it('creates an active account and rejects duplicate emails', async () => {
    await resetDatabase(testDatabaseUrl);
    await migrateDatabase(testDatabaseUrl);
    const connection = createDatabase(testDatabaseUrl);

    try {
      const created = await createProvisionedUser(connection.db, {
        email: '  Admin@Garena.VN ',
        displayName: 'Quản trị Aether',
        role: 'admin',
        allowedDomain: 'garena.vn',
        now: new Date('2026-12-31T00:00:00.000Z'),
      });

      expect(created).toMatchObject({
        email: 'admin@garena.vn',
        displayName: 'Quản trị Aether',
        systemRole: 'admin',
        status: 'active',
      });

      await expect(
        createProvisionedUser(connection.db, {
          email: 'admin@garena.vn',
          displayName: 'Trùng',
          role: 'member',
          allowedDomain: 'garena.vn',
        }),
      ).rejects.toMatchObject({ code: 'USER_EMAIL_EXISTS', statusCode: 409 });

      await expect(
        createProvisionedUser(connection.db, {
          email: 'admin@gmail.com',
          displayName: 'Sai domain',
          role: 'member',
          allowedDomain: 'garena.vn',
        }),
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', statusCode: 400 });

      const stored = await connection.db.select().from(users);
      expect(stored).toHaveLength(1);
      expect(stored[0]?.email).toBe('admin@garena.vn');
    } finally {
      await connection.close();
    }
  });
});
