import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { createDatabase, type DatabaseConnection } from './client.js';
import {
  projectMembers,
  projectQaPositionAssignments,
  projects,
  qaSessions,
  requestEvents,
  requests,
  serverQueueState,
  serverRunEvents,
  serverRuns,
  users,
  type RequestKind,
  type RequestPriority,
  type RequestStatus,
  type ServerMode,
  type ServerRunStatus,
  type SystemRole,
} from './schema.js';

export interface SeedAccount {
  email: string;
  displayName: string;
  systemRole: SystemRole;
}

export const DEV_SEED_ACCOUNTS: SeedAccount[] = [
  { email: 'admin@garena.vn', displayName: 'Quản trị Aether', systemRole: 'admin' },
  { email: 'qa@garena.vn', displayName: 'QA Aether', systemRole: 'qa' },
  { email: 'member@garena.vn', displayName: 'Thành viên Aether', systemRole: 'member' },
  { email: 'viewer@garena.vn', displayName: 'Người xem Aether', systemRole: 'member' },
];

export const DEV_SEED_PROJECT_CODE = 'DEMO';

export interface SeedDevOptions {
  /** Tạo dự án mẫu DEMO kèm phân công; test tắt để phạm vi dự án bắt đầu trống. */
  demoProject?: boolean;
}

export async function seedDevDatabase(
  databaseUrl: string,
  options: SeedDevOptions = {},
): Promise<void> {
  const connection = createDatabase(databaseUrl);
  try {
    const emails = DEV_SEED_ACCOUNTS.map((account) => account.email);
    const existing = await connection.db
      .select({ email: users.email })
      .from(users)
      .where(inArray(users.email, emails));
    const existingEmails = new Set(existing.map((row) => row.email));
    const now = new Date();

    for (const account of DEV_SEED_ACCOUNTS) {
      if (existingEmails.has(account.email)) {
        continue;
      }
      await connection.db.insert(users).values({
        id: randomUUID(),
        email: account.email,
        displayName: account.displayName,
        systemRole: account.systemRole,
        status: 'active',
        createdAt: now,
        updatedAt: now,
        lastLoginAt: null,
      });
    }

    const accounts = await connection.db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(inArray(users.email, emails));
    const idByEmail = new Map(accounts.map((account) => [account.email, account.id]));
    const adminId = idByEmail.get('admin@garena.vn');
    const qaId = idByEmail.get('qa@garena.vn');
    const memberId = idByEmail.get('member@garena.vn');
    const viewerId = idByEmail.get('viewer@garena.vn');
    if (!adminId || !qaId || !memberId || !viewerId) return;
    if (options.demoProject === false) return;

    const [existingProject] = await connection.db
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.code, DEV_SEED_PROJECT_CODE))
      .limit(1);

    let projectId = existingProject?.id;
    if (!projectId) {
      projectId = randomUUID();
      await connection.db.insert(projects).values({
        id: projectId,
        code: DEV_SEED_PROJECT_CODE,
        name: 'Dự án mẫu Aether',
        description:
          'Dự án mẫu cho môi trường phát triển: member@ làm Quản lý và PIC, qa@ làm QA chính, viewer@ chỉ xem.',
        status: 'active',
        revision: 1,
        picUserId: memberId,
        createdBy: adminId,
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
      });
    }

    const seedMembers: { userId: string; role: 'manager' | 'member' | 'viewer' }[] = [
      { userId: memberId, role: 'manager' },
      { userId: qaId, role: 'member' },
      { userId: viewerId, role: 'viewer' },
    ];
    for (const seedMember of seedMembers) {
      const [existing] = await connection.db
        .select({ id: projectMembers.id })
        .from(projectMembers)
        .where(
          and(
            eq(projectMembers.projectId, projectId),
            eq(projectMembers.userId, seedMember.userId),
          ),
        )
        .limit(1);
      if (!existing) {
        await connection.db.insert(projectMembers).values({
          id: randomUUID(),
          projectId,
          userId: seedMember.userId,
          role: seedMember.role,
          status: 'active',
          createdBy: adminId,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    const [existingQa] = await connection.db
      .select({ id: projectQaPositionAssignments.id })
      .from(projectQaPositionAssignments)
      .where(
        and(
          eq(projectQaPositionAssignments.projectId, projectId),
          eq(projectQaPositionAssignments.position, 'primary'),
        ),
      )
      .limit(1);
    if (!existingQa) {
      await connection.db.insert(projectQaPositionAssignments).values({
        id: randomUUID(),
        projectId,
        userId: qaId,
        position: 'primary',
        assignedBy: adminId,
        createdAt: now,
        updatedAt: now,
      });
    }

    await seedDemoRequests(connection.db, { projectId, qaId, memberId, now });
    await seedServerRuns(connection.db, { projectId, qaId, memberId, now });
    await seedSecondDemoProject(connection.db, { adminId, memberId, now });
  } finally {
    await connection.close();
  }
}

type SeedDatabase = DatabaseConnection['db'];

interface DemoRequestSeed {
  kind: RequestKind;
  title: string;
  description: string;
  priority: RequestPriority;
  status: RequestStatus;
  requesterId: string;
  estimatedMinutes: number | null;
  mode: ServerMode | null;
  durationMinutes: number | null;
  acceptedAt: Date | null;
  acceptedBy: string | null;
  completedAt: Date | null;
  completedBy: string | null;
  cancelledAt: Date | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Request + phiên mẫu trên DEMO cho nghiệm thu Phase 3 (idempotent theo dự án). */
async function seedDemoRequests(
  db: SeedDatabase,
  ids: { projectId: string; qaId: string; memberId: string; now: Date },
): Promise<void> {
  const [existing] = await db
    .select({ id: requests.id })
    .from(requests)
    .where(eq(requests.projectId, ids.projectId))
    .limit(1);
  if (existing) return;

  const hoursAgo = (hours: number) => new Date(ids.now.getTime() - hours * 3_600_000);
  const hoursAhead = (hours: number) => new Date(ids.now.getTime() + hours * 3_600_000);
  const { projectId, qaId, memberId } = ids;

  const specs: DemoRequestSeed[] = [
    {
      kind: 'qa',
      title: 'Kiểm thử luồng thanh toán',
      description: 'Kiểm thử toàn bộ luồng tạo đơn, thanh toán và xác nhận đơn trên staging.',
      priority: 'urgent',
      status: 'submitted',
      requesterId: memberId,
      estimatedMinutes: 240,
      mode: null,
      durationMinutes: null,
      acceptedAt: null,
      acceptedBy: null,
      completedAt: null,
      completedBy: null,
      cancelledAt: null,
      cancelledBy: null,
      cancelReason: null,
      createdAt: hoursAgo(50),
      updatedAt: hoursAgo(50),
    },
    {
      kind: 'qa',
      title: 'Hồi quy tính năng đăng nhập',
      description: 'Đăng nhập Google, đăng nhập bằng thiết bị nhớ và thu hồi phiên.',
      priority: 'high',
      status: 'accepted',
      requesterId: memberId,
      estimatedMinutes: 120,
      mode: null,
      durationMinutes: null,
      acceptedAt: hoursAgo(72),
      acceptedBy: qaId,
      completedAt: null,
      completedBy: null,
      cancelledAt: null,
      cancelledBy: null,
      cancelReason: null,
      createdAt: hoursAgo(96),
      updatedAt: hoursAgo(72),
    },
    {
      kind: 'qa',
      title: 'Kiểm tra hiển thị thông báo khuyến mãi',
      description: 'Thông báo ở trang chủ và trong giỏ hàng trên mobile lẫn desktop.',
      priority: 'normal',
      status: 'accepted',
      requesterId: qaId,
      estimatedMinutes: 60,
      mode: null,
      durationMinutes: null,
      acceptedAt: hoursAgo(48),
      acceptedBy: qaId,
      completedAt: null,
      completedBy: null,
      cancelledAt: null,
      cancelledBy: null,
      cancelReason: null,
      createdAt: hoursAgo(52),
      updatedAt: hoursAgo(48),
    },
    {
      kind: 'server',
      title: 'Chạy test hồi quy gói bản đồ',
      description: 'Lượt Server test 360 phút trên build mới nhất của gói bản đồ.',
      priority: 'high',
      status: 'submitted',
      requesterId: memberId,
      estimatedMinutes: null,
      mode: 'test',
      durationMinutes: 360,
      acceptedAt: null,
      acceptedBy: null,
      completedAt: null,
      completedBy: null,
      cancelledAt: null,
      cancelledBy: null,
      cancelReason: null,
      createdAt: hoursAgo(26),
      updatedAt: hoursAgo(26),
    },
    {
      kind: 'server',
      title: 'Draft lượt chạy kiểm thử đồ hoạ',
      description: 'Draft 90 phút kiểm tra hiệu năng đồ hoạ trên thiết bị thật.',
      priority: 'normal',
      status: 'submitted',
      requesterId: qaId,
      estimatedMinutes: null,
      mode: 'draft',
      durationMinutes: 90,
      acceptedAt: null,
      acceptedBy: null,
      completedAt: null,
      completedBy: null,
      cancelledAt: null,
      cancelledBy: null,
      cancelReason: null,
      createdAt: hoursAgo(5),
      updatedAt: hoursAgo(5),
    },
    {
      kind: 'qa',
      title: 'Kiểm thử đăng nhập Google',
      description: 'Luồng đăng nhập Google lần đầu với tài khoản được cấp trước.',
      priority: 'low',
      status: 'completed',
      requesterId: memberId,
      estimatedMinutes: 60,
      mode: null,
      durationMinutes: null,
      acceptedAt: hoursAgo(120),
      acceptedBy: qaId,
      completedAt: hoursAgo(96),
      completedBy: qaId,
      cancelledAt: null,
      cancelledBy: null,
      cancelReason: null,
      createdAt: hoursAgo(144),
      updatedAt: hoursAgo(96),
    },
    {
      kind: 'qa',
      title: 'Thử nghiệm giao diện đặt phòng cũ',
      description: 'Bản thử giao diện đã bị thay bằng thiết kế mới.',
      priority: 'normal',
      status: 'cancelled',
      requesterId: memberId,
      estimatedMinutes: 45,
      mode: null,
      durationMinutes: null,
      acceptedAt: null,
      acceptedBy: null,
      completedAt: null,
      completedBy: null,
      cancelledAt: hoursAgo(48),
      cancelledBy: memberId,
      cancelReason: 'Tính năng đã hoãn sang quý sau, tạo lại khi có kế hoạch mới.',
      createdAt: hoursAgo(72),
      updatedAt: hoursAgo(48),
    },
  ];

  const idByTitle = new Map<string, string>();
  for (const spec of specs) {
    const id = randomUUID();
    idByTitle.set(spec.title, id);
    await db.insert(requests).values({
      id,
      projectId,
      kind: spec.kind,
      title: spec.title,
      description: spec.description,
      priority: spec.priority,
      requesterId: spec.requesterId,
      status: spec.status,
      revision: 1,
      estimatedMinutes: spec.estimatedMinutes,
      mode: spec.mode,
      durationMinutes: spec.durationMinutes,
      acceptedAt: spec.acceptedAt,
      acceptedBy: spec.acceptedBy,
      completedAt: spec.completedAt,
      completedBy: spec.completedBy,
      cancelledAt: spec.cancelledAt,
      cancelledBy: spec.cancelledBy,
      cancelReason: spec.cancelReason,
      createdAt: spec.createdAt,
      updatedAt: spec.updatedAt,
    });
    await db.insert(requestEvents).values({
      id: randomUUID(),
      requestId: id,
      actorUserId: spec.requesterId,
      action: 'created',
      fromStatus: null,
      toStatus: 'submitted',
      changedFields: [],
      reason: null,
      createdAt: spec.createdAt,
    });
    if (spec.acceptedAt) {
      await db.insert(requestEvents).values({
        id: randomUUID(),
        requestId: id,
        actorUserId: spec.acceptedBy,
        action: 'accepted',
        fromStatus: 'submitted',
        toStatus: 'accepted',
        changedFields: [],
        reason: null,
        createdAt: spec.acceptedAt,
      });
    }
    if (spec.completedAt) {
      await db.insert(requestEvents).values({
        id: randomUUID(),
        requestId: id,
        actorUserId: spec.completedBy,
        action: 'completed',
        fromStatus: 'accepted',
        toStatus: 'completed',
        changedFields: [],
        reason: null,
        createdAt: spec.completedAt,
      });
    }
    if (spec.cancelledAt) {
      await db.insert(requestEvents).values({
        id: randomUUID(),
        requestId: id,
        actorUserId: spec.cancelledBy,
        action: 'cancelled',
        fromStatus: 'submitted',
        toStatus: 'cancelled',
        changedFields: [],
        reason: spec.cancelReason,
        createdAt: spec.cancelledAt,
      });
    }
  }

  const sessionSpecs = [
    {
      title: 'Hồi quy tính năng đăng nhập',
      startsAt: hoursAgo(26),
      endsAt: hoursAgo(24),
      status: 'completed' as const,
      completedAt: hoursAgo(24),
    },
    {
      title: 'Kiểm tra hiển thị thông báo khuyến mãi',
      startsAt: hoursAgo(30),
      endsAt: hoursAgo(28),
      status: 'completed' as const,
      completedAt: hoursAgo(28),
    },
    {
      title: 'Kiểm tra hiển thị thông báo khuyến mãi',
      startsAt: hoursAhead(48),
      endsAt: hoursAhead(49),
      status: 'scheduled' as const,
      completedAt: null,
    },
    {
      title: 'Kiểm thử đăng nhập Google',
      startsAt: hoursAgo(122),
      endsAt: hoursAgo(120),
      status: 'completed' as const,
      completedAt: hoursAgo(120),
    },
  ];
  for (const session of sessionSpecs) {
    const requestId = idByTitle.get(session.title);
    if (!requestId) continue;
    await db.insert(qaSessions).values({
      id: randomUUID(),
      requestId,
      projectId,
      assigneeId: qaId,
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      status: session.status,
      note: 'Dữ liệu mẫu cho nghiệm thu Phase 3.',
      createdBy: qaId,
      completedAt: session.completedAt,
      completedBy: session.completedAt ? qaId : null,
      cancelledAt: null,
      cancelledBy: null,
      cancelReason: null,
      revision: 1,
      createdAt: session.startsAt,
      updatedAt: session.completedAt ?? session.startsAt,
    });
  }
}

/** Khóa singleton hàng đợi dùng chung với API (`QUEUE_STATE_ID` ở module server-queue). */
const SERVER_QUEUE_STATE_SEED_ID = '00000000-0000-4000-8000-000000000001';

const VN_DAY_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Mốc giờ tường Việt Nam (UTC+7 cố định) cho một ngày cách `now` số ngày. */
function vnSeedTime(now: Date, dayOffset: number, hourVN: number, minuteVN = 0): Date {
  const [year, month, day] = VN_DAY_FORMAT.format(now).split('-').map(Number);
  const base = new Date(Date.UTC(year!, month! - 1, day! + dayOffset, hourVN - 7, minuteVN));
  return base;
}

function floorToFiveMinutes(date: Date): Date {
  return new Date(Math.floor(date.getTime() / 300_000) * 300_000);
}

interface SeedRunEventSpec {
  action: (typeof serverRunEvents.$inferInsert)['action'];
  fromStatus: ServerRunStatus | null;
  toStatus: ServerRunStatus;
  actorUserId: string | null;
  reason?: string | null;
  snapshot?: Record<string, unknown> | null;
  at: Date;
}

interface SeedServerRunSpec {
  title: string;
  description: string;
  priority: RequestPriority;
  mode: ServerMode;
  durationMinutes: number;
  requesterId: string;
  requestStatus: RequestStatus;
  requestRevision: number;
  acceptedAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  runStatus: ServerRunStatus;
  runRevision: number;
  queuePosition: number | null;
  plannedLane: number | null;
  plannedStartAt: Date | null;
  plannedEndAt: Date | null;
  actualStartAt: Date | null;
  actualEndAt: Date | null;
  blockedAt: Date | null;
  blockedReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  events: SeedRunEventSpec[];
}

/**
 * Lượt Server mẫu đủ sáu trạng thái trên DEMO cho nghiệm thu Phase 5 (5F):
 * scheduled (vị trí 1) → queued (vị trí 2) liên tục, cộng in_progress/blocked/completed/cancelled.
 * Idempotent theo tiêu đề trong DEMO; chạy lại không nhân đôi.
 */
async function seedServerRuns(
  db: SeedDatabase,
  ids: { projectId: string; qaId: string; memberId: string; now: Date },
): Promise<void> {
  const { projectId, qaId, memberId, now } = ids;
  await db
    .insert(serverQueueState)
    .values({ id: SERVER_QUEUE_STATE_SEED_ID, version: 1, updatedAt: now })
    .onDuplicateKeyUpdate({ set: { id: SERVER_QUEUE_STATE_SEED_ID } });

  const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000);
  const tomorrow0900 = vnSeedTime(now, 1, 9);
  const tomorrow0930 = new Date(tomorrow0900.getTime() + 30 * 60_000);
  const yesterday1000 = vnSeedTime(now, -1, 10);
  const yesterday1100 = new Date(yesterday1000.getTime() + 3_600_000);
  const today1100 = vnSeedTime(now, 0, 11);
  const today1130 = new Date(today1100.getTime() + 30 * 60_000);
  const runningStart = floorToFiveMinutes(new Date(now.getTime() - 15 * 60_000));
  const runningEnd = new Date(runningStart.getTime() + 360 * 60_000);
  const blockedStart = floorToFiveMinutes(hoursAgo(3));
  const blockedAt = floorToFiveMinutes(hoursAgo(2));
  const cancelledAt = hoursAgo(1);

  const snapshot = (lane: number, startsAt: Date, endsAt: Date) => ({
    lane,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
  });
  const createdEvent = (at: Date): SeedRunEventSpec => ({
    action: 'created',
    fromStatus: null,
    toStatus: 'queued',
    actorUserId: qaId,
    at,
  });
  const placedEvent = (lane: number, startsAt: Date, endsAt: Date, at: Date): SeedRunEventSpec => ({
    action: 'placed',
    fromStatus: 'queued',
    toStatus: 'scheduled',
    actorUserId: qaId,
    snapshot: { after: snapshot(lane, startsAt, endsAt) },
    at,
  });

  const specs: SeedServerRunSpec[] = [
    {
      title: 'Server mẫu — đã xếp lịch',
      description: 'Lượt draft đã được scheduler xếp vào làn 1 ngày mai.',
      priority: 'normal',
      mode: 'draft',
      durationMinutes: 30,
      requesterId: memberId,
      requestStatus: 'accepted',
      requestRevision: 2,
      acceptedAt: hoursAgo(4),
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      runStatus: 'scheduled',
      runRevision: 1,
      queuePosition: 1,
      plannedLane: 1,
      plannedStartAt: tomorrow0900,
      plannedEndAt: tomorrow0930,
      actualStartAt: null,
      actualEndAt: null,
      blockedAt: null,
      blockedReason: null,
      createdAt: hoursAgo(4),
      updatedAt: hoursAgo(4),
      events: [createdEvent(hoursAgo(4)), placedEvent(1, tomorrow0900, tomorrow0930, hoursAgo(4))],
    },
    {
      title: 'Server mẫu — chưa có chỗ',
      description: 'Lượt đã tiếp nhận nhưng chưa có chỗ trong tầm đặt lịch.',
      priority: 'low',
      mode: 'draft',
      durationMinutes: 60,
      requesterId: memberId,
      requestStatus: 'accepted',
      requestRevision: 2,
      acceptedAt: hoursAgo(3),
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      runStatus: 'queued',
      runRevision: 1,
      queuePosition: 2,
      plannedLane: null,
      plannedStartAt: null,
      plannedEndAt: null,
      actualStartAt: null,
      actualEndAt: null,
      blockedAt: null,
      blockedReason: null,
      createdAt: hoursAgo(3),
      updatedAt: hoursAgo(3),
      events: [createdEvent(hoursAgo(3))],
    },
    {
      title: 'Server mẫu — đang chạy',
      description: 'Lượt test 360 phút đang chạy trên làn 2 (mốc xác nhận trên web).',
      priority: 'high',
      mode: 'test',
      durationMinutes: 360,
      requesterId: memberId,
      requestStatus: 'accepted',
      requestRevision: 2,
      acceptedAt: hoursAgo(6),
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      runStatus: 'in_progress',
      runRevision: 2,
      queuePosition: null,
      plannedLane: 2,
      plannedStartAt: runningStart,
      plannedEndAt: runningEnd,
      actualStartAt: runningStart,
      actualEndAt: null,
      blockedAt: null,
      blockedReason: null,
      createdAt: hoursAgo(6),
      updatedAt: runningStart,
      events: [
        createdEvent(hoursAgo(6)),
        placedEvent(2, runningStart, runningEnd, hoursAgo(6)),
        {
          action: 'started',
          fromStatus: 'scheduled',
          toStatus: 'in_progress',
          actorUserId: qaId,
          snapshot: { after: snapshot(2, runningStart, runningEnd) },
          at: runningStart,
        },
      ],
    },
    {
      title: 'Server mẫu — tạm dừng',
      description: 'Lượt bị chặn giữa chừng vì Dev chưa trả hàng; cần đưa lại hàng đợi.',
      priority: 'normal',
      mode: 'draft',
      durationMinutes: 60,
      requesterId: qaId,
      requestStatus: 'accepted',
      requestRevision: 2,
      acceptedAt: hoursAgo(5),
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      runStatus: 'blocked',
      runRevision: 3,
      queuePosition: null,
      plannedLane: null,
      plannedStartAt: null,
      plannedEndAt: null,
      actualStartAt: blockedStart,
      actualEndAt: null,
      blockedAt,
      blockedReason: 'Dev chưa trả hàng (dữ liệu mẫu).',
      createdAt: hoursAgo(5),
      updatedAt: blockedAt,
      events: [
        createdEvent(hoursAgo(5)),
        placedEvent(1, blockedStart, new Date(blockedStart.getTime() + 3_600_000), hoursAgo(5)),
        {
          action: 'started',
          fromStatus: 'scheduled',
          toStatus: 'in_progress',
          actorUserId: qaId,
          at: blockedStart,
        },
        {
          action: 'blocked',
          fromStatus: 'in_progress',
          toStatus: 'blocked',
          actorUserId: qaId,
          reason: 'Dev chưa trả hàng (dữ liệu mẫu).',
          at: blockedAt,
        },
      ],
    },
    {
      title: 'Server mẫu — đã hoàn tất',
      description: 'Lượt đã chạy xong hôm qua và yêu cầu liên quan đã hoàn tất.',
      priority: 'normal',
      mode: 'draft',
      durationMinutes: 60,
      requesterId: memberId,
      requestStatus: 'completed',
      requestRevision: 3,
      acceptedAt: hoursAgo(30),
      completedAt: yesterday1100,
      cancelledAt: null,
      cancelReason: null,
      runStatus: 'completed',
      runRevision: 3,
      queuePosition: null,
      plannedLane: null,
      plannedStartAt: null,
      plannedEndAt: null,
      actualStartAt: yesterday1000,
      actualEndAt: yesterday1100,
      blockedAt: null,
      blockedReason: null,
      createdAt: hoursAgo(30),
      updatedAt: yesterday1100,
      events: [
        createdEvent(hoursAgo(30)),
        placedEvent(1, yesterday1000, yesterday1100, hoursAgo(30)),
        {
          action: 'started',
          fromStatus: 'scheduled',
          toStatus: 'in_progress',
          actorUserId: qaId,
          at: yesterday1000,
        },
        {
          action: 'completed',
          fromStatus: 'in_progress',
          toStatus: 'completed',
          actorUserId: qaId,
          snapshot: { before: snapshot(1, yesterday1000, yesterday1100) },
          at: yesterday1100,
        },
      ],
    },
    {
      title: 'Server mẫu — đã hủy',
      description: 'Lượt đã hủy kèm lý do; yêu cầu liên quan ở trạng thái đã hủy.',
      priority: 'low',
      mode: 'draft',
      durationMinutes: 30,
      requesterId: memberId,
      requestStatus: 'cancelled',
      requestRevision: 3,
      acceptedAt: hoursAgo(8),
      completedAt: null,
      cancelledAt,
      cancelReason: 'Không còn nhu cầu lượt mẫu này.',
      runStatus: 'cancelled',
      runRevision: 2,
      queuePosition: null,
      plannedLane: null,
      plannedStartAt: null,
      plannedEndAt: null,
      actualStartAt: null,
      actualEndAt: null,
      blockedAt: null,
      blockedReason: null,
      createdAt: hoursAgo(8),
      updatedAt: cancelledAt,
      events: [
        createdEvent(hoursAgo(8)),
        placedEvent(1, today1100, today1130, hoursAgo(8)),
        {
          action: 'cancelled',
          fromStatus: 'scheduled',
          toStatus: 'cancelled',
          actorUserId: qaId,
          reason: 'Không còn nhu cầu lượt mẫu này.',
          snapshot: { before: snapshot(1, today1100, today1130) },
          at: cancelledAt,
        },
      ],
    },
  ];

  for (const spec of specs) {
    const [existingRequest] = await db
      .select({ id: requests.id })
      .from(requests)
      .where(and(eq(requests.projectId, projectId), eq(requests.title, spec.title)))
      .limit(1);
    if (existingRequest) continue;

    const requestId = randomUUID();
    const runId = randomUUID();
    await db.insert(requests).values({
      id: requestId,
      projectId,
      kind: 'server',
      title: spec.title,
      description: spec.description,
      priority: spec.priority,
      requesterId: spec.requesterId,
      status: spec.requestStatus,
      revision: spec.requestRevision,
      estimatedMinutes: null,
      mode: spec.mode,
      durationMinutes: spec.durationMinutes,
      acceptedAt: spec.acceptedAt,
      acceptedBy: spec.acceptedAt ? qaId : null,
      completedAt: spec.completedAt,
      completedBy: spec.completedAt ? qaId : null,
      cancelledAt: spec.cancelledAt,
      cancelledBy: spec.cancelledAt ? qaId : null,
      cancelReason: spec.cancelReason,
      createdAt: spec.createdAt,
      updatedAt: spec.updatedAt,
    });
    await db.insert(requestEvents).values([
      {
        id: randomUUID(),
        requestId,
        actorUserId: spec.requesterId,
        action: 'created',
        fromStatus: null,
        toStatus: 'submitted',
        changedFields: [],
        reason: null,
        createdAt: spec.createdAt,
      },
      ...(spec.acceptedAt
        ? [
            {
              id: randomUUID(),
              requestId,
              actorUserId: qaId,
              action: 'accepted' as const,
              fromStatus: 'submitted' as const,
              toStatus: 'accepted' as const,
              changedFields: [],
              reason: null,
              createdAt: spec.acceptedAt,
            },
          ]
        : []),
      ...(spec.completedAt
        ? [
            {
              id: randomUUID(),
              requestId,
              actorUserId: qaId,
              action: 'completed' as const,
              fromStatus: 'accepted' as const,
              toStatus: 'completed' as const,
              changedFields: [],
              reason: null,
              createdAt: spec.completedAt,
            },
          ]
        : []),
      ...(spec.cancelledAt
        ? [
            {
              id: randomUUID(),
              requestId,
              actorUserId: qaId,
              action: 'cancelled' as const,
              fromStatus: 'accepted' as const,
              toStatus: 'cancelled' as const,
              changedFields: [],
              reason: spec.cancelReason,
              createdAt: spec.cancelledAt,
            },
          ]
        : []),
    ]);

    await db.insert(serverRuns).values({
      id: runId,
      requestId,
      projectId,
      mode: spec.mode,
      durationMinutes: spec.durationMinutes,
      status: spec.runStatus,
      queuePosition: spec.queuePosition,
      plannedLane: spec.plannedLane,
      plannedStartAt: spec.plannedStartAt,
      plannedEndAt: spec.plannedEndAt,
      actualStartAt: spec.actualStartAt,
      actualEndAt: spec.actualEndAt,
      blockedAt: spec.blockedAt,
      blockedReason: spec.blockedReason,
      revision: spec.runRevision,
      createdAt: spec.createdAt,
      updatedAt: spec.updatedAt,
    });
    for (const event of spec.events) {
      await db.insert(serverRunEvents).values({
        id: randomUUID(),
        runId,
        requestId,
        actorUserId: event.actorUserId,
        action: event.action,
        fromStatus: event.fromStatus,
        toStatus: event.toStatus,
        reason: event.reason ?? null,
        snapshot: event.snapshot ?? null,
        createdAt: event.at,
      });
    }
  }
}

/** Dự án mẫu thứ hai + một yêu cầu, để kiểm chứng phạm vi danh sách toàn cục. */
async function seedSecondDemoProject(
  db: SeedDatabase,
  ids: { adminId: string; memberId: string; now: Date },
): Promise<void> {
  const [existingProject] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.code, 'DEMO2'))
    .limit(1);

  let projectId = existingProject?.id;
  if (!projectId) {
    projectId = randomUUID();
    await db.insert(projects).values({
      id: projectId,
      code: 'DEMO2',
      name: 'Dự án mẫu thứ hai',
      description: 'Dự án mẫu thứ hai cho nghiệm thu phạm vi: member@ là thành viên thường.',
      status: 'active',
      revision: 1,
      picUserId: ids.memberId,
      createdBy: ids.adminId,
      archivedAt: null,
      createdAt: ids.now,
      updatedAt: ids.now,
    });
    await db.insert(projectMembers).values({
      id: randomUUID(),
      projectId,
      userId: ids.memberId,
      role: 'member',
      status: 'active',
      createdBy: ids.adminId,
      createdAt: ids.now,
      updatedAt: ids.now,
    });
  }

  const [existingRequest] = await db
    .select({ id: requests.id })
    .from(requests)
    .where(eq(requests.projectId, projectId))
    .limit(1);
  if (existingRequest) return;

  const createdAt = new Date(ids.now.getTime() - 10 * 3_600_000);
  const requestId = randomUUID();
  await db.insert(requests).values({
    id: requestId,
    projectId,
    kind: 'qa',
    title: 'Kiểm thử dự án thứ hai',
    description: 'Yêu cầu mẫu thuộc dự án thứ hai để đối chiếu phạm vi danh sách.',
    priority: 'normal',
    requesterId: ids.memberId,
    status: 'submitted',
    revision: 1,
    estimatedMinutes: 90,
    mode: null,
    durationMinutes: null,
    acceptedAt: null,
    acceptedBy: null,
    completedAt: null,
    completedBy: null,
    cancelledAt: null,
    cancelledBy: null,
    cancelReason: null,
    createdAt,
    updatedAt: createdAt,
  });
  await db.insert(requestEvents).values({
    id: randomUUID(),
    requestId,
    actorUserId: ids.memberId,
    action: 'created',
    fromStatus: null,
    toStatus: 'submitted',
    changedFields: [],
    reason: null,
    createdAt,
  });
}
