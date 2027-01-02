import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { createDatabase } from './client.js';
import {
  projectMembers,
  projectQaPositionAssignments,
  projects,
  users,
  type SystemRole,
} from './schema.js';

export interface SeedAccount {
  email: string;
  displayName: string;
  systemRole: SystemRole;
}

export const DEV_SEED_ACCOUNTS: SeedAccount[] = [
  { email: 'admin@garena.vn', displayName: 'Quản trị Aether', systemRole: 'admin' },
  { email: 'qa@garena.vn', displayName: 'QA Aether', systemRole: 'qa' },
  { email: 'member@garena.vn', displayName: 'Thành viên Aether', systemRole: 'member' },
  { email: 'viewer@garena.vn', displayName: 'Người xem Aether', systemRole: 'member' },
];

export const DEV_SEED_PROJECT_CODE = 'DEMO';

export interface SeedDevOptions {
  /** Tạo dự án mẫu DEMO kèm phân công; test tắt để phạm vi dự án bắt đầu trống. */
  demoProject?: boolean;
}

export async function seedDevDatabase(
  databaseUrl: string,
  options: SeedDevOptions = {},
): Promise<void> {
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

    const accounts = await connection.db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(inArray(users.email, emails));
    const idByEmail = new Map(accounts.map((account) => [account.email, account.id]));
    const adminId = idByEmail.get('admin@garena.vn');
    const qaId = idByEmail.get('qa@garena.vn');
    const memberId = idByEmail.get('member@garena.vn');
    const viewerId = idByEmail.get('viewer@garena.vn');
    if (!adminId || !qaId || !memberId || !viewerId) return;
    if (options.demoProject === false) return;

    const [existingProject] = await connection.db
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.code, DEV_SEED_PROJECT_CODE))
      .limit(1);

    let projectId = existingProject?.id;
    if (!projectId) {
      projectId = randomUUID();
      await connection.db.insert(projects).values({
        id: projectId,
        code: DEV_SEED_PROJECT_CODE,
        name: 'Dự án mẫu Aether',
        description:
          'Dự án mẫu cho môi trường phát triển: member@ làm Quản lý và PIC, qa@ làm QA chính, viewer@ chỉ xem.',
        status: 'active',
        revision: 1,
        picUserId: memberId,
        createdBy: adminId,
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
      });
    }

    const seedMembers: { userId: string; role: 'manager' | 'member' | 'viewer' }[] = [
      { userId: memberId, role: 'manager' },
      { userId: qaId, role: 'member' },
      { userId: viewerId, role: 'viewer' },
    ];
    for (const seedMember of seedMembers) {
      const [existing] = await connection.db
        .select({ id: projectMembers.id })
        .from(projectMembers)
        .where(
          and(
            eq(projectMembers.projectId, projectId),
            eq(projectMembers.userId, seedMember.userId),
          ),
        )
        .limit(1);
      if (!existing) {
        await connection.db.insert(projectMembers).values({
          id: randomUUID(),
          projectId,
          userId: seedMember.userId,
          role: seedMember.role,
          status: 'active',
          createdBy: adminId,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    const [existingQa] = await connection.db
      .select({ id: projectQaPositionAssignments.id })
      .from(projectQaPositionAssignments)
      .where(
        and(
          eq(projectQaPositionAssignments.projectId, projectId),
          eq(projectQaPositionAssignments.position, 'primary'),
        ),
      )
      .limit(1);
    if (!existingQa) {
      await connection.db.insert(projectQaPositionAssignments).values({
        id: randomUUID(),
        projectId,
        userId: qaId,
        position: 'primary',
        assignedBy: adminId,
        createdAt: now,
        updatedAt: now,
      });
    }
  } finally {
    await connection.close();
  }
}
