import { and, asc, eq, isNull } from 'drizzle-orm';
import {
  projectLinks,
  type DatabaseExecutor,
  type NewProjectLink,
  type ProjectLink,
} from '@aether/db';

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
