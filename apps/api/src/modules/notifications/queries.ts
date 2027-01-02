import { and, count, desc, eq, isNull } from 'drizzle-orm';
import { notifications, type DatabaseExecutor, type Notification } from '@aether/db';

/**
 * Truy vấn thông báo của chính người dùng (Phase 5E).
 * Route/service không chứa SQL; mọi điều kiện theo `userId` đều áp tại đây.
 */
export async function listNotificationsForUser(
  db: DatabaseExecutor,
  userId: string,
  limit = 50,
): Promise<Notification[]> {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(limit);
}

export async function countUnreadForUser(db: DatabaseExecutor, userId: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return row?.total ?? 0;
}

/** Đánh dấu một thông báo của chính người dùng là đã đọc; không của mình thì không chạm dòng nào. */
export async function markNotificationRead(
  db: DatabaseExecutor,
  userId: string,
  notificationId: string,
  now: Date,
): Promise<boolean> {
  const result = await db
    .update(notifications)
    .set({ readAt: now })
    .where(
      and(
        eq(notifications.id, notificationId),
        eq(notifications.userId, userId),
        isNull(notifications.readAt),
      ),
    );
  return result[0].affectedRows === 1;
}

export async function markAllNotificationsRead(
  db: DatabaseExecutor,
  userId: string,
  now: Date,
): Promise<void> {
  await db
    .update(notifications)
    .set({ readAt: now })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
}
