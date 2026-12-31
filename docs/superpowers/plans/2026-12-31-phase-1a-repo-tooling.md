# Phase 1A — Repo & Tooling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Dựng monorepo Aether chạy được với tooling nhẹ, CI xanh, và ba đặc tả nền cho Phase 1.

**Architecture:** pnpm workspace gồm `apps/web`, `apps/api` và các package `@aether/config`, `contracts`, `domain`, `access`, `db`. Batch 1A chỉ tạo khung build/typecheck/test; nghiệp vụ auth, DB, quyền và UI để các batch 1B–1E.

**Tech Stack:** Node 22, pnpm 12, TypeScript 5.9 strict, ESLint 10 + Prettier 3, Vitest 5, Fastify 5, React 19 + Vite 8, Zod 4.

**Spec:** `docs/specs/phase-1-technical-plan.md`, `docs/specs/auth-and-sessions.md`, `docs/specs/ui-foundation.md`

## Global Constraints

- Không dùng Playwright/E2E browser tự động; kiểm tra giao diện thủ công.
- Không tạo `packages/shared`, `utils`, `common`.
- Không đặt secret trong biến `VITE_*`; `.env` thật không được commit.
- Thương hiệu: **Aether**. Môi trường ưu tiên local trước; staging không bắt buộc.
- Thực hiện từng batch, dừng sau 1A để người dùng xem.

## Review Focus

- Thiếu biến môi trường production hoặc bật debug/dev auth trong production phải bị từ chối ngay khi load cấu hình.
- Import xuyên feature/module hoặc deep import vào `src` của package khác phải làm `pnpm boundaries` thất bại.
- `pnpm build` phải chạy được trên clone sạch khi chưa có DB hay biến môi trường thật.

---

### Task 1: Tài liệu chốt và đặc tả Phase 1

**Files:**
- Modify: `docs/architecture/sad.md`, `docs/roadmap.md`, `docs/product/access-matrix.md`, `docs/product/domain-map.md`, `docs/specs/server-queue.md`, `docs/README.md`, `docs/adr/README.md`
- Create: `docs/specs/auth-and-sessions.md`, `docs/specs/ui-foundation.md`, `docs/specs/phase-1-technical-plan.md`

- [x] **Step 1:** Cập nhật quyết định đã chốt: bỏ Playwright/axe E2E, staging không bắt buộc, P0-04 xác nhận 2026-12-31, tên Aether, mô tả chọn dự án theo ngữ cảnh.
- [x] **Step 2:** Viết đặc tả auth/session, UI foundation và kế hoạch kỹ thuật Phase 1.
- [x] **Step 3:** Kiểm tra liên kết tương đối trong `docs/` không hỏng.

### Task 2: Bootstrap monorepo và tooling

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tooling/tsconfig.base.json`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `.editorconfig`, `.gitattributes`, `.gitignore`, `.nvmrc`, `.env.example`, `README.md`, `AGENTS.md`, `CHANGELOG.md`, `vitest.config.ts`, `scripts/check-boundaries.mjs`, `.github/workflows/ci.yml`
- Create: `apps/web/**`, `apps/api/**`, `packages/config/**`, `packages/{contracts,domain,access,db}/**`

- [x] **Step 1:** Tạo cấu hình root và package skeleton tối thiểu.
- [x] **Step 2:** Cài phụ thuộc bằng pnpm, tạo lockfile.
- [x] **Step 3:** Chạy `pnpm format`, `pnpm check`, `pnpm build`; sửa tới khi xanh.
- [x] **Step 4:** Chạy thử `pnpm dev` ở mức smoke (web + api health), rồi dừng tiến trình.

### Task 3: Kiểm tra cuối batch

- [x] `pnpm check` xanh.
- [x] `pnpm build` xanh.
- [x] `git status` chỉ có thay đổi thuộc Batch 1A.
