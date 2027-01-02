import { randomUUID } from 'node:crypto';
import type { ApiEnv } from '@aether/config';
import type { ApiErrorCode } from '@aether/contracts';
import type { Database, SystemRole, User, UserStatus } from '@aether/db';
import { writeAuditEvent } from '../../lib/audit.js';
import { createOpaqueToken, generateAuthSecrets, sha256Hex } from '../../lib/auth-crypto.js';
import { AppError, authError, isUniqueViolation } from '../../lib/errors.js';
import { notifyUsers } from '../../lib/notifications.js';
import {
  isEmailAllowed,
  isValidEmail,
  normalizeEmail,
  sanitizeReturnTo,
} from '../../lib/validation.js';
import { getSessionTokens } from './cookies.js';
import type { IdentityProvider } from './provider.js';
import * as queries from './queries.js';

const AUTH_TRANSACTION_TTL_MS = 10 * 60 * 1000;
const SESSION_TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  systemRole: SystemRole;
  status: UserStatus;
}

export interface IdentityServiceOptions {
  db: Database;
  env: ApiEnv;
  identityProvider: IdentityProvider | null;
  now?: () => Date;
}

function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    systemRole: user.systemRole,
    status: user.status,
  };
}

export class IdentityService {
  private readonly db: Database;
  private readonly env: ApiEnv;
  private readonly provider: IdentityProvider | null;
  private readonly now: () => Date;

  constructor(options: IdentityServiceOptions) {
    this.db = options.db;
    this.env = options.env;
    this.provider = options.identityProvider;
    this.now = options.now ?? (() => new Date());
  }

  isGoogleConfigured(): boolean {
    return this.provider !== null;
  }

  isDevLoginEnabled(): boolean {
    return (
      this.env.APP_ENV !== 'production' && this.env.DEBUG_TOOLS_ENABLED && this.env.DEV_AUTH_ENABLED
    );
  }

  getAuthConfig(): { googleLoginEnabled: boolean; devLoginEnabled: boolean } {
    return {
      googleLoginEnabled: this.isGoogleConfigured(),
      devLoginEnabled: this.isDevLoginEnabled(),
    };
  }

  async startGoogleLogin(input: {
    returnTo: string | undefined;
  }): Promise<{ url: string; state: string }> {
    if (!this.provider) {
      throw authError('AUTH_NOT_CONFIGURED', 503);
    }

    const now = this.now();
    const secrets = generateAuthSecrets();

    await queries.insertAuthTransaction(this.db, {
      id: randomUUID(),
      stateHash: sha256Hex(secrets.state),
      nonce: secrets.nonce,
      codeVerifier: secrets.codeVerifier,
      returnTo: sanitizeReturnTo(input.returnTo),
      createdAt: now,
      expiresAt: new Date(now.getTime() + AUTH_TRANSACTION_TTL_MS),
      consumedAt: null,
    });

    try {
      const url = await this.provider.buildAuthorizationUrl({
        redirectUri: this.env.GOOGLE_REDIRECT_URI,
        state: secrets.state,
        nonce: secrets.nonce,
        codeChallenge: secrets.codeChallenge,
      });
      return { url, state: secrets.state };
    } catch {
      throw authError('AUTH_CALLBACK_FAILED', 502);
    }
  }

  async handleGoogleCallback(input: {
    code: string | undefined;
    state: string | undefined;
    stateCookie: string | undefined;
    currentUrl: URL;
    userAgent: string | undefined;
    requestId: string;
  }): Promise<{ returnTo: string; sessionToken: string }> {
    const now = this.now();

    if (!this.provider) {
      return this.failLogin('AUTH_NOT_CONFIGURED', {
        requestId: input.requestId,
        statusCode: 503,
      });
    }

    if (!input.state || !input.stateCookie || input.state !== input.stateCookie) {
      return this.failLogin('AUTH_STATE_INVALID', {
        requestId: input.requestId,
        statusCode: 400,
      });
    }

    const transaction = await queries.consumeAuthTransaction(this.db, sha256Hex(input.state), now);
    if (!transaction) {
      return this.failLogin('AUTH_STATE_INVALID', {
        requestId: input.requestId,
        statusCode: 400,
      });
    }

    if (!input.code) {
      return this.failLogin('AUTH_CALLBACK_FAILED', {
        requestId: input.requestId,
        statusCode: 502,
      });
    }

    let claims;
    try {
      claims = await this.provider.exchangeCode({
        code: input.code,
        state: input.state,
        nonce: transaction.nonce,
        codeVerifier: transaction.codeVerifier,
        redirectUri: this.env.GOOGLE_REDIRECT_URI,
        currentUrl: input.currentUrl,
      });
    } catch {
      return this.failLogin('AUTH_CALLBACK_FAILED', {
        requestId: input.requestId,
        statusCode: 502,
      });
    }

    if (!claims.emailVerified) {
      return this.failLogin('AUTH_EMAIL_NOT_VERIFIED', {
        requestId: input.requestId,
        statusCode: 403,
      });
    }

    const email = normalizeEmail(claims.email);
    if (!isValidEmail(email) || !isEmailAllowed(email, this.env.ALLOWED_EMAIL_DOMAIN)) {
      return this.failLogin('AUTH_EMAIL_DOMAIN_NOT_ALLOWED', {
        requestId: input.requestId,
        statusCode: 403,
      });
    }

    if (!claims.issuer || !claims.subject) {
      return this.failLogin('AUTH_CALLBACK_FAILED', {
        requestId: input.requestId,
        statusCode: 502,
      });
    }

    let user: User;
    const identity = await queries.findIdentity(this.db, 'google', claims.issuer, claims.subject);

    if (identity) {
      const foundUser = await queries.findUserById(this.db, identity.userId);
      if (!foundUser) {
        return this.failLogin('AUTH_CALLBACK_FAILED', {
          requestId: input.requestId,
          statusCode: 502,
        });
      }
      if (foundUser.status !== 'active') {
        return this.failLogin('AUTH_ACCOUNT_LOCKED', {
          requestId: input.requestId,
          actorUserId: foundUser.id,
        });
      }
      user = foundUser;
    } else {
      const foundUser = await queries.findUserByEmail(this.db, email);
      if (!foundUser) {
        return this.handleUnprovisionedLogin({
          email,
          claimsName: claims.name,
          requestId: input.requestId,
          now,
        });
      }

      const existingIdentity = await queries.findIdentityByUserAndProvider(
        this.db,
        foundUser.id,
        'google',
      );
      if (existingIdentity) {
        return this.failLogin('AUTH_IDENTITY_MISMATCH', {
          requestId: input.requestId,
          actorUserId: foundUser.id,
        });
      }

      if (foundUser.status !== 'active') {
        return this.failLogin('AUTH_ACCOUNT_LOCKED', {
          requestId: input.requestId,
          actorUserId: foundUser.id,
        });
      }

      await queries.insertIdentity(this.db, {
        id: randomUUID(),
        userId: foundUser.id,
        provider: 'google',
        issuer: claims.issuer,
        subject: claims.subject,
        emailAtLink: email,
        createdAt: now,
      });
      user = foundUser;
    }

    const session = await this.createSession(user, {
      userAgent: input.userAgent,
      requestId: input.requestId,
      now,
      method: 'google',
    });

    return {
      returnTo: sanitizeReturnTo(transaction.returnTo),
      sessionToken: session.token,
    };
  }

  async authenticateSession(token: string | undefined): Promise<AuthUser> {
    if (!token) {
      throw authError('AUTH_REQUIRED', 401);
    }

    const now = this.now();
    const row = await queries.findSessionWithUserByTokenHash(this.db, sha256Hex(token));

    if (!row || row.session.revokedAt || row.session.expiresAt.getTime() <= now.getTime()) {
      throw authError('AUTH_REQUIRED', 401);
    }

    if (row.user.status !== 'active') {
      throw authError('AUTH_ACCOUNT_LOCKED', 401);
    }

    if (
      !row.session.lastSeenAt ||
      now.getTime() - row.session.lastSeenAt.getTime() > SESSION_TOUCH_INTERVAL_MS
    ) {
      await queries.touchSession(this.db, row.session.id, now);
    }

    return toAuthUser(row.user);
  }

  /**
   * Thử mọi token `qa_session` trình duyệt gửi (có thể trùng tên ở
   * nhiều path khi chuyển đổi từ bản cũ) cho tới khi gặp phiên hợp lệ.
   */
  async authenticateSessionFromCookieHeader(cookieHeader: string | undefined): Promise<AuthUser> {
    const tokens = getSessionTokens(cookieHeader);
    if (tokens.length === 0) {
      throw authError('AUTH_REQUIRED', 401);
    }

    let lastError: unknown = null;
    for (const token of tokens) {
      try {
        return await this.authenticateSession(token);
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError instanceof Error ? lastError : authError('AUTH_REQUIRED', 401);
  }

  async logout(token: string | undefined, requestId: string): Promise<void> {
    if (!token) {
      return;
    }

    const session = await queries.findSessionByTokenHash(this.db, sha256Hex(token));
    if (!session) {
      return;
    }

    const now = this.now();
    if (!session.revokedAt) {
      await queries.revokeSession(this.db, session.id, now);
    }

    await writeAuditEvent(
      this.db,
      {
        actorUserId: session.userId,
        action: 'auth.logout',
        targetType: 'session',
        targetId: session.id,
        requestId,
      },
      now,
    );
  }

  async updateOwnDisplayName(
    user: AuthUser,
    displayName: string,
    requestId: string,
  ): Promise<AuthUser> {
    const now = this.now();
    await this.db.transaction(async (tx) => {
      await queries.updateUserFields(tx, user.id, { displayName }, now);
      await writeAuditEvent(
        tx,
        {
          actorUserId: user.id,
          action: 'user.profile_updated',
          targetType: 'user',
          targetId: user.id,
          metadata: { fields: ['displayName'] },
          requestId,
        },
        now,
      );
    });

    const updated = await queries.findUserById(this.db, user.id);
    if (!updated) throw new AppError('NOT_FOUND', 'Không tìm thấy tài khoản của bạn.', 404);
    return toAuthUser(updated);
  }

  async logoutFromCookieHeader(cookieHeader: string | undefined, requestId: string): Promise<void> {
    for (const token of getSessionTokens(cookieHeader)) {
      await this.logout(token, requestId);
    }
  }

  async loginWithDev(input: {
    email: string;
    userAgent: string | undefined;
    requestId: string;
  }): Promise<{ user: AuthUser; sessionToken: string }> {
    const email = normalizeEmail(input.email);
    if (!isValidEmail(email)) {
      throw authError('VALIDATION_ERROR', 400);
    }
    if (!isEmailAllowed(email, this.env.ALLOWED_EMAIL_DOMAIN)) {
      throw authError('AUTH_EMAIL_DOMAIN_NOT_ALLOWED', 403);
    }

    const user = await queries.findUserByEmail(this.db, email);
    if (!user) {
      throw authError('AUTH_ACCOUNT_NOT_PROVISIONED', 403);
    }
    if (user.status !== 'active') {
      throw authError('AUTH_ACCOUNT_LOCKED', 403);
    }

    const now = this.now();
    const session = await this.createSession(user, {
      userAgent: input.userAgent,
      requestId: input.requestId,
      now,
      method: 'dev',
    });

    return { user: toAuthUser(user), sessionToken: session.token };
  }

  /**
   * Người dùng Google đã xác minh thuộc miền công ty nhưng chưa được cấp tài khoản:
   * tạo/cập nhật yêu cầu truy cập chờ duyệt thay vì từ chối thẳng, rồi hướng về
   * trang đăng nhập kèm mã tương ứng. Yêu cầu bị từ chối chỉ gửi lại được sau 7 ngày.
   */
  private async handleUnprovisionedLogin(input: {
    email: string;
    claimsName: string | undefined;
    requestId: string;
    now: Date;
  }): Promise<never> {
    const displayName = input.claimsName?.trim() || input.email.split('@')[0] || input.email;
    const existing = await queries.findAccessRequestByEmail(this.db, input.email);
    const rejectionCooldownMs = 7 * 24 * 60 * 60 * 1000;

    if (
      existing?.status === 'rejected' &&
      existing.updatedAt.getTime() > input.now.getTime() - rejectionCooldownMs
    ) {
      return this.failLogin('ACCESS_REQUEST_REJECTED', { requestId: input.requestId });
    }

    if (!existing) {
      const requestIdValue = randomUUID();
      try {
        await queries.insertAccessRequest(this.db, {
          id: requestIdValue,
          email: input.email,
          displayName,
          status: 'pending',
          requestCount: 1,
          decidedBy: null,
          decidedAt: null,
          createdAt: input.now,
          updatedAt: input.now,
        });
        await writeAuditEvent(
          this.db,
          {
            actorUserId: null,
            action: 'user.access_requested',
            targetType: 'access_request',
            targetId: requestIdValue,
            metadata: { status: 'pending', requestCount: 1 },
            requestId: input.requestId,
          },
          input.now,
        );
        await notifyUsers(this.db, {
          userIds: await queries.listAdminUserIds(this.db),
          kind: 'access_request_pending',
          title: 'Có yêu cầu cấp tài khoản chờ duyệt',
          body: input.email,
          targetType: 'access_request',
          targetId: requestIdValue,
          now: input.now,
        });
      } catch (error) {
        // Hai lần đăng nhập đồng thời: hàng chờ của lần kia đã tạo yêu cầu.
        if (!isUniqueViolation(error)) throw error;
      }
      throw authError('ACCESS_REQUEST_PENDING', 403);
    }

    if (existing.status === 'rejected' || existing.status === 'approved') {
      const previousStatus = existing.status;
      await queries.updateAccessRequest(this.db, existing.id, {
        displayName,
        status: 'pending',
        requestCount: existing.requestCount + 1,
        decidedBy: null,
        decidedAt: null,
        now: input.now,
      });
      await writeAuditEvent(
        this.db,
        {
          actorUserId: null,
          action: 'user.access_requested',
          targetType: 'access_request',
          targetId: existing.id,
          metadata: { status: 'pending', previousStatus, requestCount: existing.requestCount + 1 },
          requestId: input.requestId,
        },
        input.now,
      );
      await notifyUsers(this.db, {
        userIds: await queries.listAdminUserIds(this.db),
        kind: 'access_request_pending',
        title: 'Có yêu cầu cấp tài khoản chờ duyệt',
        body: input.email,
        targetType: 'access_request',
        targetId: existing.id,
        now: input.now,
      });
    } else {
      await queries.updateAccessRequest(this.db, existing.id, {
        displayName,
        requestCount: existing.requestCount + 1,
        now: input.now,
      });
    }
    throw authError('ACCESS_REQUEST_PENDING', 403);
  }

  private async createSession(
    user: User,
    input: {
      userAgent: string | undefined;
      requestId: string;
      now: Date;
      method: 'google' | 'dev';
    },
  ): Promise<{ token: string; sessionId: string }> {
    const token = createOpaqueToken(32);
    const sessionId = randomUUID();

    await queries.insertSession(this.db, {
      id: sessionId,
      userId: user.id,
      tokenHash: sha256Hex(token),
      createdAt: input.now,
      expiresAt: new Date(input.now.getTime() + this.env.SESSION_TTL_HOURS * 60 * 60 * 1000),
      revokedAt: null,
      lastSeenAt: null,
      userAgent: input.userAgent ? input.userAgent.slice(0, 512) : null,
    });

    await queries.updateLastLogin(this.db, user.id, input.now);
    await writeAuditEvent(
      this.db,
      {
        actorUserId: user.id,
        action: 'auth.login_succeeded',
        targetType: 'session',
        targetId: sessionId,
        metadata: { method: input.method },
        requestId: input.requestId,
      },
      input.now,
    );

    return { token, sessionId };
  }

  private async failLogin(
    code: ApiErrorCode,
    options: {
      requestId: string;
      statusCode?: number;
      actorUserId?: string | null;
    },
  ): Promise<never> {
    await writeAuditEvent(
      this.db,
      {
        actorUserId: options.actorUserId ?? null,
        action: 'auth.login_failed',
        targetType: 'auth',
        targetId: 'google_callback',
        metadata: { reasonCode: code },
        requestId: options.requestId,
      },
      this.now(),
    );
    throw authError(code, options.statusCode ?? 403);
  }
}
