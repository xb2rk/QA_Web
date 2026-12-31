# Aether

Aether là nền tảng vận hành QA nội bộ, viết lại hoàn toàn từ QA Web cũ. Repo này chứa MVP theo kiến trúc modular monolith: React + Vite ở `apps/web`, Fastify + MySQL ở `apps/api`, các package dùng chung trong `packages/`.

## Trạng thái

- **Phase 0:** đã chốt thiết kế và chính sách hàng đợi Server v1 (2026-12-31).
- **Phase 1A:** đã dựng monorepo, tooling, CI nhẹ và ba đặc tả nền.
- **Phase 1B–1E:** chưa triển khai; xem [roadmap](docs/roadmap.md) và [kế hoạch kỹ thuật Phase 1](docs/specs/phase-1-technical-plan.md).

## Yêu cầu

- Node 22 trở lên (`.nvmrc` ghim 22)
- pnpm 12

## Chạy local

```bash
pnpm install
cp .env.example .env
pnpm dev
```

- Web: http://localhost:3000
- API: http://127.0.0.1:3001 (`GET /health/live`)
- Vite proxy `/api` sang API local.

Ở Batch 1A, web mới là màn hình khung và API mới có health check; DB, đăng nhập và giao diện thật được thêm ở 1B–1D. Chỉ chạy một lệnh dev tại một thời điểm (`pnpm dev`, hoặc tách `pnpm dev:web` / `pnpm dev:api` khi cần).

## Kiểm tra

```bash
pnpm check   # format check, lint, boundary, typecheck, unit test
pnpm build   # build toàn bộ app/package
```

- `pnpm boundaries`: chặn deep import `@aether/<pkg>/src/...` và import file nội bộ của feature/module khác.
- Không dùng Playwright/E2E browser; giao diện kiểm tra thủ công theo checklist từng phase.
- CI nhẹ chạy `pnpm check` và `pnpm build`.

## Cấu trúc

```text
apps/
  api/          Fastify API (@aether/api)
  web/          React + Vite SPA (@aether/web)
packages/
  access/       capability, role bundle, policy (@aether/access)
  config/       schema env, loader (@aether/config)
  contracts/    Zod schema, DTO, mã lỗi (@aether/contracts)
  db/           Drizzle schema, migration (@aether/db)
  domain/       quy tắc thuần (@aether/domain)
docs/           SAD, đặc tả, ADR, roadmap
tooling/        tsconfig dùng chung
scripts/        kiểm tra boundary và script repo
```

## Tài liệu

Bắt đầu ở [docs/README.md](docs/README.md). Các quyết định kiến trúc nằm ở [docs/adr/README.md](docs/adr/README.md). Quy ước làm việc cho người và AI agent nằm ở [AGENTS.md](AGENTS.md).
