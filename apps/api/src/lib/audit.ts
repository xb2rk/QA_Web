import { randomUUID } from 'node:crypto';
import { auditEvents, type Database } from '@aether/db';

export interface AuditEventInput {
  actorUserId?: string | null;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown>;
  requestId?: string | null;
}

export async function writeAuditEvent(
  db: Database,
  input: AuditEventInput,
  now: Date,
): Promise<void> {
  await db.insert(auditEvents).values({
    id: randomUUID(),
    actorUserId: input.actorUserId ?? null,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    metadataJson: input.metadata ?? null,
    requestId: input.requestId ?? null,
    createdAt: now,
  });
}
