# Changelog

Mọi thay đổi đáng chú ý được ghi ở đây. Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/); phiên bản theo SemVer khi bắt đầu phát hành.

## [Unreleased]

### Added — Phase 1B (2026-12-31)

- `packages/db`: Drizzle schema + migration `0000_identity_foundation.sql` cho `users`, `user_identities`, `sessions`, `auth_transactions`, `audit_events`; client MySQL, migrate/reset/seed an toàn (chặn production ở reset/seed), CLI `db:migrate`, `db:reset`, `db:seed`.
- `apps/api`: module `identity` với Google OIDC Authorization Code + PKCE (server-side, `openid-client`), đăng nhập chỉ cho tài khoản đã provision, session cookie `qa_session` (`HttpOnly; SameSite=Lax; Path=/`, TTL tuyệt đối, không xoay token), `/api/v1/me`, logout thu hồi phiên, audit `auth.login_succeeded`/`auth.login_failed`/`auth.logout`, rate limit 30 request/5 phút/IP, kiểm tra `Origin` cho request ghi, envelope lỗi + `x-request-id`, `/health/ready`.
- Module `debug`: dev login ngoài production khi bật `DEV_AUTH_ENABLED` + `DEBUG_TOOLS_ENABLED`; trả 404 ngoài điều kiện cho phép.
- CLI `pnpm --filter @aether/api admin:create -- --email ... --name ... --role ...` (mặc định `admin`, chuẩn hoá email, chống trùng); `packages/config` nạp `.env` root và cho phép để trống credential Google ở local.
- Test: unit cho config/validation/auth-crypto/provisioning; integration với MySQL 8.4 thật + fake IdP cho toàn bộ luồng auth/session; `infra/compose.yaml` MySQL 8.4; CI có service MySQL và `TEST_DATABASE_URL`.

### Added — Phase 1A (2026-12-31)

- Dựng monorepo pnpm cho Aether: `apps/web`, `apps/api`, `packages/{config,contracts,domain,access,db}`.
- Tooling: TypeScript strict, ESLint flat + Prettier, Vitest, script kiểm tra boundary import, CI nhẹ (`pnpm check`, `pnpm build`).
- Khung web React + Vite và API Fastify với `GET /health/live`; loader cấu hình Zod trong `packages/config`.
- Tài liệu nền: đặc tả xác thực & phiên, nền tảng giao diện, kế hoạch kỹ thuật Phase 1; cập nhật SAD/roadmap/access matrix/domain map bỏ Playwright/E2E browser, chốt P0-04 và hướng thương hiệu Aether.
- Repo bootstrap: `.gitignore`, `.gitattributes`, `.editorconfig`, `.nvmrc`, `.env.example`, `README.md`, `AGENTS.md`, `CHANGELOG.md`.

### Changed

- Chính sách hàng đợi Server v1 được xác nhận: `Asia/Ho_Chi_Minh`, 09:00–24:00, 2 làn, nghỉ 15 phút, D+0..D+2, Test 360 phút, Draft 30–360 phút bước 30.
- Không còn ProjectSwitcher toàn cục; dự án nằm trên URL hoặc trường/bộ lọc tường minh.
