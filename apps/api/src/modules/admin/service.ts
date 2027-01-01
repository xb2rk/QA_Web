import { can, type AccessActor } from '@aether/access';
import { apiErrorMessages, type AuditListQuery, type AuditLogEntry } from '@aether/contracts';
import type { Database } from '@aether/db';
import { AppError } from '../../lib/errors.js';
import type { AuthUser } from '../identity/index.js';
import * as queries from './queries.js';

export class AuditService {
  constructor(private readonly db: Database) {}

  async listAudit(
    actorUser: AuthUser,
    query: AuditListQuery,
  ): Promise<{ items: AuditLogEntry[]; total: number; page: number; pageSize: number }> {
    const actor: AccessActor = {
      userId: actorUser.id,
      systemRole: actorUser.systemRole,
      memberships: [],
    };
    if (!can(actor, 'audit:read', { scope: 'global' })) {
      throw new AppError('FORBIDDEN', apiErrorMessages.FORBIDDEN, 403);
    }

    const { items, total } = await queries.listAuditEntries(this.db, {
      actorUserId: query.actorUserId,
      action: query.action,
      targetType: query.targetType,
      targetId: query.targetId,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      page: query.page,
      pageSize: query.pageSize,
    });

    const actorIds = [
      ...new Set(items.flatMap((row) => (row.actorUserId ? [row.actorUserId] : []))),
    ];
    const actors = await queries.findAuditActorSummaries(this.db, actorIds);

    return {
      items: items.map((row) => ({
        id: row.id,
        actor: row.actorUserId ? (actors.get(row.actorUserId) ?? null) : null,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        metadata: row.metadataJson,
        requestId: row.requestId,
        createdAt: row.createdAt.toISOString(),
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }
}
