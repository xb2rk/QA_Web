# Phase 1B — Database, Auth & Session Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Có MySQL schema, migration, đăng nhập Google OIDC + dev login, session cookie, logout, khóa tài khoản có hiệu lực ngay, bootstrap Admin và test API với MySQL thật.

**Architecture:** `packages/db` sở hữu Drizzle schema/migration/seed/reset; `apps/api` có module `identity` (routes/service/repository/provider) và module `debug` (dev login ngoài production). `packages/config` validate env và nạp `.env` root.

**Tech Stack:** MySQL 8.4, Drizzle ORM + drizzle-kit + mysql2, Fastify 5, `@fastify/cookie`, `openid-client` 6, Zod 4, Vitest.

**Spec:** `docs/specs/auth-and-sessions.md`, `docs/specs/phase-1-technical-plan.md`

## Global Constraints

- Cookie `qa_session`: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` theo cấu hình; không `Domain`.
- Session TTL tuyệt đối, không xoay token; DB chỉ lưu SHA-256 hash.
- Không tạo tài khoản từ email lạ; phải provision trước.
- Request ghi phải kiểm tra `Origin`; production không có debug/dev login.
- Không secret/token/code trong log; test dùng MySQL thật khi có `TEST_DATABASE_URL`.

## Review Focus

- Production config bật debug/dev auth hoặc tắt cookie Secure phải bị từ chối khi load config.
- State OIDC hết hạn, sai cookie hoặc bị dùng lại phải bị từ chối.
- Khóa tài khoản hoặc session hết hạn phải làm `/me` trả 401 ngay.
- Email chưa provision không được tạo user; identity Google khác không được ghi đè.
- Dev login phải trả 404 khi thiếu cờ hoặc ở production.

---

### Task 1: Auth primitives (unit test trước)

- [x] Test `normalizeEmail`, `isEmailAllowed`, `sanitizeReturnTo`, token/hash/PKCE.
- [x] Test `loadRootEnv` từ thư mục con.
- [x] Implement `packages/config/src/root-env.ts` và `apps/api/src/lib/auth-crypto.ts`, `validation.ts`.

### Task 2: Database package và migration

- [x] Test integration migration từ DB trống, áp unique/FK, reset local.
- [x] Viết Drizzle schema `users`, `user_identities`, `sessions`, `auth_transactions`, `audit_events`.
- [x] Generate migration `0000_identity_foundation.sql` (Drizzle Kit đánh số từ `0000`), viết `migrate.ts`, `reset.ts`, `seed.ts`.

### Task 3: Identity service + API

- [x] Test API integration với MySQL thật + fake IdP: start/callback, email lạ, state sai/hết hạn, reload `/me`, logout, session hết hạn, khóa tài khoản, Origin sai.
- [x] Implement repository/service/provider/routes, cookie, error envelope, request id, Origin guard, `/me`.
- [x] Implement dev login chỉ khi debug bật và ngoài production; test 404 khi tắt/production.

### Task 4: Admin CLI + seed + scripts

- [x] Test tạo Admin từ CLI logic: validate email/domain, chống trùng, role.
- [x] Implement `admin:create`, `db:seed`, `db:reset`, root scripts, compose.
- [x] Cập nhật CI MySQL service, tài liệu, changelog.

### Task 5: Verify

- [x] `pnpm check`, `pnpm build`, test integration với MySQL thật, smoke API local.
