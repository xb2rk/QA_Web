# Đặc tả nền tảng giao diện

- **Phiên bản:** 1.2
- **Trạng thái:** Đã áp dụng cho Phase 1D–2K; bản 1.2 (2027-01-02) đồng bộ với code sau Phase 2 (breakpoint chuẩn 768px, token `text-meta`, danh mục pattern Phase 2)
- **Liên quan:** [Bản đồ sản phẩm](../product/domain-map.md), [Ma trận quyền](../product/access-matrix.md), [Kế hoạch kỹ thuật Phase 1](phase-1-technical-plan.md), [Kế hoạch audit/làm lại 1D](../superpowers/plans/2026-12-31-phase-1d-ui-foundation-rebuild.md)

## 1. Mục tiêu và phạm vi

- Giao diện mang thương hiệu **Aether** theo hướng **Aether Heritage**: kế thừa có chọn lọc nhận diện của `QA_Web` / `QA_Web_Archived` (AetherMark 3 nét, phong cảnh trang đăng nhập, màu teal/navy, chữ system UI) nhưng dựng mới bằng React, Tailwind CSS v4, shadcn/ui trên Radix và Lucide.
- Không sao chép mã, CSS hay component cũ; chỉ giữ tinh thần nhận diện và cấu trúc thị giác đã được kiểm chứng.
- **Không viết code cho đủ danh sách:** primitive/pattern chỉ tồn tại khi có màn hình thật đang dùng. Thành phần chưa có màn hình sử dụng được defer tới phase dùng đầu tiên.
- Không có menu giả, số liệu bịa, dữ liệu mẫu giả trong màn hình sản phẩm, hay ProjectSwitcher ẩn toàn cục.
- Toàn bộ nền tảng dùng **shadcn/ui trên Radix** thật; không tự viết bản rút gọn mô phỏng shadcn.

### 1.1. Bài học từ bản nháp 1D (Batch 0)

Bản nháp 1D đầu tiên chưa đạt và bị loại khỏi nghiệm thu vì:

- Mất `AetherMark` (thay bằng icon `Sparkles`), mất phong cảnh cover trang đăng nhập (thay bằng gradient + blur), mất lockup đúng cỡ/tracking.
- Tự host `Inter Variable` trong khi bản cũ render bằng system/Segoe UI, làm đổi chất chữ.
- Thiếu affordance tương tác: gần như không có `cursor-pointer`, thiếu hover/active ở nhiều control.
- Guard đăng nhập đặt trong component bằng `useEffect`/`Navigate`, gây vòng lặp chuyển hướng; router gom một file dài trộn route và page.
- Debug chỉ là gallery `ui-kit` 417 dòng; 12/24 primitive và 6/10 pattern chỉ phục vụ gallery hoặc không được dùng; `ProjectHeader` không được dùng.
- Checklist 1D bị đánh dấu hoàn thành khi thực tế chưa đạt.

Đặc tả này là nguồn đã sửa lại cho đúng.

## 2. Nguyên tắc thiết kế

1. **Một trang là một công việc:** tiêu đề rõ, hành động chính duy nhất, trạng thái rỗng/lỗi/loading đầy đủ.
2. **Ba tầng component:** primitive trong `components/ui` → pattern trong `components/patterns` → layout trong `components/layout` và route trong `routes`. Page không tự chế `<button>`/`<input>` thô.
3. **Mật độ công cụ vận hành:** bảng/lịch ưu tiên quét nhanh, hành động theo dòng gọn, chi tiết mở bằng drawer khi có nhu cầu thật.
4. **URL là nguồn trạng thái:** bộ lọc, tab, ngày, từ khóa, phân trang nằm trên search params.
5. **Quyền điều khiển hiển thị, không điều khiển sự thật:** UI ẩn/hiện theo `/me`; API kiểm tra lại.
6. **Tương tác phải nhìn thấy được:** mọi thứ click được có `cursor-pointer`, hover, active/pressed, `focus-visible` và trạng thái disabled rõ ràng. Không dựa vào hover đơn thuần cho thao tác quan trọng trên touch.
7. **Tiếp cận được:** bàn phím, nhãn đầy đủ, contrast ≥ 4.5:1 cho chữ, tôn trọng `prefers-reduced-motion`, vùng chạm mobile ≥ 44px.
8. **Không trang trí thừa:** không gradient blur trang trí, không animation kéo dài, không icon thay cho nhãn quan trọng. Ngoại lệ có chủ đích là phong cảnh cover trang đăng nhập.
9. **Không đoán trước phase sau:** không thêm component/pattern/route/API chỉ để “chuẩn bị”.

## 3. Token thiết kế

Nguồn duy nhất là CSS variables/Tailwind theme trong `apps/web/src/styles`. MVP chỉ làm light mode nhưng token đặt tên theo vai trò để thêm dark mode sau mà không sửa component. Không hardcode mã màu trong component.

### 3.1. Màu

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--color-brand` | `#08756e` | Hành động chính, focus, active |
| `--color-brand-pressed` | `#075f59` | Hover/pressed của brand |
| `--color-brand-tint` | `#e1f3ef` | Nền nhấn nhẹ |
| `--color-brand-selected` | `#c9eae4` | Mục đang chọn |
| `--color-page` | `#f3f6f7` | Nền trang |
| `--color-surface` | `#ffffff` | Card, bảng, dialog, nền chính trang login |
| `--color-soft` | `#f6f9fa` | Nền phụ, header bảng |
| `--color-hover` | `#eaf1f3` | Hover dòng/mục/control |
| `--color-line` | `#dce5e8` | Viền chia phần |
| `--color-control-border` | `#b4c8ce` | Viền control |
| `--color-ink` | `#182d3b` | Tiêu đề, chữ chính |
| `--color-body` | `#324d59` | Nội dung |
| `--color-muted` | `#4b6470` | Phụ đề, metadata |
| `--color-subtle` | `#546d78` | Chữ ít nhấn |
| `--color-success` / `--color-success-soft` | `#146847` / `#e3f5ea` | Hoàn tất, thành công |
| `--color-warning` / `--color-warning-soft` | `#834a08` / `#fff2d9` | Chờ, cảnh báo |
| `--color-danger` / `--color-danger-soft` | `#aa302c` / `#fdebea` | Lỗi, hủy, nguy hiểm |
| `--color-info` / `--color-info-soft` | `#305d93` / `#eaf1fc` | Thông tin, đang chạy |
| `--color-cal-weekend` / `--color-cal-holiday` / `--color-cal-holiday-border` | `#e9f0f3` / `#fdecec` / `#e5a0a0` | Lịch (dùng từ Phase 4) |
| `--color-cover-1` / `--color-cover-2` / `--color-cover-3` | `#ceedeb` / `#fbf8e9` / `#f5e9cc` | Nền phong cảnh trang đăng nhập |
| `--color-nav` / `--color-nav-hover` / `--color-nav-active` | `#102532` / `#1b3946` / `#24515b` | Sidebar |
| `--color-nav-text` / `--color-mint` | `#c0d4da` / `#76dfcf` | Chữ sidebar, điểm nhấn thương hiệu |
| `--color-debug` / `--color-debug-bright` / `--color-debug-strong` / `--color-debug-soft` | `#d9a066` / `#f2d4b1` / `#7a4a1f` / `#f8ecdf` | Màu nâu nhận diện Debug (icon sidebar, tab active, badge) |
| `--color-debug-nav-hover` / `--color-debug-nav-active` | `#35271d` / `#4a3424` | Hover/active mục Debug trên nền navy |

### 3.2. Chữ, khoảng cách, bo góc

- Font: **system UI** — `'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif`. Không self-host Inter, không gọi Google Fonts.
- Gốc `16px`. Nội dung app `15px/1.5`; control/bảng `14px`; metadata `13px` qua token `text-meta`. Không dùng chữ arbitrary dạng `text-[…px]` cho chữ thường (chỉ fluid `clamp(...)` của hero đăng nhập và lockup lớn là ngoại lệ có chủ đích); không dùng chữ dưới `12px` (`text-xs` là mốc nhỏ nhất).
- Heading: trang `text-2xl` (24px) → `sm:text-3xl` (30px), phụ `18–20px` (`text-lg`/`text-xl`), hero đăng nhập `clamp(34px, 2.6vw, 40px)`. Lockup Aether: sidebar token `text-brandmark` (28px), trang đăng nhập `clamp(52px, 5.6vw, 100px)`, tracking âm chặt (`-0.045em` đến `-0.056em`).
- Khoảng cách theo đơn vị 4px; padding trang desktop 24px, mobile 16px; gap khối 16/24px.
- Radius control `8px`, panel `12px`.
- Shadow panel `0 8px 28px rgb(24 45 59 / 0.08)` — chỉ dùng cho card nổi/dialog/popover, không lạm dụng.
- Focus ring: outline `2px solid var(--color-brand)`, offset `2px`; trên nền navy dùng `var(--color-mint)`.
- Motion: hover/focus `150ms`, mở panel/drawer `220ms`, page-in `250ms`; tôn trọng `prefers-reduced-motion: reduce`.
- CSS: `styles/theme.css` giữ token `@theme` (màu ngữ nghĩa, radius, shadow, `--animate-*` + keyframes); `styles/base.css` đặt reset/typography/`:focus-visible`/antialiased/`::selection`/smooth scroll + `scroll-padding-top: 72px` cho header sticky/reduced-motion trong `@layer base` để utility luôn thắng; `styles/index.css` chỉ import Tailwind + theme + base. Phase 1 chỉ light (`color-scheme: light`); dark theme sau này override token, không tạo file rỗng.
- Meta/prefetch: `index.html` có `description`, `theme-color`, `color-scheme`, `robots noindex,nofollow`; `<title>` cập nhật theo `staticData.title` của route (`Tổng quan · Aether`, …). Router dùng `defaultPreload: 'intent'`, `defaultPreloadStaleTime: 30s`, `defaultPreloadDelay: 50ms`, pending 150ms; Query `staleTime` 30s (`/me`), 60s (`auth/config`).

### 3.3. Trạng thái tương tác bắt buộc

- Mọi button/link/menu item/tab/checkbox/radio/switch/trigger: `cursor: pointer` khi bật, `cursor: not-allowed` khi disabled.
- Có hover rõ ràng (đổi nền hoặc viền hoặc chữ, tối thiểu 150ms transition), có `active`/pressed, có `focus-visible`.
- Input/Select/Textarea có viền hover và focus rõ; lỗi có viền danger + `aria-invalid`.
- Menu/dropdown dùng `data-[highlighted]`/focus để đổi nền khi chuột hoặc bàn phím.
- Nút loading giữ kích thước, disable trong lúc gửi, có spinner; không disable nút submit trước khi người dùng thử validate (trừ khi action chưa hợp lệ theo nghiệp vụ và có giải thích).
- Vùng chạm mobile ≥ 44×44px cho nav, icon button, close, control chính; desktop tối thiểu 36–40px chiều cao.

## 4. Layout

### 4.1. Kích thước

| Vùng | Desktop (≥ 1024px) | Mobile/tablet (< 1024px) |
|---|---|---|
| Sidebar | 260px; thu gọn còn 72px | Drawer `Sheet`, mở bằng nút topbar |
| Topbar | Cao 60px, sticky | Cao 60px |
| Nội dung | Tối đa 1440px; lịch/hàng đợi tối đa 1600px; padding 24px | Rộng 100%; padding 16px |
| Footer | 3 phần, cao tự nhiên (~56–64px), wrap trên mobile | Một cột, không cố định |

Breakpoint kiểm tra thủ công bắt buộc: **360px, 768px, 1440px**, thêm zoom 200%.

Hệ breakpoint chuẩn nằm ở token `--breakpoint-sm: 48rem` trong `styles/theme.css`: mọi class `sm:`/`max-sm:` hiểu theo mốc **768px** — dưới 768px là mobile (hàng thẻ thay bảng, lưới một cột, vùng chạm 44px), từ 768px là tablet (bảng, lưới hai cột), sidebar xuất hiện từ `lg` (1024px). Không tự đặt thêm mốc px lẻ trong component.

### 4.2. AppShell

Thứ tự trong DOM:

1. Skip link “Bỏ qua điều hướng” tới nội dung chính.
2. Sidebar desktop hoặc `Sheet` mobile.
3. Cột phải: `AppHeader`, `<main id="main-content">`, `AppFooter`.

**Sidebar:**

- Navy `--color-nav`, brand lockup Aether ở đầu (mark mint + chữ sáng, cỡ 27–30px); nút thu gọn ở chân hoặc cạnh brand, vùng chạm 44px.
- Nhóm mục chỉ gồm route đã tồn tại và người dùng có quyền; caption nhóm nhỏ, tracking rộng; icon Lucide màu mint.
- Nhóm dự kiến khi có route: **Công việc** (Tổng quan, Yêu cầu QA, Lịch QA), **Tổ chức** (Dự án, Thành viên, Quản trị). Phase 1 chỉ hiện mục có thật. **Debug** là mục riêng ghim cuối sidebar (trên dòng workspace), dùng accent nâu `--color-debug-*`, không nằm trong nhóm công việc.
- Khi thu gọn còn 72px: mọi mục trên rail (brand mark, Tổng quan, Debug, workspace, nút mở rộng) đều là ô vuông `44×44px` canh giữa; không mục nào to/nhỏ lệch nhau.
- Active state: nền `nav-active`, chữ sáng, vạch nhấn mint bên trái; hover `nav-hover`; không chỉ dựa vào màu.
- Không đặt `ProjectSwitcher` toàn cục.
- Chân sidebar có dòng trạng thái workspace thật (`Google Workspace · @garena.vn`) hoặc ẩn nếu không phù hợp; không bịa thông tin.

**Topbar:**

- Sticky, cao 60px, nền surface, viền dưới.
- Trái: nút menu mobile; ô tìm kiếm dạng control (desktop) hoặc nút icon (mobile) mở **Command palette** (`Ctrl/Cmd+K`); vùng vị trí hiện tại chỉ hiện khi có tiêu đề tổ tiên khác tiêu đề trang, **không lặp `<h1>` và không có fallback “Nền tảng QA nội bộ”**.
- Command palette tìm kiếm không dấu trên các trang/công cụ có thật đang được phép (Phase 1: Tổng quan, Debug, UI Kit); chưa bịa dữ liệu hồ sơ/dự án — sẽ nối dữ liệu thật ở phase có nghiệp vụ.
- Phải: badge môi trường `DEV` (hoặc `STAGING` khi có) ngoài production; `UserMenu` (avatar chữ cái, tên, email, mục **Hồ sơ của bạn** mở trang `/profile` với thông tin tài khoản/quyền/dự án thật từ `/me`, và **Đăng xuất**). Không còn shortcut “Tổng quan” trong menu tài khoản.

**Footer:**

- Ba phần: `AetherMark` + `Aether · v{version}`; ghi chú “Thông tin chỉ dành cho người được cấp quyền”; môi trường + Google Workspace `@garena.vn`.
- Nền surface, viền trên, chữ 12–13px; wrap thành cột trên mobile; không lặp lại trong từng trang.

### 4.3. Ngữ cảnh dự án

- Dự án luôn nằm trên URL `/projects/:projectId/...`.
- Trong trang dự án có header dự án (tên, mã, trạng thái, tab hiện có, nút chuyển dự án nếu ≥ 2 dự án). Chuyển dự án giữ tab hiện tại nếu tab tồn tại ở dự án mới. `ProjectHeader` chỉ được thêm khi trang dự án đầu tiên (Phase 2) thực sự dùng.
- `/requests` và `/schedule` có bộ lọc dự án mặc định **Tất cả dự án**; giá trị lọc nằm trên URL.
- Form tạo yêu cầu có trường **Dự án** bắt buộc: mở từ trong dự án thì chọn sẵn; mở từ ngoài thì chọn sẵn nếu người dùng chỉ có một dự án được tạo yêu cầu, còn lại phải chọn rõ.

## 5. Trang đăng nhập

- Desktop hai cột tỉ lệ khoảng `1.05fr / 1fr`:
  - **Trái:** phong cảnh SVG toàn phần (trời chuyển sáng theo token `cover-*`, mặt trời, đàn chim, nhiều lớp đồi đậm dần về trước với rừng thông hai sườn) và lockup Aether (AetherMark + chữ “Aether” lớn, màu navy) đặt ở khoảng 25–28% chiều cao. Dùng SVG tĩnh, không cần canvas/ResizeObserver.
  - **Phải:** nền trắng/surface tối giản, card không viền/nặng không đổ bóng lớn; nội dung rộng tối đa ~360px, canh giữa. `h1` là **“Đăng nhập”** cỡ 34–40px, weight ~700, tracking chặt; mô tả “Dùng tài khoản Google **@garena.vn**.” (strong cho email).
- Nút chính **“Đăng nhập bằng Google”** full-width; khi server trả `googleLoginEnabled=false` thì disable kèm giải thích ngắn, không tạo link chết.
- Ghi chú “Tài khoản do Admin cấp trước.”; lỗi `?error=CODE` hiển thị banner tiếng Việt theo bảng mã lỗi, không lộ mã kỹ thuật trần.
- Khối **“Công cụ phát triển”** chỉ render khi cả `VITE_ENABLE_DEBUG=true` và server cho phép dev login; đặt sau separator dashed, gồm email + nút đăng nhập dev; không lẫn vào luồng đăng nhập chính.
- Mobile: dải phong cảnh phía trên cao `clamp(190px, 31svh, 290px)` có lockup Aether, phần form bên dưới nền trắng, padding 24px, không tràn ngang ở 360px.
- Không headline quảng bá, không chip vai trò, không form email/password ngoài khối dev.

## 6. Component Phase 1

### 6.1. Quy ước chung

- Dùng shadcn/ui thật trên Radix; mỗi primitive có đủ default/hover/active/focus-visible/disabled/loading (nếu áp dụng) và nhãn accessibility.
- Không bịa dữ liệu nghiệp vụ trong gallery; dữ liệu demo chỉ được phép ở Debug UI Kit và phải ghi rõ là minh họa giao diện.
- Pattern nghiệp vụ nặng chỉ được thêm khi có màn hình dùng thật: `DataTable`, `FilterBar`, `ProjectHeader`… đã vào dùng thật từ Phase 2 (mục 6.4); `DetailDrawer` nghiệp vụ vẫn defer tới phase có màn hình chi tiết tương ứng.

### 6.2. Component đang dùng thật (Phase 1–3)

| Nhóm | Thành phần | Dùng ở |
|---|---|---|
| Primitive | `Button`, `Input`, `Textarea`, `Label`, `Card`, `Badge`, `Avatar`, `Separator`, `Skeleton`, `Tooltip`, `DropdownMenu`, `Dialog`, `Sheet`, `Tabs`, `Select`, `Checkbox`, `Switch`, `Popover`, `AlertDialog`, `Table`, `Sonner/Toaster` | Mọi màn hình nghiệp vụ Phase 1–3; trạng thái tương tác theo §3.3. Phase 3 chọn loại yêu cầu bằng cặp thẻ `Button` có `aria-pressed` thay vì thêm primitive `RadioGroup` mới |
| Pattern | `PageHeader`, `FormField`, `EmptyState`, `ErrorState`, `DataTable`, `FilterBar`, `SearchInput`, `Pagination`, `StatusBadge`, `ConfirmDialog`, `ProjectHeader` | Danh sách dự án/thành viên/tài khoản/nhật ký, chi tiết dự án, dialog hồ sơ; Phase 3: danh sách/form/chi tiết yêu cầu với `RequestKindBadge`/`RequestStatusBadge`/`RequestPriorityBadge`; Phase 4: mục Phiên QA và lưới lịch tháng (tuần bắt đầu thứ Hai, chip phiên theo ngày giờ Việt Nam, panel ngày dạng bottom-sheet dưới `lg`) với `QaSessionStatusBadge`; Phase 5: trang Hàng đợi Server (trục hai làn trên desktop, danh sách dưới `lg`, đổi thứ tự bằng nút lên/xuống + dialog xem trước), khối Lượt Server trong chi tiết yêu cầu và dải “Server trong ngày” trên Lịch, với `ServerRunStatusBadge` |
| Layout | `AppShell`, `AppSidebar`, `AppHeader`, `AppFooter`, `AuthLayout`, `BrandLockup`, `CommandPalette` | Toàn app |

UI Kit (`/debug/ui-kit`) chỉ trưng các thành phần trong bảng này ở trạng thái minh họa; không thêm primitive chỉ để trưng gallery (các primitive từng gỡ ở 2E như `Slider`/`Progress`/`Toggle`/`RadioGroup` chỉ thêm lại khi có màn hình dùng thật).

### 6.3. Defer (chưa có màn hình dùng)

| Thành phần | Dự kiến dùng đầu tiên |
|---|---|
| `DetailDrawer` nghiệp vụ | Chi tiết yêu cầu/lượt chạy (Phase 3–5) |
| `Breadcrumb` | Chỉ thêm nếu header cần breadcrumb nhiều cấp; hiện dùng nhãn vị trí gọn |
| `RadioGroup`, `Slider`, `Progress`, `Toggle` | Khi có màn hình dùng thật tương ứng (Phase 3+) |

### 6.4. Pattern Phase 1

| Pattern | Trách nhiệm |
|---|---|
| `PageHeader` | Tiêu đề trang, mô tả ngắn, vùng action |
| `FormField` | Label, hint, lỗi nối `aria-describedby`, dấu bắt buộc |
| `EmptyState` | Icon, tiêu đề, mô tả, hành động gợi ý; hỗ trợ `titleAs` cho 404 |
| `ErrorState` | Thông điệp lỗi, nút thử lại |
| `DataTable` | TanStack Table với skeleton/rỗng/lỗi; dưới 768px render hàng thẻ qua `renderMobileRow`, cột phụ ẩn qua `hideOnMobile` (dưới 768px) hoặc `hideOnTablet` (dưới 1024px) để bảng vừa viewport tablet |
| `FilterBar` + `SearchInput` | Ô tìm debounce 300ms; nút Bộ lọc mở panel chứa lưới select bên dưới, chip từng điều kiện gỡ riêng khi panel đóng |
| `Pagination` | Phân trang theo trang trên URL, `aria-live` báo tổng mục |
| `StatusBadge` | Nhãn trạng thái, mỗi trạng thái một cặp màu token riêng (không chỉ dựa vào màu) |
| `ConfirmDialog` | Xác nhận thao tác nguy hiểm/không hoàn tác trên `AlertDialog` |
| `ProjectHeader` | Đầu trang dự án: mã + tên + trạng thái, tab hiện có, tóm tắt phân công PIC/QA |

## 7. Route, menu và guard

### 7.1. File-based routes

Dùng file-based routing chính thức của TanStack Router (`@tanstack/router-plugin`), route nằm trong `apps/web/src/routes`, không gom vào một `router.tsx` dài.

```text
apps/web/src/routes/
  __root.tsx                 # root layout, pending/error/notFound
  login.tsx                  # /login
  _app.tsx                   # layout yêu cầu đăng nhập; beforeLoad + AppShell
  _app/index.tsx             # /
  _app/forbidden.tsx         # /forbidden
  _app/debug.tsx             # layout debug, chặn ngoài production
  _app/debug/index.tsx       # /debug
  _app/debug/ui-kit.tsx      # /debug/ui-kit
```

Các phase sau thêm folder theo module, ví dụ `_app/projects/index.tsx`, `_app/projects/$projectId.tsx`, `_app/projects/$projectId/index.tsx`, `_app/projects/$projectId/requests.tsx` (dynamic segment dùng `$projectId` của TanStack Router).

- Route file khai báo metadata `staticData` (title, icon Lucide, navGroup, capability) và là vỏ mỏng; logic trang nằm trong `features/<domain>`.
- Menu chính sinh từ route tree/staticData và quyền hiệu lực; không viết mảng menu tay riêng.
- Deep link hoạt động; route chưa tồn tại trả 404; route không đủ quyền trả `/forbidden`.

### 7.2. Guard ở `beforeLoad`

- `_app.tsx` dùng `beforeLoad`: `queryClient.ensureQueryData(sessionQueryOptions)`; chưa đăng nhập thì `throw redirect({ to: '/login', search: { redirect: location.href } })`; lỗi mạng hiển thị error component có thử lại, không tự chuyển về login.
- Kiểm tra capability theo metadata route trước khi render; thiếu quyền `throw redirect({ to: '/forbidden' })`.
- `login.tsx` `beforeLoad` kiểm tra phiên: đã đăng nhập thì chuyển về `/` (hoặc redirect an toàn nếu có).
- Không dùng `<Navigate>`, `useEffect` hay state render-time để điều hướng trong guard; `AppShell` chỉ là layout cho người đã đăng nhập.
- Router dùng chung `QueryClient` với app; pending component là skeleton toàn trang, error component có nút thử lại, notFound component là trang 404 thương hiệu.
- Test router thật với memory history: chưa đăng nhập `/` → `/login?redirect=%2F` đúng một lần, không loop; có quyền vào được; thiếu quyền vào `/forbidden`; debug tắt trả 404.

### 7.3. Route Phase 1

| Route | Nội dung Phase 1 | Điều kiện |
|---|---|---|
| `/login` | Trang đăng nhập | Công khai; đã đăng nhập thì chuyển về `/` |
| `/` | Home placeholder bằng dữ liệu phiên thật (không bịa số liệu) | Đã đăng nhập |
| `/forbidden` | Trang không đủ quyền | Đã đăng nhập |
| `/debug` | Debug hub (xem mục 8) | Chỉ bản build dev/test có cờ debug |
| `/debug/ui-kit` | Thư viện component gọn của các thành phần thật dùng trong Phase 1 | Chỉ bản build dev/test có cờ debug |

Các route nghiệp vụ khác được đăng ký khi tới Phase 2–5. Không tạo route giả.

## 8. Debug hub (non-production)

- `/debug` là điểm vào duy nhất trong menu **Phát triển**; `/debug/ui-kit` là tab con, không phải mục menu riêng.
- Layout `/debug` dùng toolbar gọn: `<h1>Debug</h1>` cỡ nhỏ + thanh tab nâu (Tổng quan, Hệ thống, Tài khoản dev qua `/debug?tab=system|dev`, UI Kit `/debug/ui-kit`), **không dùng PageHeader kèm mô tả dài** để content bắt đầu ngay; tab wrap trên mobile thay vì cuộn ngang che mục.
- Các tab dùng dữ liệu thật, không fake:
  1. **Tổng quan:** tài khoản hiện tại từ `/me`, vai trò hệ thống, quyền hiệu lực theo nhóm, dự án, cờ `auth/config`.
  2. **Hệ thống:** trạng thái `/health/live`, `/health/ready` gọi cùng origin qua Vite proxy kèm HTTP status và thời gian phản hồi (ms), phiên bản web, chế độ build, API base, trạng thái/link OpenAPI khi bật (gộp trong card Thông tin build); không tự bịa endpoint chưa có.
  3. **Tài khoản dev:** đổi nhanh giữa tài khoản seed đã provision qua `POST /api/v1/debug/auth/login` khi server bật dev login; hiển thị tài khoản hiện tại và nút đăng xuất. Không làm “preview role” giả phía client; nếu sau này cần view-as phải làm phía server có kiểm soát.
  4. **UI Kit:** chỉ trưng các primitive/pattern thực sự giữ ở Phase 1 cùng trạng thái default/hover/focus/disabled/loading; không bảng dữ liệu demo lớn.
- Chỉ đăng ký/cho phép khi `APP_ENV !== production` và build có `VITE_ENABLE_DEBUG=true`; route gate ở `beforeLoad` + lazy component; production trả 404 cho `/debug` và `/debug/ui-kit`, không nạp chunk debug.
- Vite dev proxy thêm `/health` sang API local để Debug hub gọi được health endpoint cùng origin; production API phục vụ cùng origin.

## 9. Trạng thái và lỗi

- Mọi màn hình dữ liệu có bốn trạng thái khi có dữ liệu: loading (skeleton), rỗng, lỗi (có thử lại), nội dung. Phase 1 chưa có màn hình dữ liệu nghiệp vụ thì không dựng pattern giả để chứng minh.
- Nút/control bị cấm quyền hoặc không hợp lệ theo trạng thái phải disable kèm giải thích ngắn; API vẫn là lớp quyết định cuối.
- Lỗi form hiển thị cạnh trường; lỗi API hiển thị toast/inline theo `message` đã localize từ server; không hiển thị stack trace.
- Không toast cho lỗi validation từng trường.

## 10. Accessibility và responsive

- Skip link, landmark `nav`/`main`/`footer`, thứ tự heading đúng (một `h1` mỗi trang).
- Focus visible 2px màu brand/mint, offset 2px; không xoá outline nếu không có thay thế tương đương.
- Control có label; icon-only có `aria-label`; trạng thái lỗi nối bằng `aria-describedby`.
- Radix đảm nhiệm focus trap/escape cho Dialog, Sheet, DropdownMenu; kiểm tra thủ công bằng bàn phím.
- Bảng rộng cuộn ngang có wrapper; mobile chuyển dữ liệu phức tạp sang danh sách thẻ khi cần.
- Không phụ thuộc màu đơn thuần để phân biệt trạng thái.
- Kiểm tra thủ công ở 360px, 768px, 1440px và zoom 200%, xác nhận không tràn ngang, hover/cursor/focus hoạt động.

## 11. Checklist nghiệm thu Phase 1D

Checklist cũ bị đánh dấu sai đã được đặt lại. Chỉ tick khi đã kiểm chứng thật.

- [x] `AetherMark` 3 nét + lockup + favicon được dùng đúng chỗ; không còn `Sparkles` thay logo.
- [x] Font system UI/Segoe UI, bỏ Inter; thang chữ và heading đúng đặc tả.
- [x] Login có phong cảnh SVG + lockup, bố cục 2 cột desktop và cover band mobile; đúng auth config và dev tools gate.
- [x] AppShell sidebar navy/brand lockup/active state; header không lặp H1; footer 3 phần wrap mobile.
- [x] Mọi thành phần click được có `cursor-pointer`, hover, active, focus-visible, disabled rõ; đã kiểm tra chuột + bàn phím + touch size.
- [x] Route file-based trong `src/routes`; guard ở `beforeLoad`; có test router thật chứng minh không loop.
- [x] Menu sinh từ route metadata + quyền; `/forbidden`, 404, deep link đúng.
- [x] `/debug` hub dùng dữ liệu thật; `/debug/ui-kit` gọn; production 404 cả hai; Vite proxy `/health` hoạt động.
- [x] Chỉ giữ component/pattern thực sự dùng; đã gỡ dependency thừa; không còn code cho đủ danh sách.
- [x] Kiểm tra thủ công 360/768/1440 + zoom 200%, bàn phím, `prefers-reduced-motion`; không tràn ngang.
- [x] `pnpm check`, `pnpm build`, `pnpm openapi:generate` sạch; tài liệu/CHANGELOG khớp thực tế.
- [x] (2027-01-02) Dialog không tràn màn hình thấp (`max-h` theo `dvh` + cuộn dọc); vùng chạm 44px dưới 768px cho cả nút phụ (gỡ chip lọc, xóa tìm kiếm, nút phân trang cỡ `sm`); cỡ chữ theo thang/token, không chữ dưới 12px; breakpoint chuẩn 768px qua `--breakpoint-sm`.
