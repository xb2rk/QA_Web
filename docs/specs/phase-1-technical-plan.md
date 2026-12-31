# Kế hoạch kỹ thuật Phase 1 — Nền tảng

- **Phiên bản:** 1.1
- **Trạng thái:** 1A–1D đã commit; 1E đã triển khai (Dockerfile multi-stage, compose app+mysql, SPA served by API, log JSON, CI check+docker). Còn nghiệm thu thủ công 360/768/1440px và xác nhận flow Docker local.
- **Liên quan:** [SAD](../architecture/sad.md), [Xác thực và phiên](auth-and-sessions.md), [Nền tảng giao diện](ui-foundation.md), [Roadmap](../roadmap.md)

## 1. Mục tiêu và cách chia batch

Phase 1 tạo nền tảng chạy được, chưa làm nghiệp vụ dự án/yêu cầu/lịch. Làm từng batch, dừng để người dùng xem trước khi sang batch sau.

| Batch | Nội dung | Story liên quan | Điều kiện xong |
|---|---|---|---|
| 1A | Repo, tooling, CI nhẹ, tài liệu nền | P1-01, P1-02, một phần P1-10 | Clone sạch cài được; `pnpm check`, `pnpm build` xanh; ba đặc tả nền đã viết |
| 1B | MySQL, migration, auth, session, admin CLI | P1-03, P1-04 | Đăng nhập/đăng xuất/khóa tài khoản chạy; test API auth với DB thật |
| 1C | Access engine, `/me`, API contract, OpenAPI, client sinh tự động | P1-05, P1-06 | Ma trận quyền có test; client web không lệch OpenAPI |
| 1D | Design system Aether Heritage, login, AppShell, file-based routes, guard `beforeLoad`, menu theo quyền (làm lại sau audit) | P1-07, P1-08 | UI nền dùng được ở 360/768/1440 có kiểm chứng thủ công; không còn code/pattern chưa dùng; guard không loop |
| 1E | Debug nền, health/ready, Docker local, log, rà phase | P1-09, P1-10 | Bản production không có debug; chạy local một lệnh; checklist Phase 1 đạt |

Không làm trước nghiệp vụ của Phase 2–5.

## 2. Cấu trúc repo

```text
.
├── apps/
│   ├── api/                 Fastify API (@aether/api)
│   └── web/                 React + Vite SPA (@aether/web)
├── packages/
│   ├── access/              capability, role bundle, can() (@aether/access)
│   ├── config/              schema env, loader (@aether/config)
│   ├── contracts/           Zod schema, DTO, mã lỗi (@aether/contracts)
│   ├── db/                  Drizzle schema, migration, query helper (@aether/db)
│   └── domain/              quy tắc thuần: request, qa-session, server-queue (@aether/domain)
├── tooling/                 tsconfig dùng chung
├── scripts/                 kiểm tra boundary, script vận hành repo
├── docs/                    tài liệu, đặc tả, ADR, plan
├── .github/workflows/       CI nhẹ
└── infra/                   (1B) docker compose, Dockerfile
```

Quy tắc phụ thuộc:

- `apps/web` chỉ import package public (`@aether/contracts`, `@aether/config` nếu cần); không import `@aether/db`, `@aether/domain`, `@aether/access` trực tiếp trừ khi thật sự thuần và có lý do ghi trong PR.
- `apps/api` được import tất cả package.
- `domain`, `access` thuần, không phụ thuộc DB/HTTP/React/Fastify/đồng hồ hệ thống.
- `contracts` không phụ thuộc package nội bộ.
- `config` không phụ thuộc `db`, `domain`, `access`.
- Không có `packages/shared`, `utils`, `common`.
- Không deep import `@aether/<pkg>/src/...`; không import file nội bộ của feature/module khác (chỉ qua `index.ts`). Kiểm tra bằng `pnpm boundaries` và CI.

## 3. Stack và công cụ

| Tầng | Lựa chọn | Ghi chú |
|---|---|---|
| Runtime | Node 22 LTS, pnpm 12 | `.nvmrc` = `22`; `packageManager` ghim pnpm |
| Ngôn ngữ | TypeScript 5.9 strict | `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax` |
| API | Fastify 5 | Zod validate, OpenAPI ở 1C |
| Auth | `openid-client` | Authorization Code + PKCE, session opaque |
| Database | MySQL 8.4, Drizzle ORM + mysql2 | Migration SQL; MySQL thật khi test integration |
| Web | React 19, Vite 8, TanStack Router (file-based), TanStack Query, React Hook Form + Zod | Không dùng React Router cũ; TanStack Table chỉ thêm khi DataTable được dùng thật |
| UI | Tailwind CSS v4, shadcn/ui (Radix), Lucide, system UI/Segoe UI | shadcn thật, không viết tay bản rút gọn; không self-host Inter |
| Test | Vitest, Testing Library | Không Playwright/E2E browser; không snapshot tràn lan |
| Chất lượng | ESLint 10 flat + Prettier 3 + boundary script | Không Biome |
| CI | GitHub Actions (hoặc CI tương đương) | Lint/format/typecheck/unit/build; DB integration job khi có 1B |

## 4. Lệnh và trạng thái 1A

| Lệnh | Việc làm |
|---|---|
| `pnpm install` | Cài phụ thuộc toàn workspace |
| `pnpm check` | `format:check` → `lint` → `boundaries` → `typecheck` → `test` |
| `pnpm build` | Build toàn bộ package/app |
| `pnpm dev` | Chạy song song API (3001) + web (3000, proxy `/api` sang API) |
| `pnpm dev:web` / `pnpm dev:api` | Chạy riêng từng app |
| `pnpm format` | Prettier ghi lại định dạng |
| `pnpm test` | Vitest run |
| `pnpm typecheck` | Typecheck toàn workspace |
| `pnpm lint` | ESLint |
| `pnpm boundaries` | Kiểm tra import xuyên feature/module/package |
| `pnpm openapi:generate` | Sinh lại `apps/web/src/lib/api/openapi.json` và `generated.ts` từ API contract |

1A chưa có script DB, seed hay docker; các script đó thêm ở 1B/1E. Root scripts được giữ ổn định khi thêm.

## 5. Cấu hình môi trường

- File mẫu duy nhất: `.env.example` ở root. `.env` thật bị git bỏ qua.
- API đọc `.env` từ root khi chạy local; `packages/config` validate bằng Zod và ném lỗi tổng hợp nếu thiếu/sai.
- Web chỉ nhận biến công khai `VITE_ENABLE_DEBUG` và `VITE_API_BASE_URL`; không có secret.
- Danh sách biến và quy tắc production: xem [auth-and-sessions](auth-and-sessions.md) mục 2. Bổ sung Phase 1B trở đi:

| Biến | Mặc định | Dùng từ |
|---|---|---|
| `DATABASE_URL` | — | 1B |
| `STORAGE_DRIVER` | `local` | 1E/5 |
| `STORAGE_LOCAL_DIR` | `.local/storage` | 1E/5 |

- `.env.example` local để `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` trống và bật dev login; production phải điền thật.

## 6. Database Phase 1 (1B)

- MySQL 8.4, InnoDB, `utf8mb4`, thời gian UTC.
- Migration đánh số liền tiếp từ `0000` theo Drizzle Kit; migration đầu tiên là `0000_identity_foundation.sql`, dùng Drizzle Kit sinh SQL và `drizzle-orm/mysql2/migrator` để chạy. Không sửa migration đã áp dụng.
- Bảng 1B: `users`, `user_identities`, `sessions`, `auth_transactions`, `audit_events`.
- Chi tiết cột: [auth-and-sessions](auth-and-sessions.md) mục 3. `audit_events` tối thiểu: `id`, `actor_user_id` (nullable), `action`, `target_type`, `target_id`, `metadata_json`, `request_id`, `created_at`; chỉ ghi thêm, không chứa secret/token/nội dung tệp.
- Lệnh 1B: `pnpm db:up` / `pnpm db:down` (Docker Compose MySQL, tuỳ chọn nếu đã có MySQL 8.4 native đặt `DATABASE_URL` trong `.env`), `pnpm db:migrate`, `pnpm db:seed`, `pnpm db:reset` (chỉ local/test), `pnpm --filter @aether/api admin:create -- ...`.
- Test DB: dùng MySQL 8.4 thật qua Docker/service CI hoặc MySQL native; truyền `TEST_DATABASE_URL` cho database test riêng, migrate từ DB trống, dọn giữa các test. Không dùng SQLite giả; test DB tự skip khi thiếu biến nhưng CI luôn bật MySQL.

## 7. API contract và client (1C)

- Fastify 5 + Zod; schema nằm trong `packages/contracts`; route dùng lại schema, không viết kiểu tay.
- Envelope lỗi theo SAD; `requestId` trong header response và log.
- OpenAPI chỉ bật khi `OPENAPI_ENABLED=true` và `APP_ENV !== production`; JSON ở `GET /api/v1/openapi.json` (servers `/api/v1`, path đã bỏ tiền tố `/api/v1`).
- Client web sinh bằng `openapi-typescript` + `openapi-fetch` vào `apps/web/src/lib/api/generated.ts` từ `apps/web/src/lib/api/openapi.json`; lệnh `pnpm openapi:generate` sinh lại cả hai file, CI chạy sinh lại và fail nếu file khác bản commit (`git diff --exit-code`).
- `/api/v1/me` trả `user`, `permissions` hiệu lực và `projects` theo membership; `packages/access` là nguồn duy nhất của capability, role bundle và `can()`.
- Quy ước danh sách: `page` từ 1, `pageSize` mặc định 20, tối đa 100; trả `items`, `page`, `pageSize`, `total`.

## 8. Web foundation (1D)

- Hướng giao diện **Aether Heritage**: khôi phục AetherMark, lockup, phong cảnh trang đăng nhập, hệ màu teal/navy và chữ system UI/Segoe UI từ bản cũ; dựng lại bằng Tailwind v4 + shadcn/Radix, không copy mã cũ.
- Tailwind v4 CSS-first: token ngữ nghĩa + animation trong `apps/web/src/styles/theme.css`, base/focus/smooth-scroll/reduced-motion trong `apps/web/src/styles/base.css` (`@layer base`), `styles/index.css` chỉ import; không hardcode mã màu. Mọi control click được có `cursor-pointer`, hover, active, `focus-visible`, disabled rõ ràng.
- shadcn/Radix primitive đặt ở `apps/web/src/components/ui`; pattern ở `components/patterns`; layout ở `components/layout`. Chỉ giữ thành phần có màn hình Phase 1 dùng thật; `DataTable`, `FilterBar`, `SearchInput`, `ConfirmDialog`, `DetailDrawer`, `StatusBadge`, `ProjectHeader` và các primitive chưa dùng được defer tới phase dùng đầu tiên (xem [ui-foundation](ui-foundation.md) mục 6).
- TanStack Router dùng file-based routing chính thức (`@tanstack/router-plugin`) dưới `apps/web/src/routes/`: `__root.tsx`, `login.tsx`, `_app.tsx`, `_app/index.tsx`, `_app/forbidden.tsx`, `_app/debug.tsx`, `_app/debug/index.tsx`, `_app/debug/ui-kit.tsx`. Phase sau thêm folder module với `$projectId`.
- Route khai báo metadata `staticData` (title/icon/capability/navGroup); menu sinh từ route tree và quyền. Search params có kiểu cho bộ lọc/tab/ngày.
- Guard đăng nhập/quyền nằm ở `beforeLoad` của `_app.tsx`: `queryClient.ensureQueryData(sessionQueryOptions)` → `redirect` về `/login` kèm `redirect`; thiếu quyền chuyển `/forbidden`; không dùng `useEffect`/`<Navigate>` trong component guard. Có pending/error/notFound component; test bằng router thật với memory history (không mock hook).
- TanStack Query dùng chung `QueryClient` giữa router và app; không copy server state vào store toàn cục. React Hook Form + Zod cho form.
- `AppShell`: sidebar navy brand lockup + thu gọn/mở rộng + drawer mobile; topbar 60px không lặp tiêu đề trang; footer 3 phần wrap mobile. Không ProjectSwitcher toàn cục; dự án trên URL.
- Chi tiết token/layout/component/checklist: [ui-foundation](ui-foundation.md).

## 9. Debug và production (1E)

- Web: `VITE_ENABLE_DEBUG=false` trong production ⇒ route `/debug*` trả 404, không render/nạp chunk debug. `/debug` là Debug hub (Tổng quan, Hệ thống, Tài khoản dev, UI Kit) dùng dữ liệu thật; `/debug/ui-kit` là tab con gọn, chỉ trưng thành phần thật dùng ở Phase 1. Không làm preview role giả phía client.
- Web dev proxy thêm `/health` sang API để Debug hub gọi `/health/live`, `/health/ready` cùng origin; production API phục vụ cùng origin.
- API: chỉ đăng ký module debug khi `APP_ENV !== production` và `DEBUG_TOOLS_ENABLED=true`; production trả `404` cho `/api/v1/debug/*`.
- Dev login nằm trong module debug; production không có.
- Test API khẳng định production config trả `404` cho debug; có kiểm tra web production trả 404 cho `/debug*`; không cần browser E2E.

## 10. Kiểm thử nhẹ

- Unit test Vitest cho `config`, `access`, `contracts`, domain thuần.
- API integration bằng `fastify.inject` + MySQL thật cho auth/session, `/me`, 403/404 và các luồng chính khi tới phase tương ứng.
- Component test Testing Library chỉ cho pattern/form có logic; không snapshot tràn lan.
- Không Playwright, không axe tự động, không coverage gate toàn repo ở Phase 1.
- UI kiểm tra thủ công theo checklist từng batch; ghi kết quả vào PR/ghi chú UAT.
- CI: `pnpm check`, `pnpm build`; từ 1B có service MySQL 8.4 và `TEST_DATABASE_URL` để chạy toàn bộ test integration; không chạy browser.

## 11. Chạy local và triển khai

- Local: `pnpm install` → copy `.env.example` thành `.env` → chuẩn bị MySQL 8.4 (Docker: `pnpm db:up`, hoặc MySQL native và sửa `DATABASE_URL`) → `pnpm db:migrate && pnpm db:seed` (hoặc `pnpm db:reset` cho DB local trống) → `pnpm dev`.
- Web local: `http://localhost:3000`; API local: `http://127.0.0.1:3001` (Vite proxy `/api` và `/health` cho Debug hub).
- Chạy một lệnh dev duy nhất mỗi lần; không chạy thêm watcher trùng cổng.
- 1E: Dockerfile multi-stage, API phục vụ `apps/web/dist` cùng origin, `/health/live`, `/health/ready`, log JSON.
- Môi trường đích: web nội bộ; local trước, staging không bắt buộc. HTTPS và reverse proxy do hạ tầng cung cấp khi triển khai thật.

## 12. Thứ tự làm tiếp

1. **1B:** config loader dùng trong API, MySQL + migration, identity/auth/session, dev login, admin CLI, test auth. (xong)
2. **1C:** access registry/policy, `/me`, contracts, OpenAPI, generated client, 403/404. (xong)
3. **1D — Batch 0:** audit, chốt tài liệu/hướng Aether Heritage, phạm vi component, cấu trúc route. (xong)
4. **1D — Batch 1:** brand/token/font, file-based routes, guard `beforeLoad`, sửa interaction states, cắt component/dependency chưa dùng; test router thật.
5. **1D — Batch 2:** login, AppShell, Home/403/404; kiểm tra thủ công 360/768/1440 + bàn phím + hover/focus.
6. **1D — Batch 3:** Debug hub + UI Kit gọn, proxy `/health`, production gating, dọn cuối, chạy `pnpm check`/`pnpm build`/OpenAPI và nghiệm thu.
7. **1E:** Docker local, log, CI hoàn chỉnh, rà checklist Phase 1, chạy local một lệnh. (đã triển khai 2026-12-31)

Sau mỗi batch: cập nhật roadmap/CHANGELOG nếu cần, chạy `pnpm check` + `pnpm build`, dừng cho người dùng xem.
