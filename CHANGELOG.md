# Changelog

Mọi thay đổi đáng chú ý được ghi ở đây. Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/); phiên bản theo SemVer khi bắt đầu phát hành.

## [Unreleased]

### Added — Phase 1A (2026-12-31)

- Dựng monorepo pnpm cho Aether: `apps/web`, `apps/api`, `packages/{config,contracts,domain,access,db}`.
- Tooling: TypeScript strict, ESLint flat + Prettier, Vitest, script kiểm tra boundary import, CI nhẹ (`pnpm check`, `pnpm build`).
- Khung web React + Vite và API Fastify với `GET /health/live`; loader cấu hình Zod trong `packages/config`.
- Tài liệu nền: đặc tả xác thực & phiên, nền tảng giao diện, kế hoạch kỹ thuật Phase 1; cập nhật SAD/roadmap/access matrix/domain map bỏ Playwright/E2E browser, chốt P0-04 và hướng thương hiệu Aether.
- Repo bootstrap: `.gitignore`, `.gitattributes`, `.editorconfig`, `.nvmrc`, `.env.example`, `README.md`, `AGENTS.md`, `CHANGELOG.md`.

### Changed

- Chính sách hàng đợi Server v1 được xác nhận: `Asia/Ho_Chi_Minh`, 09:00–24:00, 2 làn, nghỉ 15 phút, D+0..D+2, Test 360 phút, Draft 30–360 phút bước 30.
- Không còn ProjectSwitcher toàn cục; dự án nằm trên URL hoặc trường/bộ lọc tường minh.
