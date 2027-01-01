import { and, asc, eq } from 'drizzle-orm';
import { projectMemberGrants, projectMembers, projects, type DatabaseExecutor } from '@aether/db';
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
      role: projectMembers.role,
    })
    .from(projectMembers)
    .innerJoin(projects, eq(projects.id, projectMembers.projectId))
    .where(and(eq(projectMembers.userId, userId), eq(projectMembers.status, 'active')))
    .orderBy(asc(projects.name));

  if (memberships.length === 0) return [];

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
    role: membership.role,
    grants: grantsByMember.get(membership.memberId) ?? [],
  }));
}
