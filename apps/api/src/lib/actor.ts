import type { AccessActor, ProjectMembership, SystemRole } from '@aether/access';

/** Phần thông tin người dùng cần để dựng actor nhất quán ở mọi module. */
export interface ActorUserInput {
  id: string;
  systemRole: SystemRole;
}

/** Dựng actor có phạm vi dự án từ danh sách membership đã tải. */
export function toAccessActor(
  user: ActorUserInput,
  memberships: readonly ProjectMembership[],
): AccessActor {
  return { userId: user.id, systemRole: user.systemRole, memberships };
}

/** Actor chỉ với quyền hệ thống, dùng cho các cổng kiểm quyền toàn cục. */
export function toGlobalActor(user: ActorUserInput): AccessActor {
  return toAccessActor(user, []);
}
