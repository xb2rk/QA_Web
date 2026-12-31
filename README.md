# Aether

Aether là nền tảng vận hành QA nội bộ, viết lại hoàn toàn từ QA Web cũ. Repo này chứa MVP theo kiến trúc modular monolith: React + Vite ở `apps/web`, Fastify + MySQL ở `apps/api`, các package dùng chung trong `packages/`.

## Trạng thái

- **Phase 0:** đã chốt thiết kế và chính sách hàng đợi Server v1 (2026-12-31).
- **Phase 1A:** đã dựng monorepo, tooling, CI nhẹ và ba đặc tả nền.
- **Phase 1B:** MySQL + Drizzle migration, đăng nhập Google OIDC + dev login, session cookie `qa_session`, logout, khóa tài khoản, `admin:create`, test API với MySQL thật.
- **Phase 1C:** access engine + ma trận quyền có test, `/api/v1/me` trả quyền hiệu lực, contract Zod dùng chung, OpenAPI và client web sinh tự động (`openapi-fetch`).
- **Phase 1D–1E:** chưa triển khai; xem [roadmap](docs/roadmap.md) và [kế hoạch kỹ thuật Phase 1](docs/specs/phase-1-technical-plan.md).

## Yêu cầu

- Node 22 trở lên (`.nvmrc` ghim 22)
- pnpm 12
- MySQL 8.4 (dùng Docker Compose có sẵn, hoặc MySQL native)

## Chạy local

```bash
pnpm install
cp .env.example .env
pnpm db:up          # Docker Compose MySQL 8.4; bỏ qua nếu dùng MySQL native
pnpm db:migrate
pnpm db:seed        # tài khoản mẫu để dùng dev login (chỉ local/test)
pnpm dev
```

- Web: http://localhost:3000
- API: http://127.0.0.1:3001 (`GET /health/live`, `GET /health/ready`)
- Vite proxy `/api` sang API local.

Nếu dùng MySQL native thay Docker: tạo database `aether`, trỏ `DATABASE_URL` trong `.env` tới MySQL đó rồi chạy `pnpm db:migrate`. `pnpm db:reset` xoá sạch dữ liệu và migrate lại, chỉ dùng ở local/test. Ở local có thể để trống `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` và dùng dev login (`POST /api/v1/debug/auth/login` với `Origin: http://localhost:3000` và body `{ "email": "admin@garena.vn" }`); tài khoản seed gồm `admin@garena.vn`, `qa@garena.vn`, `member@garena.vn`.

Provision Admin thật (chạy sau migrate, không ghi đè email đã tồn tại):

```bash
pnpm --filter @aether/api admin:create -- \
  --email admin@garena.vn \
  --name "Quản trị Aether" \
  --role admin
```

Chi tiết endpoint, cookie và mã lỗi xem [đặc tả xác thực & phiên](docs/specs/auth-and-sessions.md). `/api/v1/me` trả `user`, danh sách `permissions` hiệu lực và `projects` (theo membership; hiện rỗng cho tới Phase 2). OpenAPI JSON ở `GET /api/v1/openapi.json` chỉ bật khi `OPENAPI_ENABLED=true` và ngoài production.

Sinh lại OpenAPI và client web sau khi đổi contract API:

```bash
pnpm openapi:generate   # ghi apps/web/src/lib/api/{openapi.json,generated.ts}
```

Web ở 1C vẫn là màn hình khung; UI đăng nhập và AppShell được làm ở 1D. Chỉ chạy một lệnh dev tại một thời điểm (`pnpm dev`, hoặc tách `pnpm dev:web` / `pnpm dev:api` khi cần).

## Kiểm tra

```bash
pnpm check   # format check, lint, boundary, typecheck, unit + integration test
pnpm build   # build toàn bộ app/package
```

- Test integration DB/API cần MySQL 8.4 thật và biến `TEST_DATABASE_URL`, ví dụ:
  `TEST_DATABASE_URL="mysql://root@127.0.0.1:3306/aether_test" pnpm test`. Nếu thiếu biến này, nhóm test DB tự skip.
- `pnpm boundaries`: chặn deep import `@aether/<pkg>/src/...` và import file nội bộ của feature/module khác.
- Không dùng Playwright/E2E browser; giao diện kiểm tra thủ công theo checklist từng phase.
- CI nhẹ chạy `pnpm check` và `pnpm build` kèm service MySQL 8.4.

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
