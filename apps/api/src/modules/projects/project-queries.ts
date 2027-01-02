import { and, asc, eq, inArray, like, or } from 'drizzle-orm';
import {
  projectMemberGrants,
  projectMembers,
  projectQaPositionAssignments,
  projects,
  users,
  type DatabaseExecutor,
  type NewProject,
  type Project,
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
