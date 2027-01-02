import { and, eq, inArray } from 'drizzle-orm';
import {
  projectMembers,
  projectQaPositionAssignments,
  projects,
  users,
  type DatabaseExecutor,
  type NewProjectQaPositionAssignment,
  type ProjectQaPosition,
} from '@aether/db';

export interface UserSummary {
  userId: string;
  email: string;
  displayName: string;
  title: string | null;
}

export async function findUserSummariesByIds(
  db: DatabaseExecutor,
  userIds: readonly string[],
): Promise<Map<string, UserSummary>> {
  const summaries = new Map<string, UserSummary>();
  if (userIds.length === 0) return summaries;
  const rows = await db
    .select({ userId: users.id, email: users.email, displayName: users.displayName })
    .from(users)
    .where(inArray(users.id, [...userIds]));
  for (const row of rows) {
    summaries.set(row.userId, { ...row, title: null });
  }
  return summaries;
}

/** Tóm tắt kèm chức danh trong một dự án cụ thể (cho PIC/QA được phân công). */
export async function findProjectUserSummaries(
  db: DatabaseExecutor,
  projectId: string,
  userIds: readonly string[],
): Promise<Map<string, UserSummary>> {
  const summaries = new Map<string, UserSummary>();
  if (userIds.length === 0) return summaries;
  const rows = await db
    .select({
      userId: users.id,
      email: users.email,
      displayName: users.displayName,
      title: projectMembers.title,
    })
    .from(projectMembers)
    .innerJoin(users, eq(users.id, projectMembers.userId))
    .where(
      and(eq(projectMembers.projectId, projectId), inArray(projectMembers.userId, [...userIds])),
    );
  for (const row of rows) {
    summaries.set(row.userId, row);
  }
  return summaries;
}

/** PIC của nhiều dự án kèm chức danh trong dự án (cho danh sách dự án). */
export async function listPicSummariesForProjects(
  db: DatabaseExecutor,
  projectIds: readonly string[],
  picUserIds: readonly string[],
): Promise<Map<string, UserSummary>> {
  const summaries = new Map<string, UserSummary>();
  if (projectIds.length === 0 || picUserIds.length === 0) return summaries;
  const rows = await db
    .select({
      projectId: projectMembers.projectId,
      userId: users.id,
      email: users.email,
      displayName: users.displayName,
      title: projectMembers.title,
    })
    .from(projectMembers)
    .innerJoin(users, eq(users.id, projectMembers.userId))
    .where(
      and(
        inArray(projectMembers.projectId, [...projectIds]),
        inArray(projectMembers.userId, [...picUserIds]),
        eq(projectMembers.status, 'active'),
      ),
    );
  for (const row of rows) {
    summaries.set(row.projectId, {
      userId: row.userId,
      email: row.email,
      displayName: row.displayName,
      title: row.title,
    });
  }
  return summaries;
}

export async function setProjectPic(
  db: DatabaseExecutor,
  projectId: string,
  picUserId: string | null,
  now: Date,
): Promise<void> {
  await db.update(projects).set({ picUserId, updatedAt: now }).where(eq(projects.id, projectId));
}

export interface QaPositionSummary extends UserSummary {
  position: ProjectQaPosition;
}

export async function listQaPositionSummaries(
  db: DatabaseExecutor,
  projectId: string,
): Promise<QaPositionSummary[]> {
  return db
    .select({
      position: projectQaPositionAssignments.position,
      userId: users.id,
      email: users.email,
      displayName: users.displayName,
      title: projectMembers.title,
    })
    .from(projectQaPositionAssignments)
    .innerJoin(users, eq(users.id, projectQaPositionAssignments.userId))
    .leftJoin(
      projectMembers,
      and(
        eq(projectMembers.projectId, projectQaPositionAssignments.projectId),
        eq(projectMembers.userId, projectQaPositionAssignments.userId),
      ),
    )
    .where(eq(projectQaPositionAssignments.projectId, projectId));
}

export async function findQaPositionByUser(
  db: DatabaseExecutor,
  projectId: string,
  userId: string,
): Promise<ProjectQaPosition | null> {
  const [row] = await db
    .select({ position: projectQaPositionAssignments.position })
    .from(projectQaPositionAssignments)
    .where(
      and(
        eq(projectQaPositionAssignments.projectId, projectId),
        eq(projectQaPositionAssignments.userId, userId),
      ),
    )
    .limit(1);
  return row?.position ?? null;
}

export async function replaceQaPositions(
  db: DatabaseExecutor,
  projectId: string,
  assignments: readonly NewProjectQaPositionAssignment[],
): Promise<void> {
  await db
    .delete(projectQaPositionAssignments)
    .where(eq(projectQaPositionAssignments.projectId, projectId));
  if (assignments.length > 0) {
    await db.insert(projectQaPositionAssignments).values([...assignments]);
  }
}

/** QA chính/phụ của nhiều dự án trong một truy vấn (cho danh sách dự án). */
export async function listQaPositionsForProjects(
  db: DatabaseExecutor,
  projectIds: readonly string[],
): Promise<Map<string, { primary: UserSummary | null; secondary: UserSummary | null }>> {
  const positions = new Map<
    string,
    { primary: UserSummary | null; secondary: UserSummary | null }
  >();
  if (projectIds.length === 0) return positions;
  const rows = await db
    .select({
      projectId: projectQaPositionAssignments.projectId,
      position: projectQaPositionAssignments.position,
      userId: users.id,
      email: users.email,
      displayName: users.displayName,
      title: projectMembers.title,
    })
    .from(projectQaPositionAssignments)
    .innerJoin(users, eq(users.id, projectQaPositionAssignments.userId))
    .leftJoin(
      projectMembers,
      and(
        eq(projectMembers.projectId, projectQaPositionAssignments.projectId),
        eq(projectMembers.userId, projectQaPositionAssignments.userId),
      ),
    )
    .where(inArray(projectQaPositionAssignments.projectId, [...projectIds]));
  for (const row of rows) {
    const entry = positions.get(row.projectId) ?? { primary: null, secondary: null };
    entry[row.position] = {
      userId: row.userId,
      email: row.email,
      displayName: row.displayName,
      title: row.title,
    };
    positions.set(row.projectId, entry);
  }
  return positions;
}

export async function deleteQaAssignment(
  db: DatabaseExecutor,
  projectId: string,
  userId: string,
): Promise<void> {
  await db
    .delete(projectQaPositionAssignments)
    .where(
      and(
        eq(projectQaPositionAssignments.projectId, projectId),
        eq(projectQaPositionAssignments.userId, userId),
      ),
    );
}

/** Để trống mọi slot PIC/QA của một người dùng trên các dự án đang hoạt động (khi gỡ/hạ/khóa). */
export async function clearAssignmentsForUser(
  db: DatabaseExecutor,
  userId: string,
  now: Date,
): Promise<void> {
  await db
    .update(projects)
    .set({ picUserId: null, updatedAt: now })
    .where(and(eq(projects.picUserId, userId), eq(projects.status, 'active')));
  await db
    .delete(projectQaPositionAssignments)
    .where(eq(projectQaPositionAssignments.userId, userId));
}
