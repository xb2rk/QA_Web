# Phase 1D — Audit & làm lại nền tảng giao diện

**Goal:** Chốt lại audit bản nháp 1D, thay hướng “shadcn demo” bằng nhận diện Aether Heritage có kiểm chứng; chỉ giữ code thực sự được dùng; route/guard làm đúng chuẩn TanStack Router; Debug là công cụ vận hành dev thật.

**Architecture:** `apps/web` dùng file-based routing của TanStack Router (`@tanstack/router-plugin`) dưới `src/routes/`. Layout xác thực `_app.tsx` kiểm tra phiên/quyền ở `beforeLoad` bằng `queryClient.ensureQueryData(sessionQueryOptions)` + `redirect()`. Primitive shadcn/Radix nằm ở `components/ui`, pattern ở `components/patterns`, layout ở `components/layout`; chỉ giữ thành phần có màn hình Phase 1 dùng thật. Debug hub ở `/debug`, UI Kit gọn ở `/debug/ui-kit`, chỉ non-production.

**Spec:** `docs/specs/ui-foundation.md`, `docs/specs/phase-1-technical-plan.md`, `docs/architecture/sad.md`, `docs/product/domain-map.md`, `docs/roadmap.md`

## Global Constraints

- Không viết component/pattern/route/API chỉ để đủ danh sách hoặc chuẩn bị phase sau.
- Mọi thao tác click được có `cursor-pointer`, hover, active, `focus-visible`, disabled rõ ràng.
- Không self-host Inter; dùng system UI/Segoe UI. Không gửi Google Fonts.
- Không đặt redirect trong `useEffect`/`<Navigate>` của component guard; dùng `beforeLoad`.
- `/debug*` chỉ bật ngoài production; production trả 404 và không nạp chunk debug.
- Giữ contract-first, quyền một nguồn (`/me` + policy), không `any`, không secret trong web/log.
- Kiểm tra thủ công UI ở 360/768/1440px + zoom 200%, bàn phím, hover/focus; không Playwright/axe.

## Audit findings (Batch 0)

- Brand/lockup bị thay bằng `Sparkles`; login mất landscape; favicon generic.
- `Inter Variable` thay system/Segoe UI.
- Chỉ có 2 chỗ `cursor-pointer` trong toàn bộ `apps/web/src`; nhiều control thiếu hover/active.
- `router.tsx` gom route + page components; guard component dùng `useEffect` + `navigate` (nguồn gốc vòng lặp `redirect` vô hạn); test guard chỉ mock hook.
- `/debug` chưa có; `/debug/ui-kit` dài 417 dòng, là nơi dùng chính của 12/24 primitive và 6/10 pattern; `ProjectHeader` không được dùng.
- Header lặp tiêu đề trang; footer một dòng 32px; docs tick checklist 1D sai thực tế.
- API debug/health backend đã có `/health/live`, `/health/ready`, `/api/v1/debug/auth/login`; web chưa có proxy `/health` và Debug hub.

## Tasks

### Batch 0 — Audit & chốt tài liệu (đã xong)

- [x] Cập nhật `docs/specs/ui-foundation.md` lên v1.1: hướng Aether Heritage, system font, brand assets, login/shell, interaction states, component allowlist/defer, file-based routes + guard `beforeLoad`, Debug hub, checklist đặt lại.
- [x] Cập nhật `docs/specs/phase-1-technical-plan.md`: trạng thái 1D đang làm lại, stack/font, cấu trúc route, policy component, Debug 1E.
- [x] Cập nhật `docs/architecture/sad.md`: cấu trúc `routes/`, guard `beforeLoad`, design system không code thừa.
- [x] Cập nhật `docs/product/domain-map.md`: Phase 1 chỉ đăng ký `/debug` và `/debug/ui-kit`.
- [x] Cập nhật `docs/roadmap.md`: P1-07/P1-08/P1-09 khớp hướng file-based route, guard `beforeLoad`, pattern dùng thật, Debug hub dữ liệu thật.
- [x] Cập nhật `README.md` và `CHANGELOG.md` phản ánh trạng thái 1D chưa nghiệm thu, đang làm lại.
- [x] Tạo plan này ghi audit và các batch tiếp theo.

### Batch 1 — Nền tảng, route & guard (đã xong)

- [x] Thêm `@tanstack/router-plugin` + cấu hình Vite; tạo `apps/web/src/routes/{__root,login,_app,_app/index,_app/forbidden,_app/debug,_app/debug/index,_app/debug/ui-kit}.tsx`; generated route tree; cập nhật ignore/format/lint/CI nếu cần.
- [x] Chuyển guard đăng nhập/quyền sang `beforeLoad` của `_app.tsx`; dùng chung `QueryClient`; chuyển login redirect sang `beforeLoad`; pending/error/notFound component; xóa `guards.tsx`/`router.tsx` cũ.
- [x] Test router thật với memory history: chưa đăng nhập `/` → `/login?redirect=%2F` đúng một lần, không loop; có quyền vào `/`; thiếu quyền → `/forbidden`; debug tắt → 404.
- [x] Khôi phục brand: `AetherMark` 3 nét + `BrandLockup`, favicon; bỏ `@fontsource-variable/inter`, dùng system UI/Segoe UI; token/tương tác bổ sung.
- [x] Sửa affordance tương tác trong các primitive giữ lại: `cursor-pointer`, hover, active, focus-visible, disabled; input hover border; menu highlighted.
- [x] Cắt component/pattern/dependency không dùng khỏi Phase 1D theo `ui-foundation.md` §6; giữ đúng allowlist.
- [x] `pnpm check` + `pnpm build` + kiểm chứng Chrome `/` chưa đăng nhập không treo.

Ghi chú Batch 1: `routeTree.gen.ts` được ignore khỏi Prettier/ESLint; Vite proxy `/health` đã thêm sớm để Batch 3 dùng. Test router dùng memory history thật + fetch mock; `guardProtectedRoute` được test riêng với route tree tạm có capability để chứng minh nhánh `/forbidden`. Đã kiểm chứng Chrome headless `/` chưa đăng nhập render trang login, không treo/loop.

### Batch 2 — Login, AppShell, Home/403/404 (đã xong)

- [x] `AuthLayout`/`LoginPage`: nền phong cảnh SVG + lockup Aether, bố cục 2 cột desktop, cover band mobile, h1 “Đăng nhập”, đúng auth config/dev tools, test cập nhật.
- [x] `AppSidebar`/`AppHeader`/`AppFooter`/`AppShell`: brand lockup, icon mint, active state, header 60px không lặp H1, footer 3 phần wrap mobile, sidebar thu gọn/lưu trạng thái? (chỉ nếu cần), drawer mobile.
- [x] Home/403/404 dùng dữ liệu phiên thật từ `/me`, không bịa số liệu.
- [x] Kiểm tra thủ công 360/768/1440 + zoom 200%, screenshot, bàn phím, hover/cursor/focus.

Ghi chú Batch 2: kiểm chứng bằng Chrome headless + CDP ở 1440/768/360px và viewport 720×450 (xấp xỉ zoom 200%): không tràn ngang, body font Segoe UI/system UI, mọi control hiển thị có cursor pointer/not-allowed đúng, nút/close mobile ≥44px, Tab đầu tiên vào skip link có outline 2px solid brand, Sheet mobile mở/đóng được bằng Escape. Ảnh chụp lưu tạm ngoài repo, không commit.

### Batch 3 — Debug hub, dọn code & nghiệm thu (đã xong)

- [x] `/debug` hub: tab Tổng quan (session/quyền/dự án/auth config), Hệ thống (`/health/live`, `/health/ready`, version, OpenAPI), Tài khoản dev (đổi tài khoản seed qua `/api/v1/debug/auth/login`, đăng xuất), UI Kit gọn.
- [x] Thêm Vite proxy `/health`; gate debug bằng `beforeLoad` + lazy; kiểm tra production trả 404 và không nạp chunk debug.
- [x] Dọn cuối: xóa code/component/dependency thừa, cập nhật docs/CHANGELOG, chạy `TEST_DATABASE_URL="mysql://root@127.0.0.1:3307/aether_test" pnpm check`, `pnpm build`, `pnpm openapi:generate` (diff sạch), checklist UI thủ công.

Ghi chú Batch 3 + phản hồi người dùng sau Batch 2:
- Debug ghim cuối sidebar với accent nâu (`--color-debug-*`); rail thu gọn mọi mục đều `44×44px` (brand mark, Tổng quan, Debug, workspace, nút mở rộng).
- Bỏ fallback “Nền tảng QA nội bộ” trên header; thêm ô tìm kiếm mở Command palette (`Ctrl/Cmd+K`, mobile dùng nút icon) tìm không dấu trên trang/công cụ thật; bỏ shortcut “Tổng quan” trong menu tài khoản, thay bằng **Hồ sơ của bạn** (dialog dữ liệu thật từ `/me`, ghi chú sẽ chuyển về Thành viên/Nguồn lực sau).
- `/debug` dùng toolbar gọn (`h1` nhỏ + tab Tổng quan / Hệ thống / Tài khoản dev / UI Kit, bỏ PageHeader mô tả dài, tab wrap mobile); Hệ thống có HTTP status + latency cho `/health/live`, `/health/ready` và gộp OpenAPI vào card build; Tài khoản dev đổi seed + đăng xuất; gate `beforeLoad` + lazy chunk giữ nguyên; test debug tắt cho cả `/debug` và `/debug/ui-kit`.
- Dọn cuối: gỡ `motion` (không còn dùng, animation CSS thuần) khỏi web/catalog/lockfile, xoá `lib/dates` chưa dùng; thêm `Dialog` vào allowlist vì Command palette/Hồ sơ dùng thật.
- Kiểm chứng: `pnpm check` 18 file/84 test pass; `pnpm build` xanh; `pnpm openapi:generate` idempotent; Chrome headless 1440/360 xác nhận header/search/profile dialog/debug tabs/health qua proxy, rail thu gọn 44×44, không tràn ngang.

