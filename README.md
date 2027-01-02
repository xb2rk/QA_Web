# Aether

Aether là nền tảng vận hành QA nội bộ, viết lại hoàn toàn từ QA Web cũ. Repo này chứa MVP theo kiến trúc modular monolith: React + Vite ở `apps/web`, Fastify + MySQL ở `apps/api`, các package dùng chung trong `packages/`.

## Trạng thái

- **Phase 0:** đã chốt thiết kế và chính sách hàng đợi Server v1 (2026-12-31).
- **Phase 1A:** đã dựng monorepo, tooling, CI nhẹ và ba đặc tả nền.
- **Phase 1B:** MySQL + Drizzle migration, đăng nhập Google OIDC + dev login, session cookie `qa_session`, logout, khóa tài khoản, `admin:create`, test API với MySQL thật.
- **Phase 1C:** access engine + ma trận quyền có test, `/api/v1/me` trả quyền hiệu lực, contract Zod dùng chung, OpenAPI và client web sinh tự động (`openapi-fetch`).
- **Phase 1D:** đã hoàn tất làm lại theo hướng Aether Heritage sau audit (Batch 0–3): nhận diện AetherMark + lockup + phong cảnh login, system UI/Segoe UI, file-based routes + guard `beforeLoad`, AppShell/sidebar/header/footer, Home/403/404, Debug hub + UI Kit gọn, header search + hồ sơ; xem [đặc tả giao diện](docs/specs/ui-foundation.md) và [plan audit/làm lại](docs/superpowers/plans/2026-12-31-phase-1d-ui-foundation-rebuild.md).
- **Phase 1E:** có Dockerfile multi-stage (API phục vụ `apps/web/dist` cùng origin), Docker Compose local (`mysql` + `app`), log JSON Fastify/Pino có request id và redaction, CI GitHub Actions chuyên nghiệp (check + Docker build). Xem [roadmap](docs/roadmap.md) và [kế hoạch kỹ thuật Phase 1](docs/specs/phase-1-technical-plan.md).
- **Phase 2 (2A–2K):** dự án/thành viên/link/phân công PIC-QA/grant `/schedule:read`, quản trị tài khoản + nhật ký kiểm toán, `GET /members` + trang `/profile`, yêu cầu cấp tài khoản tự phục vụ (2I), bộ lọc panel thống nhất + DataTable thẻ mobile + header dự án gọn (2H–2K). Xem [kế hoạch kỹ thuật Phase 2](docs/specs/phase-2-technical-plan.md) và [CHANGELOG](CHANGELOG.md). Đang chuẩn bị Phase 3 (Yêu cầu QA).

## Yêu cầu

- Node 22 trở lên (`.nvmrc` ghim 22)
- pnpm 12
- MySQL 8.4 (dùng Docker Compose có sẵn, hoặc MySQL native)

## Chạy local

```bash
pnpm install
cp .env.example .env
pnpm db:up          # chỉ khởi động MySQL 8.4 từ infra/compose.yaml
pnpm db:migrate
pnpm db:seed        # tài khoản mẫu để dùng dev login (chỉ local/test)
pnpm dev
```

- Web: http://localhost:3000
- API: http://127.0.0.1:3001 (`GET /health/live`, `GET /health/ready`)
- Vite proxy `/api` sang API local.

Nếu dùng MySQL native thay Docker: tạo database `aether`, trỏ `DATABASE_URL` trong `.env` tới MySQL đó rồi chạy `pnpm db:migrate`. `pnpm db:reset` xoá sạch dữ liệu và migrate lại, chỉ dùng ở local/test. Ở local có thể để trống `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` và dùng dev login (`POST /api/v1/debug/auth/login` với `Origin: http://localhost:3000` và body `{ "email": "admin@garena.vn" }`); tài khoản seed gồm `admin@garena.vn`, `qa@garena.vn`, `member@garena.vn`, `viewer@garena.vn` (kèm dự án mẫu `DEMO`).

### Docker local (SPA + API cùng origin)

```bash
docker compose -f infra/compose.yaml up --build
```

- App: http://localhost:3001 (API + web static cùng origin)
- MySQL: localhost:3306 (user/password/db: `aether`/`aether`/`aether`, root password: `root`)
- Compose local mặc định chạy `APP_ENV=development`, bật dev login/debug cho thuận tiện local; không dùng cấu hình này cho production.
- Service `migrate` tự chạy migration mỗi lần `up` (idempotent, bằng chính image của app) và app chỉ khởi động sau khi migration thành công — không cần migrate tay. Seed vẫn chạy từ host khi cần (trỏ `DATABASE_URL` tới `mysql://aether:aether@127.0.0.1:3306/aether`).
- Không muốn dùng Docker ở local: trên Windows chạy `powershell -ExecutionPolicy Bypass -File scripts/setup-local-mysql.ps1` — script cài MySQL 8.4 qua winget nếu chưa có, khởi tạo data dir trong `.local/mysql` (đã gitignore), chạy mysqld nền ở `127.0.0.1:3306` và tạo sẵn database `aether`/`aether_test` cùng user `aether/aether` khớp `.env.example` (root không mật khẩu, chỉ bind loopback — chỉ cho máy dev cá nhân); dừng mysqld bằng cách chạy lại script kèm `-Stop`. Sau đó làm theo mục [Chạy local](#chạy-local) ở trên (bỏ qua `pnpm db:up` vì lệnh đó dùng Docker).

Provision Admin thật (chạy sau migrate, không ghi đè email đã tồn tại):

```bash
pnpm --filter @aether/api admin:create -- \
  --email admin@garena.vn \
  --name "Quản trị Aether" \
  --role admin
```

Chi tiết endpoint, cookie và mã lỗi xem [đặc tả xác thực & phiên](docs/specs/auth-and-sessions.md). `/api/v1/me` trả `user`, danh sách `permissions` hiệu lực và `projects` theo membership thật (kèm mã, trạng thái, vai trò trong dự án, grant và cờ PIC/QA). OpenAPI JSON ở `GET /api/v1/openapi.json` chỉ bật khi `OPENAPI_ENABLED=true` và ngoài production.

Sinh lại OpenAPI và client web sau khi đổi contract API:

```bash
pnpm openapi:generate   # ghi apps/web/src/lib/api/{openapi.json,generated.ts}
```

Sau khi hoàn tất làm lại Phase 1D, web mở tại `http://localhost:3000` với màn hình đăng nhập (Google hoặc khối “Công cụ phát triển” khi local/test bật dev login). Sau khi đăng nhập, AppShell hiển thị menu theo metadata route và quyền từ `/me`. Khi `VITE_ENABLE_DEBUG=true` ngoài production có `/debug` (Debug hub: phiên/quyền, health, tài khoản dev) và `/debug/ui-kit` lồng trong đó; production trả 404 cho `/debug*`. Chỉ chạy một lệnh dev tại một thời điểm (`pnpm dev`, hoặc tách `pnpm dev:web` / `pnpm dev:api` khi cần).

## Kiểm tra

```bash
pnpm check   # format check, lint, boundary, typecheck, unit + integration test
pnpm build   # build toàn bộ app/package
```

- Test integration DB/API cần MySQL 8.4 thật và biến `TEST_DATABASE_URL`, ví dụ:
  `TEST_DATABASE_URL="mysql://root@127.0.0.1:3306/aether_test" pnpm test`. Nếu thiếu biến này, nhóm test DB tự skip.
- Local Windows không Docker: `scripts/setup-local-mysql.ps1` tạo sẵn database `aether_test` và user `aether` khớp `.env.example`; khi đó đặt `TEST_DATABASE_URL` bằng `DATABASE_URL` thay tên db thành `aether_test`. Test tự `reset + migrate + seed` database đích nên **không bao giờ** trỏ `TEST_DATABASE_URL` vào database dev đang dùng.
- `pnpm boundaries`: chặn deep import `@aether/<pkg>/src/...` và import file nội bộ của feature/module khác.
- Không dùng Playwright/E2E browser; giao diện kiểm tra thủ công theo checklist từng phase.
- CI GitHub Actions: chạy trên `push` vào `master/main`, trên mọi `pull_request`, và `workflow_dispatch`. Job `check` chạy format/lint/boundaries/typecheck/test/build + kiểm tra OpenAPI drift (MySQL 8.4 service). Job `docker` build Docker image bằng Buildx (cache GHA, `load` về máy runner) rồi smoke test đúng stack compose của người dùng: MySQL + migrate + app phải lên, `/health/ready` và `/health/live` trả 200, web ở `/` phục vụ được HTML; log compose được in ra khi fail. Không có `continue-on-error`; lỗi là fail.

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
