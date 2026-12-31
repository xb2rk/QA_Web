# Changelog

Mọi thay đổi đáng chú ý được ghi ở đây. Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/); phiên bản theo SemVer khi bắt đầu phát hành.

## [Unreleased]

### Fixed — MySQL 8.4 caching_sha2_password làm migrate trong Docker exit 1 (2027-01-01)

- **DB client**: thêm `allowPublicKeyRetrieval: true` vào cấu hình mysql2 pool (`packages/db/src/client.ts`). Trên MySQL 8.4 Docker mới khởi tạo, cache `caching_sha2_password` trống nên lần đăng nhập đầu của user `aether` cần RSA public key; mysql2 mặc định từ chối lấy key qua kết nối không TLS khiến service `migrate` (và API) chết ở query đầu tiên — đây là lỗi CI job docker gặp phải, còn local native thì không vì MySQL CLI đã đăng nhập trước làm nóng cache. Đã tái hiện bằng user/database mới trên MySQL native (cùng thông điệp lỗi) và kiểm chứng `packages/db/dist/cli-migrate.js` chạy thành công sau khi sửa. Chỉ bật trên mạng tin cậy (loopback/Docker network); production qua mạng không tin cậy phải dùng TLS.

### Added — Script setup MySQL native cho Windows (2027-01-01)

- Thêm `scripts/setup-local-mysql.ps1`: cài Oracle.MySQL 8.4 qua winget nếu chưa có (UAC do người dùng duyệt), khởi tạo data dir trong `.local/mysql` (đã gitignore) bằng `--initialize-insecure`, chạy mysqld nền bind `127.0.0.1:3306`, tạo database `aether`/`aether_test` và user `aether/aether` khớp `.env.example`. Script idempotent (chạy lại không init lại data dir cũ), dừng mysqld bằng `-Stop` theo pid file, và không tự tạo `.env`. Đã kiểm chứng end-to-end trên máy dev: cài 8.4.9 qua winget, chạy script, `pnpm db:migrate` + `pnpm db:seed` thành công (bảng `users` có 3 tài khoản seed).

### Fixed — Dockerfile runtime, compose tự migrate, CI thêm smoke test Docker (2027-01-01)

- **Dockerfile**: bỏ hai dòng copy `tooling/tsconfig/package.json` không tồn tại (gây lỗi `failed to calculate checksum ... not found`). Thêm stage `prod-deps` cài `pnpm install --prod --frozen-lockfile --filter @aether/api...` để image runtime chỉ chứa dependency production của API và các package nó phụ thuộc (trước đây runtime thiếu `node_modules` theo từng package nên container sẽ crash `ERR_MODULE_NOT_FOUND`, đồng thời kéo cả devDependencies vào image). Runtime chuyển sang image node trơn (không corepack), chạy `USER node` với thư mục storage thuộc user `node`, thêm `HEALTHCHECK` `/health/live`.
- **Compose**: thêm service `migrate` chạy `packages/db/dist/cli-migrate.js` một lần bằng cùng image `aether:local`; app phụ thuộc `service_completed_successfully` nên `docker compose up` chạy được ngay sau khi pull mà không cần migrate tay. Healthcheck của app chuyển sang `/health/ready`.
- **CI**: job `docker` đổi tên thành "Docker build + smoke test" — build bằng Buildx (`load: true`, tag `aether:local`, cache GHA), rồi `docker compose up` đúng stack của người dùng và kiểm tra `/health/ready`, `/health/live`, trang web `/`; in log compose khi fail và teardown bằng `down -v`.

### Added — Phase 1E: Docker, log JSON, CI chuyên nghiệp (2026-12-31)

- **Docker**: thêm `Dockerfile` multi-stage (build packages + web + API), `.dockerignore`, và `infra/compose.yaml` có service `app` + `mysql` (healthcheck). API phục vụ SPA từ `WEB_DIST_DIR` cùng origin, có fallback `index.html` cho route SPA (không nuốt `/api/*`, `/health/*`).
- **Config/API**: thêm `WEB_DIST_DIR` (optional) vào `@aether/config`; Fastify bật log JSON/Pino (redact header cookie/authorization và body nhạy cảm), tắt logger trong test.
- **CI**: viết lại `.github/workflows/ci.yml` theo hướng rõ ràng — trigger `push` (`master/main`), `pull_request`, `workflow_dispatch`; `permissions: contents: read`; `concurrency` cancel-in-progress; không `continue-on-error`. Job `check` (MySQL 8.4 service) chạy format/lint/boundaries/typecheck/test/build + OpenAPI drift; job `docker` build image bằng Buildx.
- **Script/Docs**: `db:up` chỉ bật MySQL; thêm `docker:up`/`docker:down`; cập nhật `.env.example`, README, plan Phase 1.

### Changed — UI Kit gallery đầy đủ (2026-12-31)

- Mở rộng `/debug/ui-kit` thành gallery debug-only theo yêu cầu chủ sở hữu: thêm demo cho Input/Search/Textarea, Select, Dropdown, Checkbox, RadioGroup, Switch, Slider, Progress, Toggle, Dialog/Sheet/AlertDialog, Popover, Tooltip, Button/Badge, Toast/Empty/Error/Skeleton, Avatar/Breadcrumb/Pagination, Table mẫu và token thương hiệu.
- Thêm primitive Radix/shadcn thật trong `apps/web/src/components/ui`: `textarea`, `select`, `checkbox`, `radio-group`, `switch`, `slider`, `progress`, `toggle`, `popover`, `alert-dialog` (đồng bộ token Aether, cursor/focus/disabled/aria-invalid).
- Cập nhật `docs/specs/ui-foundation.md` để ghi rõ ngoại lệ gallery debug-only được phê duyệt; pattern nghiệp vụ nặng (DataTable/FilterBar/DetailDrawer/ProjectHeader) vẫn defer tới phase có màn hình thật.
- Ghi chú package: repo dùng pnpm catalog (`pnpm-workspace.yaml` + `catalog:` trong `package.json`), nên version được khai báo ở catalog; đã kiểm tra phiên bản mới nhất bằng `pnpm view`/`npm view` và cài bằng `pnpm install` (lockfile đã pin). Cách gọn hơn: `pnpm --filter @aether/web add <pkg>@latest --save-catalog`.

### Changed — Tối ưu meta, prefetch và cấu trúc CSS (2026-12-31)

- **Meta/title**: bổ sung `description`, `theme-color`, `color-scheme`, `robots noindex,nofollow` trong `index.html`; `RootLayout` đặt `<title>` theo `staticData.title` của route (`Tổng quan · Aether`, `Đăng nhập · Aether`, `Không tìm thấy trang · Aether`, …).
- **CSS**: tách `styles/tokens.css` thành `styles/theme.css` (token ngữ nghĩa + `@theme` animation/keyframes), `styles/base.css` (`@layer base`: reset, typography, focus-visible, antialiased, `::selection`, smooth scroll + `scroll-padding-top: 72px`, reduced-motion) và `styles/index.css` chỉ import; bỏ token không dùng (`--text-13`, `--app-version`); animation dùng utility `animate-fade-in/page-in/login-fade-up/slide-in-*`; `:focus-visible` vào layer base để `focus-visible:outline-mint` trên sidebar không bị ghi đè.
- **Prefetch**: router đặt rõ `defaultPreload: 'intent'`, `defaultPreloadStaleTime: 30_000`, `defaultPreloadDelay: 50`, pending 150ms; test thêm assertion `<title>` theo route.
- Ghi chú còn lại: bundle chính ~702 kB (React/Router/Radix) vẫn cảnh báo >500 kB của Vite; debug chunk đã tách riêng. Có thể tách vendor chunk khi có nhiều route nghiệp vụ.

### Changed — Phase 1D làm lại: Batch 3 Debug hub, header search, hồ sơ & dọn cuối (2026-12-31)

- **Debug hub**: `/debug` dùng toolbar gọn (`<h1>Debug</h1>` nhỏ + thanh tab nâu Tổng quan / Hệ thống / Tài khoản dev / UI Kit, bỏ PageHeader mô tả dài, tab wrap trên mobile); Tổng quan hiển thị tài khoản, quyền theo nhóm, dự án, cờ auth; Hệ thống gọi `/health/live`, `/health/ready` qua Vite proxy kèm HTTP status + thời gian phản hồi, gộp OpenAPI vào card Thông tin build; Tài khoản dev đổi nhanh giữa 3 tài khoản seed qua `/api/v1/debug/auth/login` (cập nhật lại phiên thật) và nút đăng xuất; UI Kit bỏ PageHeader trùng, thêm Dialog. Route vẫn gate `beforeLoad` + lazy chunk; test debug tắt trả 404 cho cả `/debug` và `/debug/ui-kit`.
- **Sidebar**: Debug ghim cuối sidebar (trên dòng workspace), accent nâu `--color-debug-*` (icon, active, hover); khi thu gọn 72px mọi mục trên rail (brand mark, Tổng quan, Debug, workspace, nút mở rộng) đều là ô `44×44px`.
- **Header**: bỏ fallback “Nền tảng QA nội bộ”; thêm ô tìm kiếm (desktop) / nút icon (mobile) mở Command palette, phím tắt `Ctrl/Cmd+K`, tìm không dấu trên trang/công cụ thật đang được phép; menu tài khoản bỏ “Tổng quan”, thêm **Hồ sơ của bạn** (dialog tài khoản/quyền/dự án từ `/me`, ghi chú chuyển về Thành viên/Nguồn lực sau) và giữ Đăng xuất.
- **Dọn cuối**: gỡ dependency `motion` (animation dùng CSS thuần, tôn trọng reduced-motion) khỏi web/catalog/lockfile; xoá `lib/dates` chưa dùng; thêm `Dialog` + `CommandPalette`/`ProfileDialog` vào allowlist; cập nhật đặc tả, plan, README/roadmap/CHANGELOG.
- Kiểm chứng: `pnpm check` (18 file/84 test), `pnpm build`, `pnpm openapi:generate`; Chrome headless 1440/360 xác nhận header search, profile dialog, debug tabs/health proxy, rail thu gọn 44×44, không tràn ngang.

### Changed — Phase 1D làm lại: Batch 2 Login, AppShell, Home/403/404 (2026-12-31)

- **Login/AuthLayout**: dựng lại bố cục 2 cột desktop (phong cảnh SVG nhiều lớp đồi/rừng thông, trời cover-*, mặt trời, đàn chim, lockup Aether ở ~26% chiều cao) và cover band mobile `clamp(190px,31svh,290px)`; form nền trắng tối giản rộng tối đa 360px, `h1` “Đăng nhập”, mô tả “Dùng tài khoản Google **@garena.vn**.”; giữ nút Google disable kèm giải thích khi server tắt, ghi chú Admin cấp tài khoản, lỗi `?error=CODE` và khối Công cụ phát triển sau separator dashed.
- **AppShell**: sidebar navy 260px/72px có brand lockup + AetherMark, caption nhóm, icon mint, active state nền `nav-active` + vạch mint, lưu trạng thái thu gọn vào localStorage, drawer mobile `Sheet`; topbar sticky 60px, nút menu mobile, nhãn vị trí gọn không lặp `<h1>` (tổ tiên route, fallback “Nền tảng QA nội bộ”), badge DEV ngoài production, user menu; footer 3 phần (`AetherMark + Aether · v0.1.0`, ghi chú quyền, môi trường + Google Workspace `@garena.vn`) wrap cột trên mobile.
- **Home/403/404**: Home dùng dữ liệu phiên thật từ `/me` (tài khoản, vai trò, số quyền, danh sách dự án hoặc trạng thái hướng dẫn khi chưa có dự án); trang 403 và 404 dùng chung pattern `PageHeader`/`EmptyState`, thương hiệu `BrandLockup`; 404 có link về Tổng quan.
- **Typography/animation**: gốc nội dung 15px/1.5, metadata 12–13px, body dùng Segoe UI/system UI; thêm page-in 250ms và login fade 250ms, tôn trọng `prefers-reduced-motion`; input mobile cao 44px.
- Cập nhật test login theo `h1` mới; kiểm tra thủ công Chrome headless ở 360/768/1440px + 720×450 (~zoom 200%), bàn phím, hover/cursor, Sheet mobile.

### Changed — Phase 1D làm lại: Batch 1 nền tảng, route & guard (2026-12-31)

- `apps/web`: chuyển sang **file-based routing** TanStack Router (`@tanstack/router-plugin`), thêm `src/routes/{__root,login,_app,_app/index,_app/forbidden,_app/debug,_app/debug/index,_app/debug/ui-kit}.tsx` và `routeTree.gen.ts` sinh tự động (ignore Prettier/ESLint); `src/routes/_app.tsx` dùng layout `AppShell`.
- Guard đăng nhập + capability chuyển sang `beforeLoad` (`guardProtectedRoute` + `queryClient.ensureQueryData(sessionQueryOptions)` + `redirect`), bỏ hoàn toàn `guards.tsx`/`router.tsx`/`routes-meta.ts` và cơ chế `useEffect`/`<Navigate>`; `login.tsx` cũng chuyển hướng người đã đăng nhập bằng `beforeLoad`; root có pending skeleton, error có nút thử lại, 404 theo thương hiệu; menu sinh từ `route.options.staticData` + quyền `/me`.
- Test router thật với memory history + fetch mock: chưa đăng nhập `/` → `/login?redirect=%2F` một lần không loop; đã đăng nhập vào `/` và `/login` về `/`; thiếu capability → `/forbidden`; debug tắt → 404; debug bật render Debug hub + menu.
- Nhận diện **Aether Heritage**: khôi phục `AetherMark` ba nét + `BrandLockup` (tone sáng/tối) dùng ở sidebar, auth layout, 404, UI Kit; favicon mới theo mark; bỏ `@fontsource-variable/inter`, token chữ chuyển sang system UI/Segoe UI.
- Primitive giữ lại có trạng thái tương tác rõ: `cursor-pointer`, hover/active, `focus-visible`, disabled `cursor-not-allowed`, input hover/focus border, dropdown highlighted, Sheet overlay + nút đóng 44px mobile.
- Cắt component/pattern/dependency chưa dùng khỏi Phase 1D: gỡ `Select`, `Dialog`, `Textarea`, `Checkbox`, `RadioGroup`, `Switch`, `Popover`, `AlertDialog`, `Breadcrumb`, `Pagination`, `Table`, `DataTable` (+ `@tanstack/react-table`), `FilterBar`, `SearchInput`, `StatusBadge`, `ConfirmDialog`, `DetailDrawer`, `ProjectHeader` và các package Radix/font tương ứng; thêm route `/debug` tối thiểu dùng dữ liệu `/me` + `/auth/config`, UI Kit rút gọn theo allowlist.
- Vite dev proxy thêm `/health`; API/contracts/OpenAPI giữ nguyên, sinh lại client không lệch.

### Changed — Audit & chốt lại Phase 1D (Batch 0, 2026-12-31)

- Ghi nhận bản nháp 1D đầu tiên **chưa đạt nghiệm thu**: mất `AetherMark`/phong cảnh/lockup, dùng Inter thay system UI, gần như không có `cursor-pointer`/hover, guard component dùng `useEffect` gây loop, router gom một file, `/debug/ui-kit` 417 dòng là nơi dùng chính của phần lớn component, checklist 1D bị tick sớm.
- Chốt hướng **Aether Heritage** trong `docs/specs/ui-foundation.md` v1.1: khôi phục AetherMark 3 nét + lockup + phong cảnh login; chữ system UI/Segoe UI; token teal/navy; trạng thái tương tác bắt buộc; login/AppShell/Home/403/404 theo bản cũ có kiểm chứng.
- Chốt **file-based routes** chính thức của TanStack Router (`@tanstack/router-plugin`) dưới `apps/web/src/routes/`; guard đăng nhập/quyền chuyển sang `beforeLoad` + `queryClient.ensureQueryData` + `redirect`, bỏ cơ chế redirect trong component.
- Chốt phạm vi component Phase 1: chỉ giữ primitive/pattern có màn hình dùng thật; defer `DataTable`/`FilterBar`/`SearchInput`/`ConfirmDialog`/`DetailDrawer`/`StatusBadge`/`ProjectHeader` và các primitive chưa dùng tới phase dùng đầu tiên; gỡ dependency thừa khi làm lại.
- Chốt Debug hub `/debug` (phiên/quyền thật, health, tài khoản dev, UI Kit gọn), `/debug/ui-kit` là tab con; production trả 404 cho `/debug*`.
- Cập nhật `docs/specs/ui-foundation.md`, `docs/specs/phase-1-technical-plan.md`, `docs/architecture/sad.md`, `docs/product/domain-map.md`, `docs/roadmap.md`, `README.md`; tạo plan audit/làm lại `docs/superpowers/plans/2026-12-31-phase-1d-ui-foundation-rebuild.md`. Code 1D sẽ được sửa ở các batch tiếp theo.

### Added — Phase 1D (bản nháp đang làm lại sau audit, 2026-12-31)

- `apps/web` (WIP): token/Tailwind v4, shadcn/Radix, login page + khối dev tools theo cờ build và `auth/config`, AppShell, router/menu theo metadata và `/me`, `/forbidden`, 404, `/debug/ui-kit`; test component login/SearchInput/menu/guard. Phần lớn UI sẽ bị thay/thu gọn theo Batch 0.
- API/contracts: thêm endpoint công khai `GET /api/v1/auth/config` trả `googleLoginEnabled`/`devLoginEnabled`; sinh lại OpenAPI + client web; test auth config.

### Added — Phase 1C (2026-12-31)

- `packages/access`: registry capability, role bundle hệ thống (`admin`, `qa`, `member`), vai trò dự án (`manager`, `member`, `viewer`), grant `schedule:read`, hàm thuần `can(actor, capability, target)` theo phạm vi global/project/record và quyền sửa/hủy yêu cầu của thành viên; helper quyền hiệu lực cho `/me`.
- `packages/contracts`: Zod schema dùng chung cho user, `/me`, dự án theo quyền, dev login, query auth, health, error envelope và bảng mã lỗi/thông điệp tiếng Việt.
- `apps/api`: module `access` với `/api/v1/me` trả `permissions` hiệu lực và `projects`; chuyển toàn bộ route sang contract Zod + `fastify-type-provider-zod`, chuẩn hoá lỗi validation trong envelope; OpenAPI 3.0 tại `GET /api/v1/openapi.json` (chỉ ngoài production khi bật cờ), `openapi:export` CLI.
- `apps/web`: client sinh tự động `apps/web/src/lib/api/generated.ts` từ `openapi.json` bằng `openapi-typescript`, wrapper `openapi-fetch` với `VITE_API_BASE_URL`; script root `pnpm openapi:generate`.
- CI: kiểm tra OpenAPI/client không lệch contract (`pnpm openapi:generate && git diff --exit-code`); test access matrix, contracts, OpenAPI và `/me` integration.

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
