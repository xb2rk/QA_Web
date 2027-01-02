import { sql } from 'drizzle-orm';
import {
  char,
  check,
  datetime,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';

export const systemRoles = ['admin', 'qa', 'member'] as const;
export type SystemRole = (typeof systemRoles)[number];

export const userStatuses = ['active', 'locked'] as const;
export type UserStatus = (typeof userStatuses)[number];

export const users = mysqlTable(
  'users',
  {
    id: char('id', { length: 36 }).primaryKey(),
    email: varchar('email', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 120 }).notNull(),
    systemRole: mysqlEnum('system_role', systemRoles).notNull().default('member'),
    status: mysqlEnum('status', userStatuses).notNull().default('active'),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 }).notNull(),
    lastLoginAt: datetime('last_login_at', { mode: 'date', fsp: 3 }),
  },
  (table) => [uniqueIndex('users_email_unique').on(table.email)],
);

export const userIdentities = mysqlTable(
  'user_identities',
  {
    id: char('id', { length: 36 }).primaryKey(),
    userId: char('user_id', { length: 36 })
      .notNull()
      .references(() => users.id),
    provider: varchar('provider', { length: 16 }).notNull(),
    issuer: varchar('issuer', { length: 255 }).notNull(),
    subject: varchar('subject', { length: 255 }).notNull(),
    emailAtLink: varchar('email_at_link', { length: 255 }).notNull(),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    uniqueIndex('user_identities_provider_issuer_subject_unique').on(
      table.provider,
      table.issuer,
      table.subject,
    ),
    uniqueIndex('user_identities_user_provider_unique').on(table.userId, table.provider),
  ],
);

export const sessions = mysqlTable(
  'sessions',
  {
    id: char('id', { length: 36 }).primaryKey(),
    userId: char('user_id', { length: 36 })
      .notNull()
      .references(() => users.id),
    tokenHash: char('token_hash', { length: 64 }).notNull(),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
    expiresAt: datetime('expires_at', { mode: 'date', fsp: 3 }).notNull(),
    revokedAt: datetime('revoked_at', { mode: 'date', fsp: 3 }),
    lastSeenAt: datetime('last_seen_at', { mode: 'date', fsp: 3 }),
    userAgent: varchar('user_agent', { length: 512 }),
  },
  (table) => [
    uniqueIndex('sessions_token_hash_unique').on(table.tokenHash),
    index('sessions_user_id_idx').on(table.userId),
    index('sessions_expires_at_idx').on(table.expiresAt),
  ],
);

export const authTransactions = mysqlTable(
  'auth_transactions',
  {
    id: char('id', { length: 36 }).primaryKey(),
    stateHash: char('state_hash', { length: 64 }).notNull(),
    nonce: varchar('nonce', { length: 128 }).notNull(),
    codeVerifier: varchar('code_verifier', { length: 128 }).notNull(),
    returnTo: varchar('return_to', { length: 512 }).notNull().default('/'),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
    expiresAt: datetime('expires_at', { mode: 'date', fsp: 3 }).notNull(),
    consumedAt: datetime('consumed_at', { mode: 'date', fsp: 3 }),
  },
  (table) => [
    uniqueIndex('auth_transactions_state_hash_unique').on(table.stateHash),
    index('auth_transactions_expires_at_idx').on(table.expiresAt),
  ],
);

export const accessRequestStatuses = ['pending', 'approved', 'rejected'] as const;
export type AccessRequestStatus = (typeof accessRequestStatuses)[number];

/** Yêu cầu cấp tài khoản tự phục vụ từ người dùng Google chưa được provision; một hàng cho mỗi email. */
export const accessRequests = mysqlTable(
  'access_requests',
  {
    id: char('id', { length: 36 }).primaryKey(),
    email: varchar('email', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 120 }).notNull(),
    status: mysqlEnum('status', accessRequestStatuses).notNull().default('pending'),
    requestCount: int('request_count').notNull().default(1),
    decidedBy: char('decided_by', { length: 36 }),
    decidedAt: datetime('decided_at', { mode: 'date', fsp: 3 }),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    uniqueIndex('access_requests_email_unique').on(table.email),
    index('access_requests_status_idx').on(table.status),
  ],
);

export const auditEvents = mysqlTable(
  'audit_events',
  {
    id: char('id', { length: 36 }).primaryKey(),
    actorUserId: char('actor_user_id', { length: 36 }),
    action: varchar('action', { length: 100 }).notNull(),
    targetType: varchar('target_type', { length: 64 }).notNull(),
    targetId: varchar('target_id', { length: 64 }).notNull(),
    metadataJson: json('metadata_json').$type<Record<string, unknown>>(),
    requestId: varchar('request_id', { length: 64 }),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    index('audit_events_actor_idx').on(table.actorUserId),
    index('audit_events_action_idx').on(table.action),
    index('audit_events_created_at_idx').on(table.createdAt),
  ],
);

export const projectStatuses = ['active', 'archived'] as const;
export type ProjectStatus = (typeof projectStatuses)[number];

export const projectRoles = ['manager', 'member', 'viewer'] as const;
export type ProjectRole = (typeof projectRoles)[number];

export const projectMemberStatuses = ['active', 'inactive'] as const;
export type ProjectMemberStatus = (typeof projectMemberStatuses)[number];

export const projectGrantCapabilities = ['schedule:read'] as const;
export type ProjectGrantCapability = (typeof projectGrantCapabilities)[number];

export const projects = mysqlTable(
  'projects',
  {
    id: char('id', { length: 36 }).primaryKey(),
    code: varchar('code', { length: 16 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    description: text('description'),
    status: mysqlEnum('status', projectStatuses).notNull().default('active'),
    revision: int('revision').notNull().default(1),
    // PIC phụ trách dự án (phân công, không phải quyền): tham chiếu mềm users.
    picUserId: char('pic_user_id', { length: 36 }),
    createdBy: char('created_by', { length: 36 }).notNull(),
    archivedAt: datetime('archived_at', { mode: 'date', fsp: 3 }),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    uniqueIndex('projects_code_unique').on(table.code),
    index('projects_status_idx').on(table.status),
  ],
);

export const projectLinkKinds = ['repo', 'spreadsheet', 'wiki', 'other'] as const;
export type ProjectLinkKind = (typeof projectLinkKinds)[number];

export const projectLinks = mysqlTable(
  'project_links',
  {
    id: char('id', { length: 36 }).primaryKey(),
    projectId: char('project_id', { length: 36 })
      .notNull()
      .references(() => projects.id),
    title: varchar('title', { length: 160 }).notNull(),
    url: varchar('url', { length: 1024 }).notNull(),
    kind: mysqlEnum('kind', projectLinkKinds).notNull().default('other'),
    sortOrder: int('sort_order').notNull().default(0),
    createdBy: char('created_by', { length: 36 }).notNull(),
    deletedAt: datetime('deleted_at', { mode: 'date', fsp: 3 }),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    index('project_links_project_idx').on(table.projectId, table.deletedAt, table.sortOrder),
  ],
);

export const projectMembers = mysqlTable(
  'project_members',
  {
    id: char('id', { length: 36 }).primaryKey(),
    projectId: char('project_id', { length: 36 })
      .notNull()
      .references(() => projects.id),
    // Tham chiếu mềm sang users (khác module): kiểm tra tồn tại ở service.
    userId: char('user_id', { length: 36 }).notNull(),
    // Chức danh hiển thị theo dự án (DEV/PM/GD...), không cấp thêm quyền.
    title: varchar('title', { length: 60 }),
    role: mysqlEnum('role', projectRoles).notNull(),
    status: mysqlEnum('status', projectMemberStatuses).notNull().default('active'),
    createdBy: char('created_by', { length: 36 }).notNull(),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    uniqueIndex('project_members_project_user_unique').on(table.projectId, table.userId),
    index('project_members_user_status_idx').on(table.userId, table.status),
    index('project_members_project_status_idx').on(table.projectId, table.status),
  ],
);

export const projectMemberGrants = mysqlTable(
  'project_member_grants',
  {
    id: char('id', { length: 36 }).primaryKey(),
    memberId: char('member_id', { length: 36 })
      .notNull()
      .references(() => projectMembers.id),
    capability: mysqlEnum('capability', projectGrantCapabilities).notNull(),
    grantedBy: char('granted_by', { length: 36 }).notNull(),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    uniqueIndex('project_member_grants_member_capability_unique').on(
      table.memberId,
      table.capability,
    ),
  ],
);

export const projectQaPositions = ['primary', 'secondary'] as const;
export type ProjectQaPosition = (typeof projectQaPositions)[number];

/** QA chính/phụ của dự án (phân công, không phải quyền): mỗi dự án tối đa một người mỗi vị trí. */
export const projectQaPositionAssignments = mysqlTable(
  'project_qa_positions',
  {
    id: char('id', { length: 36 }).primaryKey(),
    projectId: char('project_id', { length: 36 })
      .notNull()
      .references(() => projects.id),
    userId: char('user_id', { length: 36 }).notNull(),
    position: mysqlEnum('position', projectQaPositions).notNull(),
    assignedBy: char('assigned_by', { length: 36 }).notNull(),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    uniqueIndex('project_qa_positions_project_position_unique').on(table.projectId, table.position),
    uniqueIndex('project_qa_positions_project_user_unique').on(table.projectId, table.userId),
  ],
);

export const requestKinds = ['qa', 'server'] as const;
export type RequestKind = (typeof requestKinds)[number];

export const requestStatuses = ['submitted', 'accepted', 'completed', 'cancelled'] as const;
export type RequestStatus = (typeof requestStatuses)[number];

export const requestPriorities = ['low', 'normal', 'high', 'urgent'] as const;
export type RequestPriority = (typeof requestPriorities)[number];

export const serverModes = ['test', 'draft'] as const;
export type ServerMode = (typeof serverModes)[number];

export const requests = mysqlTable(
  'requests',
  {
    id: char('id', { length: 36 }).primaryKey(),
    projectId: char('project_id', { length: 36 })
      .notNull()
      .references(() => projects.id),
    kind: mysqlEnum('kind', requestKinds).notNull(),
    title: varchar('title', { length: 160 }).notNull(),
    description: text('description').notNull().default(''),
    priority: mysqlEnum('priority', requestPriorities).notNull().default('normal'),
    // Tham chiếu mềm sang users (khác module): kiểm tra tồn tại ở service.
    requesterId: char('requester_id', { length: 36 }).notNull(),
    status: mysqlEnum('status', requestStatuses).notNull().default('submitted'),
    revision: int('revision').notNull().default(1),
    estimatedMinutes: int('estimated_minutes'),
    mode: mysqlEnum('mode', serverModes),
    durationMinutes: int('duration_minutes'),
    acceptedAt: datetime('accepted_at', { mode: 'date', fsp: 3 }),
    acceptedBy: char('accepted_by', { length: 36 }),
    completedAt: datetime('completed_at', { mode: 'date', fsp: 3 }),
    completedBy: char('completed_by', { length: 36 }),
    cancelledAt: datetime('cancelled_at', { mode: 'date', fsp: 3 }),
    cancelledBy: char('cancelled_by', { length: 36 }),
    cancelReason: varchar('cancel_reason', { length: 500 }),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    index('requests_project_status_priority_idx').on(
      table.projectId,
      table.status,
      table.priority,
      table.createdAt,
    ),
    index('requests_status_kind_priority_idx').on(
      table.status,
      table.kind,
      table.priority,
      table.createdAt,
    ),
    index('requests_requester_created_idx').on(table.requesterId, table.createdAt),
    index('requests_status_created_idx').on(table.status, table.createdAt),
    check(
      'requests_kind_fields_check',
      sql`(\`kind\` = 'qa' AND \`mode\` IS NULL AND \`duration_minutes\` IS NULL) OR (\`kind\` = 'server' AND \`estimated_minutes\` IS NULL AND \`mode\` IS NOT NULL AND \`duration_minutes\` IS NOT NULL)`,
    ),
    check(
      'requests_completed_check',
      sql`\`status\` <> 'completed' OR (\`completed_at\` IS NOT NULL AND \`completed_by\` IS NOT NULL AND \`cancelled_at\` IS NULL)`,
    ),
    check(
      'requests_cancelled_check',
      sql`\`status\` <> 'cancelled' OR (\`cancelled_at\` IS NOT NULL AND \`cancelled_by\` IS NOT NULL AND \`cancel_reason\` IS NOT NULL)`,
    ),
  ],
);

export const requestEventActions = [
  'created',
  'updated',
  'accepted',
  'completed',
  'cancelled',
] as const;
export type RequestEventAction = (typeof requestEventActions)[number];

export const requestEvents = mysqlTable(
  'request_events',
  {
    id: char('id', { length: 36 }).primaryKey(),
    requestId: char('request_id', { length: 36 })
      .notNull()
      .references(() => requests.id),
    actorUserId: char('actor_user_id', { length: 36 }),
    action: mysqlEnum('action', requestEventActions).notNull(),
    fromStatus: mysqlEnum('from_status', requestStatuses),
    toStatus: mysqlEnum('to_status', requestStatuses).notNull(),
    changedFields: json('changed_fields'),
    reason: varchar('reason', { length: 500 }),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    index('request_events_request_created_idx').on(table.requestId, table.createdAt, table.id),
  ],
);

export const qaSessionStatuses = ['scheduled', 'completed', 'cancelled'] as const;
export type QaSessionStatus = (typeof qaSessionStatuses)[number];

/**
 * Phiên QA: tạo tối thiểu ở Phase 3 làm cổng hoàn tất yêu cầu (D3-02), Phase 4 bổ sung
 * khóa idempotency + bảng sự kiện bằng migration 0007 (không sửa migration cũ).
 */
export const qaSessions = mysqlTable(
  'qa_sessions',
  {
    id: char('id', { length: 36 }).primaryKey(),
    requestId: char('request_id', { length: 36 })
      .notNull()
      .references(() => requests.id),
    projectId: char('project_id', { length: 36 })
      .notNull()
      .references(() => projects.id),
    assigneeId: char('assignee_id', { length: 36 }).notNull(),
    startsAt: datetime('starts_at', { mode: 'date', fsp: 3 }).notNull(),
    endsAt: datetime('ends_at', { mode: 'date', fsp: 3 }).notNull(),
    status: mysqlEnum('status', qaSessionStatuses).notNull().default('scheduled'),
    note: varchar('note', { length: 1000 }),
    createdBy: char('created_by', { length: 36 }).notNull(),
    completedAt: datetime('completed_at', { mode: 'date', fsp: 3 }),
    completedBy: char('completed_by', { length: 36 }),
    cancelledAt: datetime('cancelled_at', { mode: 'date', fsp: 3 }),
    cancelledBy: char('cancelled_by', { length: 36 }),
    cancelReason: varchar('cancel_reason', { length: 500 }),
    idempotencyKey: varchar('idempotency_key', { length: 80 }),
    payloadHash: char('payload_hash', { length: 64 }),
    revision: int('revision').notNull().default(1),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    index('qa_sessions_assignee_status_time_idx').on(
      table.assigneeId,
      table.status,
      table.startsAt,
      table.endsAt,
    ),
    index('qa_sessions_request_status_idx').on(table.requestId, table.status),
    uniqueIndex('qa_sessions_creator_idempotency_unique').on(table.createdBy, table.idempotencyKey),
    check('qa_sessions_time_check', sql`\`starts_at\` < \`ends_at\``),
  ],
);

export const qaSessionEventActions = ['created', 'updated', 'completed', 'cancelled'] as const;
export type QaSessionEventAction = (typeof qaSessionEventActions)[number];

export const qaSessionEvents = mysqlTable(
  'qa_session_events',
  {
    id: char('id', { length: 36 }).primaryKey(),
    qaSessionId: char('qa_session_id', { length: 36 })
      .notNull()
      .references(() => qaSessions.id),
    actorUserId: char('actor_user_id', { length: 36 }),
    action: mysqlEnum('action', qaSessionEventActions).notNull(),
    fromStatus: mysqlEnum('from_status', qaSessionStatuses),
    toStatus: mysqlEnum('to_status', qaSessionStatuses).notNull(),
    changedFields: json('changed_fields'),
    reason: varchar('reason', { length: 500 }),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    index('qa_session_events_session_created_idx').on(table.qaSessionId, table.createdAt, table.id),
  ],
);

export const serverRunStatuses = [
  'queued',
  'scheduled',
  'in_progress',
  'blocked',
  'completed',
  'cancelled',
] as const;
export type ServerRunStatus = (typeof serverRunStatuses)[number];

/** Lượt Server (Phase 5): một yêu cầu loại `server` có đúng một lượt; kế hoạch do scheduler tính. */
export const serverRuns = mysqlTable(
  'server_runs',
  {
    id: char('id', { length: 36 }).primaryKey(),
    requestId: char('request_id', { length: 36 })
      .notNull()
      .references(() => requests.id),
    projectId: char('project_id', { length: 36 })
      .notNull()
      .references(() => projects.id),
    mode: mysqlEnum('mode', serverModes).notNull(),
    durationMinutes: int('duration_minutes').notNull(),
    status: mysqlEnum('status', serverRunStatuses).notNull().default('queued'),
    queuePosition: int('queue_position'),
    plannedLane: int('planned_lane'),
    plannedStartAt: datetime('planned_start_at', { mode: 'date', fsp: 3 }),
    plannedEndAt: datetime('planned_end_at', { mode: 'date', fsp: 3 }),
    actualStartAt: datetime('actual_start_at', { mode: 'date', fsp: 3 }),
    actualEndAt: datetime('actual_end_at', { mode: 'date', fsp: 3 }),
    blockedAt: datetime('blocked_at', { mode: 'date', fsp: 3 }),
    blockedReason: varchar('blocked_reason', { length: 500 }),
    revision: int('revision').notNull().default(1),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    uniqueIndex('server_runs_request_unique').on(table.requestId),
    index('server_runs_status_position_idx').on(table.status, table.queuePosition),
    index('server_runs_lane_start_idx').on(table.plannedLane, table.status, table.plannedStartAt),
    index('server_runs_project_status_idx').on(table.projectId, table.status),
    check(
      'server_runs_queue_position_check',
      sql`((\`status\` IN ('queued','scheduled') AND \`queue_position\` IS NOT NULL) OR (\`status\` NOT IN ('queued','scheduled') AND \`queue_position\` IS NULL))`,
    ),
    check('server_runs_lane_check', sql`\`planned_lane\` IS NULL OR \`planned_lane\` IN (1,2)`),
    check(
      'server_runs_in_progress_check',
      sql`\`status\` <> 'in_progress' OR \`actual_start_at\` IS NOT NULL`,
    ),
    check(
      'server_runs_blocked_check',
      sql`\`status\` <> 'blocked' OR (\`blocked_at\` IS NOT NULL AND \`blocked_reason\` IS NOT NULL)`,
    ),
    check(
      'server_runs_completed_check',
      sql`\`status\` <> 'completed' OR \`actual_end_at\` IS NOT NULL`,
    ),
  ],
);

/** Trạng thái hàng đợi toàn workspace: khóa dòng này tuần tự hóa mọi thao tác ghi hàng đợi. */
export const serverQueueState = mysqlTable('server_queue_state', {
  id: char('id', { length: 36 }).primaryKey(),
  version: int('version').notNull().default(1),
  updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 }).notNull(),
});

export const serverRunEventActions = [
  'created',
  'placed',
  'rescheduled',
  'unplaced',
  'reordered',
  'started',
  'blocked',
  'requeued',
  'completed',
  'cancelled',
] as const;
export type ServerRunEventAction = (typeof serverRunEventActions)[number];

export const serverRunEvents = mysqlTable(
  'server_run_events',
  {
    id: char('id', { length: 36 }).primaryKey(),
    runId: char('run_id', { length: 36 })
      .notNull()
      .references(() => serverRuns.id),
    requestId: char('request_id', { length: 36 })
      .notNull()
      .references(() => requests.id),
    // Null = hệ thống (scheduler tự xếp chỗ).
    actorUserId: char('actor_user_id', { length: 36 }),
    action: mysqlEnum('action', serverRunEventActions).notNull(),
    fromStatus: mysqlEnum('from_status', serverRunStatuses),
    toStatus: mysqlEnum('to_status', serverRunStatuses).notNull(),
    reason: varchar('reason', { length: 500 }),
    // Snapshot rút gọn {lane, startsAt, endsAt} trước/sau khi đổi kế hoạch; không nội dung nhạy cảm.
    snapshot: json('snapshot').$type<Record<string, unknown>>(),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    index('server_run_events_run_created_idx').on(table.runId, table.createdAt, table.id),
  ],
);

export const evidenceFiles = mysqlTable(
  'evidence_files',
  {
    id: char('id', { length: 36 }).primaryKey(),
    runId: char('run_id', { length: 36 })
      .notNull()
      .references(() => serverRuns.id),
    requestId: char('request_id', { length: 36 })
      .notNull()
      .references(() => requests.id),
    projectId: char('project_id', { length: 36 })
      .notNull()
      .references(() => projects.id),
    // Khóa lưu trữ nội bộ; không bao giờ xuất hiện trong response.
    storageKey: varchar('storage_key', { length: 255 }).notNull(),
    filename: varchar('filename', { length: 255 }).notNull(),
    mimeType: varchar('mime_type', { length: 64 }).notNull(),
    sizeBytes: int('size_bytes').notNull(),
    sha256: char('sha256', { length: 64 }).notNull(),
    uploadedBy: char('uploaded_by', { length: 36 }).notNull(),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    uniqueIndex('evidence_files_storage_key_unique').on(table.storageKey),
    index('evidence_files_run_created_idx').on(table.runId, table.createdAt),
  ],
);

/** Thông báo trong ứng dụng (Phase 5, P5-10 mở rộng): mỗi dòng cho đúng một người nhận. */
export const notifications = mysqlTable(
  'notifications',
  {
    id: char('id', { length: 36 }).primaryKey(),
    userId: char('user_id', { length: 36 }).notNull(),
    kind: varchar('kind', { length: 48 }).notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    body: varchar('body', { length: 500 }),
    targetType: varchar('target_type', { length: 32 }).notNull(),
    targetId: char('target_id', { length: 36 }).notNull(),
    readAt: datetime('read_at', { mode: 'date', fsp: 3 }),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [
    index('notifications_user_read_created_idx').on(table.userId, table.readAt, table.createdAt),
    index('notifications_user_created_idx').on(table.userId, table.createdAt),
  ],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type UserIdentity = typeof userIdentities.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type AuthTransaction = typeof authTransactions.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
export type ProjectLink = typeof projectLinks.$inferSelect;
export type NewProjectLink = typeof projectLinks.$inferInsert;
export type ProjectMember = typeof projectMembers.$inferSelect;
export type NewProjectMember = typeof projectMembers.$inferInsert;
export type ProjectMemberGrant = typeof projectMemberGrants.$inferSelect;
export type NewProjectMemberGrant = typeof projectMemberGrants.$inferInsert;
export type ProjectQaPositionAssignment = typeof projectQaPositionAssignments.$inferSelect;
export type NewProjectQaPositionAssignment = typeof projectQaPositionAssignments.$inferInsert;
export type AccessRequest = typeof accessRequests.$inferSelect;
export type NewAccessRequest = typeof accessRequests.$inferInsert;
export type Request = typeof requests.$inferSelect;
export type NewRequest = typeof requests.$inferInsert;
export type RequestEvent = typeof requestEvents.$inferSelect;
export type NewRequestEvent = typeof requestEvents.$inferInsert;
export type QaSession = typeof qaSessions.$inferSelect;
export type NewQaSession = typeof qaSessions.$inferInsert;
export type QaSessionEvent = typeof qaSessionEvents.$inferSelect;
export type NewQaSessionEvent = typeof qaSessionEvents.$inferInsert;
export type ServerRun = typeof serverRuns.$inferSelect;
export type NewServerRun = typeof serverRuns.$inferInsert;
export type ServerQueueState = typeof serverQueueState.$inferSelect;
export type ServerRunEvent = typeof serverRunEvents.$inferSelect;
export type NewServerRunEvent = typeof serverRunEvents.$inferInsert;
export type EvidenceFile = typeof evidenceFiles.$inferSelect;
export type NewEvidenceFile = typeof evidenceFiles.$inferInsert;
export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;
