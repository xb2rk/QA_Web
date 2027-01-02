import { randomUUID } from 'node:crypto';
import type { NotificationKind, NotificationTargetType } from '@aether/contracts';
import { notifications, type DatabaseExecutor } from '@aether/db';

export interface NotifyInput {
  userIds: readonly string[];
  kind: NotificationKind;
  title: string;
  body?: string | null;
  targetType: NotificationTargetType;
  targetId: string;
  now: Date;
}

/** Ghi thông báo trong cùng transaction của nghiệp vụ; khử trùng người nhận, bỏ qua danh sách rỗng. */
export async function notifyUsers(tx: DatabaseExecutor, input: NotifyInput): Promise<void> {
  const userIds = [...new Set(input.userIds)].filter(Boolean);
  if (userIds.length === 0) return;
  await tx.insert(notifications).values(
    userIds.map((userId) => ({
      id: randomUUID(),
      userId,
      kind: input.kind,
      title: input.title,
      body: input.body ?? null,
      targetType: input.targetType,
      targetId: input.targetId,
      readAt: null,
      createdAt: input.now,
    })),
  );
}
