import { and, asc, eq, inArray, like, or } from 'drizzle-orm';
import {
  projectMemberGrants,
  projectMembers,
  projectQaPositionAssignments,
  projects,
  users,
  type DatabaseExecutor,
  type NewProjectMember,
  type ProjectGrantCapability,
  type ProjectMember,
  type ProjectQaPosition,
  type SystemRole,
  type User,
  type UserStatus,
} from '@aether/db';

export async function countActiveManagers(
  db: DatabaseExecutor,
  projectId: string,
): Promise<number> {
  const rows = await db
    .select({ id: projectMembers.id })
    .from(projectMembers)
    .where(
      and(
        eq(projectMembers.projectId, projectId),
        eq(projectMembers.status, 'active'),
        eq(projectMembers.role, 'manager'),
      ),
    );
  return rows.length;
}

export interface MemberWithUser {
  member: ProjectMember;
  userId: string;
  email: string;
  displayName: string;
  systemRole: SystemRole;
  userStatus: UserStatus;
}

export async function findMembership(
  db: DatabaseExecutor,
  projectId: string,
  userId: string,
): Promise<ProjectMember | null> {
  const [member] = await db
    .select()
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
    .limit(1);
  return member ?? null;
}

export async function findMemberWithUser(
  db: DatabaseExecutor,
  projectId: string,
  userId: string,
): Promise<MemberWithUser | null> {
  const [row] = await db
    .select({
      member: projectMembers,
      userId: users.id,
      email: users.email,
      displayName: users.displayName,
      systemRole: users.systemRole,
      userStatus: users.status,
    })
    .from(projectMembers)
    .innerJoin(users, eq(users.id, projectMembers.userId))
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
    .limit(1);
  return row ?? null;
}

export async function findUserByEmail(db: DatabaseExecutor, email: string): Promise<User | null> {
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return user ?? null;
}

export async function listMembers(
  db: DatabaseExecutor,
  projectId: string,
  filter: { search?: string | undefined; page: number; pageSize: number },
): Promise<{ items: MemberWithUser[]; total: number }> {
  const searchCondition = filter.search
    ? or(like(users.displayName, `%${filter.search}%`), like(users.email, `%${filter.search}%`))
    : undefined;
  const where = and(
    eq(projectMembers.projectId, projectId),
    eq(projectMembers.status, 'active'),
    searchCondition,
  );

  const totalRows = await db
    .select({ id: projectMembers.id })
    .from(projectMembers)
    .innerJoin(users, eq(users.id, projectMembers.userId))
    .where(where);
  const items = await db
    .select({
      member: projectMembers,
      userId: users.id,
      email: users.email,
      displayName: users.displayName,
      systemRole: users.systemRole,
      userStatus: users.status,
    })
    .from(projectMembers)
    .innerJoin(users, eq(users.id, projectMembers.userId))
    .where(where)
    .orderBy(asc(users.displayName), asc(users.email))
    .limit(filter.pageSize)
    .offset((filter.page - 1) * filter.pageSize);

  return { items, total: totalRows.length };
}

export async function listGrantsForMembers(
  db: DatabaseExecutor,
  memberIds: readonly string[],
): Promise<Map<string, ProjectGrantCapability[]>> {
  const grants = new Map<string, ProjectGrantCapability[]>();
  if (memberIds.length === 0) return grants;
  const rows = await db
    .select({
      memberId: projectMemberGrants.memberId,
      capability: projectMemberGrants.capability,
    })
    .from(projectMemberGrants)
    .where(inArray(projectMemberGrants.memberId, [...memberIds]));
  for (const row of rows) {
    const list = grants.get(row.memberId) ?? [];
    list.push(row.capability);
    grants.set(row.memberId, list);
  }
  return grants;
}

export async function insertMember(db: DatabaseExecutor, values: NewProjectMember): Promise<void> {
  await db.insert(projectMembers).values(values);
}

export async function updateMemberRole(
  db: DatabaseExecutor,
  memberId: string,
  values: { role: ProjectMember['role']; title: string | null },
  now: Date,
): Promise<void> {
  await db
    .update(projectMembers)
    .set({ role: values.role, title: values.title, updatedAt: now })
    .where(eq(projectMembers.id, memberId));
}

export async function reactivateMember(
  db: DatabaseExecutor,
  memberId: string,
  role: ProjectMember['role'],
  title: string | null,
  now: Date,
): Promise<void> {
  await db
    .update(projectMembers)
    .set({ role, title, status: 'active', updatedAt: now })
    .where(eq(projectMembers.id, memberId));
}

export async function deactivateMember(
  db: DatabaseExecutor,
  memberId: string,
  now: Date,
): Promise<void> {
  await db
    .update(projectMembers)
    .set({ status: 'inactive', updatedAt: now })
    .where(eq(projectMembers.id, memberId));
}

export async function findGrant(
  db: DatabaseExecutor,
  memberId: string,
  capability: ProjectGrantCapability,
): Promise<boolean> {
  const [row] = await db
    .select({ id: projectMemberGrants.id })
    .from(projectMemberGrants)
    .where(
      and(
        eq(projectMemberGrants.memberId, memberId),
        eq(projectMemberGrants.capability, capability),
      ),
    )
    .limit(1);
  return row !== undefined;
}

export async function insertGrant(
  db: DatabaseExecutor,
  values: {
    id: string;
    memberId: string;
    capability: ProjectGrantCapability;
    grantedBy: string;
    createdAt: Date;
  },
): Promise<void> {
  await db.insert(projectMemberGrants).values(values);
}

export async function deleteGrant(
  db: DatabaseExecutor,
  memberId: string,
  capability: ProjectGrantCapability,
): Promise<void> {
  await db
    .delete(projectMemberGrants)
    .where(
      and(
        eq(projectMemberGrants.memberId, memberId),
        eq(projectMemberGrants.capability, capability),
      ),
    );
}

export async function deleteGrantsForMember(db: DatabaseExecutor, memberId: string): Promise<void> {
  await db.delete(projectMemberGrants).where(eq(projectMemberGrants.memberId, memberId));
}

export interface MemberDetailProjectRow {
  id: string;
  code: string;
  name: string;
  title: string | null;
  role: ProjectMember['role'];
  isPic: boolean;
  qaPosition: ProjectQaPosition | null;
}

/**
 * Các dự án mà người xem được thấy của một thành viên đích.
 * `viewerProjectIds = null` nghĩa là người xem toàn cục (Admin/QA).
 */
export async function listVisibleProjectsForMember(
  db: DatabaseExecutor,
  targetUserId: string,
  viewerProjectIds: readonly string[] | null,
): Promise<MemberDetailProjectRow[]> {
  if (viewerProjectIds !== null && viewerProjectIds.length === 0) return [];
  const conditions = [eq(projectMembers.userId, targetUserId), eq(projectMembers.status, 'active')];
  if (viewerProjectIds !== null) {
    conditions.push(inArray(projectMembers.projectId, [...viewerProjectIds]));
  }
  const rows = await db
    .select({
      id: projects.id,
      code: projects.code,
      name: projects.name,
      picUserId: projects.picUserId,
      title: projectMembers.title,
      role: projectMembers.role,
    })
    .from(projectMembers)
    .innerJoin(projects, eq(projects.id, projectMembers.projectId))
    .where(and(...conditions))
    .orderBy(asc(projects.name));

  if (rows.length === 0) return [];

  const qaRows = await db
    .select({
      projectId: projectQaPositionAssignments.projectId,
      position: projectQaPositionAssignments.position,
    })
    .from(projectQaPositionAssignments)
    .where(
      and(
        eq(projectQaPositionAssignments.userId, targetUserId),
        inArray(
          projectQaPositionAssignments.projectId,
          rows.map((row) => row.id),
        ),
      ),
    );
  const qaByProject = new Map(qaRows.map((row) => [row.projectId, row.position]));

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    title: row.title,
    role: row.role,
    isPic: row.picUserId === targetUserId,
    qaPosition: qaByProject.get(row.id) ?? null,
  }));
}
