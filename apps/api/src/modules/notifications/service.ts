import type { NotificationListResponse, NotificationReadResponse } from '@aether/contracts';
import type { Database } from '@aether/db';
import { apiError } from '../../lib/errors.js';
import type { AuthUser } from '../identity/index.js';
import * as queries from './queries.js';

export class NotificationsService {
  constructor(
    private readonly db: Database,
    private readonly now: () => Date,
  ) {}

  async list(user: AuthUser): Promise<NotificationListResponse> {
    const [rows, unreadCount] = await Promise.all([
      queries.listNotificationsForUser(this.db, user.id),
      queries.countUnreadForUser(this.db, user.id),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        kind: row.kind as NotificationListResponse['items'][number]['kind'],
        title: row.title,
        body: row.body,
        targetType: row.targetType as NotificationListResponse['items'][number]['targetType'],
        targetId: row.targetId,
        readAt: row.readAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
      unreadCount,
    };
  }

  async markRead(user: AuthUser, notificationId: string): Promise<NotificationReadResponse> {
    const changed = await queries.markNotificationRead(
      this.db,
      user.id,
      notificationId,
      this.now(),
    );
    // Đã đọc bởi lần bấm trước cũng là trạng thái đích mong muốn: chỉ 404 khi
    // thông báo không tồn tại hoặc không thuộc về người dùng.
    if (!changed) {
      const own = await queries.listNotificationsForUser(this.db, user.id, 50);
      if (!own.some((row) => row.id === notificationId)) {
        throw apiError('NOT_FOUND', 404);
      }
    }
    return { ok: true };
  }

  async markAllRead(user: AuthUser): Promise<NotificationReadResponse> {
    await queries.markAllNotificationsRead(this.db, user.id, this.now());
    return { ok: true };
  }
}
