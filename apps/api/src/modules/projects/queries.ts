import { and, asc, eq, inArray, isNull, like, or } from 'drizzle-orm';
import {
  projectLinks,
  projectMemberGrants,
  projectMembers,
  projectQaPositionAssignments,
  projects,
  users,
  type DatabaseExecutor,
  type NewProject,
  type NewProjectLink,
  type NewProjectMember,
  type NewProjectQaPositionAssignment,
  type Project,
  type ProjectGrantCapability,
  type ProjectLink,
  type ProjectMember,
  type ProjectQaPosition,
  type SystemRole,
  type User,
  type UserStatus,
} from '@aether/db';
import type { AccessibleProject } from '../access/index.js';

/**
 * Dự án mà người dùng có membership đang hoạt động (gồm cả dự án đã lưu
 * trữ để UI hiển thị trạng thái chỉ-đọc). Grants đi kèm theo membership.
 */
export async function loadAccessibleProjects(
  db: DatabaseExecutor,
  userId: string,
): Promise<AccessibleProject[]> {
  const memberships = await db
    .select({
      memberId: projectMembers.id,
      id: projects.id,
      code: projects.code,
      name: projects.name,
      status: projects.status,
      picUserId: projects.picUserId,
      title: projectMembers.title,
      role: projectMembers.role,
    })
    .from(projectMembers)
    .innerJoin(projects, eq(projects.id, projectMembers.projectId))
    .where(and(eq(projectMembers.userId, userId), eq(projectMembers.status, 'active')))
    .orderBy(asc(projects.name));

  if (memberships.length === 0) return [];

  const qaRows = await db
    .select({
      projectId: projectQaPositionAssignments.projectId,
      position: projectQaPositionAssignments.position,
    })
    .from(projectQaPositionAssignments)
    .where(eq(projectQaPositionAssignments.userId, userId));
  const qaPositionByProject = new Map(qaRows.map((row) => [row.projectId, row.position]));

  const grantRows = await db
    .select({
      memberId: projectMemberGrants.memberId,
      capability: projectMemberGrants.capability,
    })
    .from(projectMemberGrants)
    .innerJoin(projectMembers, eq(projectMembers.id, projectMemberGrants.memberId))
    .where(eq(projectMembers.userId, userId));

  const grantsByMember = new Map<string, AccessibleProject['grants'][number][]>();
  for (const row of grantRows) {
    const grants = grantsByMember.get(row.memberId) ?? [];
    grants.push(row.capability);
    grantsByMember.set(row.memberId, grants);
  }

  return memberships.map((membership) => ({
    id: membership.id,
    code: membership.code,
    name: membership.name,
    status: membership.status,
    title: membership.title,
    role: membership.role,
    grants: grantsByMember.get(membership.memberId) ?? [],
    isPic: membership.picUserId === userId,
    qaPosition: qaPositionByProject.get(membership.id) ?? null,
  }));
}

export interface ProjectListFilter {
  search?: string | undefined;
  includeArchived: boolean;
  page: number;
  pageSize: number;
}

export async function findProjectById(
  db: DatabaseExecutor,
  projectId: string,
): Promise<Project | null> {
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  return project ?? null;
}

export async function findProjectByCode(
  db: DatabaseExecutor,
  code: string,
): Promise<Project | null> {
  const [project] = await db.select().from(projects).where(eq(projects.code, code)).limit(1);
  return project ?? null;
}

export async function insertProject(db: DatabaseExecutor, values: NewProject): Promise<void> {
  await db.insert(projects).values(values);
}

/**
 * Danh sách dự án đã lọc phạm vi trước khi đếm/phân trang.
 * `viewerUserId = null` nghĩa là người xem toàn cục (Admin/QA).
 */
export async function listScopedProjects(
  db: DatabaseExecutor,
  viewerUserId: string | null,
  filter: ProjectListFilter,
): Promise<{ items: Project[]; total: number }> {
  const projectConditions = [];
  if (!filter.includeArchived) {
    projectConditions.push(eq(projects.status, 'active'));
  }
  if (filter.search) {
    const pattern = `%${filter.search}%`;
    projectConditions.push(or(like(projects.name, pattern), like(projects.code, pattern)));
  }

  const offset = (filter.page - 1) * filter.pageSize;

  if (viewerUserId === null) {
    const where = projectConditions.length > 0 ? and(...projectConditions) : undefined;
    const total = await db.$count(projects, where);
    const items = await db
      .select()
      .from(projects)
      .where(where)
      .orderBy(asc(projects.name), asc(projects.id))
      .limit(filter.pageSize)
      .offset(offset);
    return { items, total };
  }

  const where = and(
    eq(projectMembers.userId, viewerUserId),
    eq(projectMembers.status, 'active'),
    ...projectConditions,
  );
  const totalRows = await db
    .select({ id: projects.id })
    .from(projectMembers)
    .innerJoin(projects, eq(projects.id, projectMembers.projectId))
    .where(where);
  const rows = await db
    .select({ project: projects })
    .from(projectMembers)
    .innerJoin(projects, eq(projects.id, projectMembers.projectId))
    .where(where)
    .orderBy(asc(projects.name), asc(projects.id))
    .limit(filter.pageSize)
    .offset(offset);

  return { items: rows.map((row) => row.project), total: totalRows.length };
}

export async function countActiveMembers(
  db: DatabaseExecutor,
  projectIds: readonly string[],
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (projectIds.length === 0) return counts;
  const rows = await db
    .select({ projectId: projectMembers.projectId })
    .from(projectMembers)
    .where(
      and(inArray(projectMembers.projectId, [...projectIds]), eq(projectMembers.status, 'active')),
    );
  for (const row of rows) {
    counts.set(row.projectId, (counts.get(row.projectId) ?? 0) + 1);
  }
  return counts;
}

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

export async function listProjectManagers(
  db: DatabaseExecutor,
  projectId: string,
): Promise<{ userId: string; email: string; displayName: string; title: string | null }[]> {
  return db
    .select({
      userId: users.id,
      email: users.email,
      displayName: users.displayName,
      title: projectMembers.title,
    })
    .from(projectMembers)
    .innerJoin(users, eq(users.id, projectMembers.userId))
    .where(
      and(
        eq(projectMembers.projectId, projectId),
        eq(projectMembers.status, 'active'),
        eq(projectMembers.role, 'manager'),
      ),
    )
    .orderBy(asc(users.displayName));
}

export async function updateProjectFields(
  db: DatabaseExecutor,
  projectId: string,
  values: { name: string; description: string | null; expectedRevision: number; now: Date },
): Promise<boolean> {
  const result = await db
    .update(projects)
    .set({
      name: values.name,
      description: values.description,
      revision: values.expectedRevision + 1,
      updatedAt: values.now,
    })
    .where(and(eq(projects.id, projectId), eq(projects.revision, values.expectedRevision)));
  return result[0].affectedRows === 1;
}

export async function updateProjectStatus(
  db: DatabaseExecutor,
  projectId: string,
  values: {
    status: Project['status'];
    archivedAt: Date | null;
    revision: number;
    now: Date;
  },
): Promise<void> {
  await db
    .update(projects)
    .set({
      status: values.status,
      archivedAt: values.archivedAt,
      revision: values.revision,
      updatedAt: values.now,
    })
    .where(eq(projects.id, projectId));
}

/** Khóa dòng project trong transaction để serialize thay đổi membership. */
export async function lockProjectRow(
  db: DatabaseExecutor,
  projectId: string,
): Promise<Project | null> {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .for('update')
    .limit(1);
  return project ?? null;
}

export async function listLinks(
  db: DatabaseExecutor,
  projectId: string,
  filter: { page: number; pageSize: number },
): Promise<{ items: ProjectLink[]; total: number }> {
  const where = and(eq(projectLinks.projectId, projectId), isNull(projectLinks.deletedAt));
  const total = await db.$count(projectLinks, where);
  const items = await db
    .select()
    .from(projectLinks)
    .where(where)
    .orderBy(asc(projectLinks.sortOrder), asc(projectLinks.createdAt))
    .limit(filter.pageSize)
    .offset((filter.page - 1) * filter.pageSize);
  return { items, total };
}

export async function findLink(
  db: DatabaseExecutor,
  projectId: string,
  linkId: string,
): Promise<ProjectLink | null> {
  const [link] = await db
    .select()
    .from(projectLinks)
    .where(
      and(
        eq(projectLinks.id, linkId),
        eq(projectLinks.projectId, projectId),
        isNull(projectLinks.deletedAt),
      ),
    )
    .limit(1);
  return link ?? null;
}

export async function insertLink(db: DatabaseExecutor, values: NewProjectLink): Promise<void> {
  await db.insert(projectLinks).values(values);
}

export async function updateLink(
  db: DatabaseExecutor,
  linkId: string,
  values: {
    title?: string | undefined;
    url?: string | undefined;
    kind?: ProjectLink['kind'] | undefined;
    sortOrder?: number | undefined;
    now: Date;
  },
): Promise<void> {
  const { now, ...fields } = values;
  await db
    .update(projectLinks)
    .set({ ...fields, updatedAt: now })
    .where(eq(projectLinks.id, linkId));
}

export async function softDeleteLink(
  db: DatabaseExecutor,
  linkId: string,
  now: Date,
): Promise<void> {
  await db
    .update(projectLinks)
    .set({ deletedAt: now, updatedAt: now })
    .where(eq(projectLinks.id, linkId));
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

/**
 * Các dự án đã lưu trữ không tính: chỉ chặn khi dự án còn đang hoạt động.
 */
export async function findAssignmentConflicts(
  db: DatabaseExecutor,
  userId: string,
): Promise<{ picProjectIds: string[]; qaProjectIds: string[] }> {
  const picRows = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.picUserId, userId), eq(projects.status, 'active')));
  const qaRows = await db
    .select({ projectId: projectQaPositionAssignments.projectId })
    .from(projectQaPositionAssignments)
    .innerJoin(projects, eq(projects.id, projectQaPositionAssignments.projectId))
    .where(and(eq(projectQaPositionAssignments.userId, userId), eq(projects.status, 'active')));
  return {
    picProjectIds: picRows.map((row) => row.id),
    qaProjectIds: qaRows.map((row) => row.projectId),
  };
}
