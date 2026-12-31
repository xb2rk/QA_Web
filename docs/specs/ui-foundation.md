# Đặc tả nền tảng giao diện

- **Phiên bản:** 1.0
- **Trạng thái:** Chốt cho Phase 1D
- **Liên quan:** [Bản đồ sản phẩm](../product/domain-map.md), [Ma trận quyền](../product/access-matrix.md), [Kế hoạch kỹ thuật Phase 1](phase-1-technical-plan.md)

## 1. Mục tiêu

- Giao diện mang thương hiệu **Aether**, kế thừa tinh thần teal/navy và trang đăng nhập của bản cũ nhưng dựng lại bằng component thật.
- Toàn bộ nền tảng dùng **shadcn/ui trên Radix**, Tailwind CSS v4, Lucide và Motion; không tự viết bản rút gọn mô phỏng shadcn.
- Khung ứng dụng, token và pattern dùng chung được chốt ở Phase 1. Từng trang nghiệp vụ được thiết kế khi tới phase của trang đó.
- Không có menu giả, không có số liệu bịa, không có ProjectSwitcher ẩn toàn cục.

## 2. Nguyên tắc thiết kế

1. **Một trang là một công việc:** tiêu đề rõ, hành động chính duy nhất, trạng thái rỗng/lỗi/loading đầy đủ.
2. **Ba tầng component:** primitive trong `components/ui` → pattern trong `components/patterns` → layout/page trong `app` và `features`. Page không tự chế `<button>`/`<input>` thô.
3. **Mật độ công cụ vận hành:** bảng và lịch ưu tiên khả năng quét nhanh, hành động theo dòng gọn, chi tiết mở bằng drawer.
4. **URL là nguồn trạng thái:** bộ lọc, tab, ngày, từ khóa, phân trang nằm trên search params.
5. **Quyền điều khiển hiển thị, không điều khiển sự thật:** UI ẩn/hiện theo `/me`; API vẫn kiểm tra lại.
6. **Tiếp cận được:** bàn phím, focus rõ, nhãn đầy đủ, tôn trọng `prefers-reduced-motion`.
7. **Không trang trí thừa:** không gradient nặng, không animation kéo dài, không icon thay cho nhãn quan trọng.

## 3. Token thiết kế

Nguồn duy nhất là CSS variables/Tailwind theme trong `apps/web/src/styles`. MVP chỉ làm light mode nhưng token đặt tên theo vai trò để thêm dark mode sau mà không sửa component.

### Màu

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--color-brand` | `#08756e` | Hành động chính, focus, active |
| `--color-brand-pressed` | `#075f59` | Hover/pressed của brand |
| `--color-brand-tint` | `#e1f3ef` | Nền nhấn nhẹ |
| `--color-brand-selected` | `#c9eae4` | Mục đang chọn |
| `--color-page` | `#f3f6f7` | Nền trang |
| `--color-surface` | `#ffffff` | Card, bảng, dialog |
| `--color-soft` | `#f6f9fa` | Nền phụ, header bảng |
| `--color-hover` | `#eaf1f3` | Hover dòng/mục |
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
| `--color-cal-weekend` / `--color-cal-holiday` / `--color-cal-holiday-border` | `#e9f0f3` / `#fdecec` / `#e5a0a0` | Lịch |
| `--color-cover-1` / `--color-cover-2` / `--color-cover-3` | `#ceedeb` / `#fbf8e9` / `#f5e9cc` | Nền trang đăng nhập |
| `--color-nav` / `--color-nav-hover` / `--color-nav-active` | `#102532` / `#1b3946` / `#24515b` | Sidebar |
| `--color-nav-text` / `--color-mint` | `#c0d4da` / `#76dfcf` | Chữ sidebar, điểm nhấn thương hiệu |

Không hardcode mã màu trong component; dùng token hoặc lớp Tailwind sinh từ token.

### Chữ, khoảng cách, bo góc

- Font: **Inter** tự host trong bundle; fallback `Segoe UI, Arial, sans-serif`. Không gọi Google Fonts.
- Thang chữ: 12 / 13 / 14 / 16 / 18 / 20 / 24 / 30 px; body mặc định 14 px, tiêu đề trang 24 px.
- Đơn vị khoảng cách: 4 px; padding trang desktop 24 px, mobile 16 px; gap giữa các khối 16/24 px.
- Radius control 8 px, panel 12 px.
- Shadow panel: `0 8px 28px rgb(24 45 59 / 0.08)`.
- Motion: 150 ms cho hover/focus, 220 ms cho mở panel/drawer; tôn trọng `prefers-reduced-motion: reduce`.

## 4. Layout

### Kích thước

| Vùng | Desktop (≥ 1024 px) | Mobile/tablet (< 1024 px) |
|---|---|---|
| Sidebar | 260 px; thu gọn còn 72 px | Drawer `Sheet`, mở bằng nút topbar |
| Topbar | Cao 56 px | Cao 56 px |
| Nội dung | Tối đa 1440 px; trang lịch/hàng đợi tối đa 1600 px; padding 24 px | Rộng 100%; padding 16 px |
| Footer | Một dòng cao 32 px trong AppShell | Một dòng gọn, không cố định |

Breakpoint kiểm tra thủ công bắt buộc: **360 px, 768 px, 1440 px**.

### AppShell

Thứ tự trong DOM:

1. Skip link “Bỏ qua điều hướng” tới nội dung chính.
2. Sidebar desktop hoặc `Sheet` mobile.
3. Cột phải: `AppHeader`, `<main id="main-content">`, `AppFooter`.

**Sidebar:**

- Brand Aether ở đầu; nút thu gọn/mở rộng ở chân sidebar.
- Nhóm mục chỉ gồm route đã tồn tại và người dùng có quyền:
  - **Công việc:** Tổng quan, Yêu cầu QA, Lịch QA.
  - **Tổ chức:** Dự án, Thành viên, Quản trị.
  - **Phát triển:** Debug (chỉ khi bản build cho phép).
- Mục không đủ quyền hoặc chưa có tính năng thì **không hiện**, không hiện mục “Sắp có” bị vô hiệu.
- Active state có nền `nav-active`, chữ sáng, vạch nhấn mint; không chỉ dựa vào màu.
- Không đặt `ProjectSwitcher` toàn cục trong sidebar.

**Topbar:**

- Nút menu ở mobile.
- Vùng vị trí hiện tại: breadcrumb/tên route ngắn, không lặp lại tiêu đề lớn của trang.
- Bên phải: badge môi trường `DEV` (hoặc `STAGING` nếu có) khi không phải production; `UserMenu` (avatar chữ cái, tên, email, đăng xuất).
- Không dựng ô tìm kiếm toàn cục giả ở Phase 1. Command palette chỉ làm khi có dữ liệu yêu cầu/dự án thật.

**Footer:** một dòng `Aether · v{version} · {môi trường} · Nội bộ`; không lặp lại trong từng trang.

### Ngữ cảnh dự án

- Dự án luôn nằm trên URL: `/projects/:projectId/...`.
- Trong trang dự án có header dự án gồm tên, mã, trạng thái, tab hiện có và nút chuyển dự án nếu người dùng có từ 2 dự án trở lên. Chuyển dự án giữ tab hiện tại nếu tab đó tồn tại ở dự án mới.
- `/requests` và `/schedule` có bộ lọc dự án mặc định **Tất cả dự án**; giá trị lọc nằm trên URL.
- Form tạo yêu cầu có trường **Dự án** bắt buộc. Mở từ trong dự án thì chọn sẵn; mở từ ngoài thì chọn sẵn nếu người dùng chỉ có một dự án được tạo yêu cầu, còn lại phải chọn rõ.

## 5. Trang đăng nhập

- Desktop hai cột: trái là khối thương hiệu Aether với nền cảnh sáng từ token `cover-*`, lockup và một câu mô tả ngắn; phải là card đăng nhập đặt giữa.
- Card gồm tiêu đề “Đăng nhập Aether”, nút chính **“Đăng nhập bằng Google”**, ghi chú “Tài khoản do Admin cấp trước”. Không có headline quảng bá, không chip vai trò, không form email/password.
- Mobile: lockup Aether gọn phía trên, card bên dưới.
- Khi `?error=CODE`, hiển thị thông báo tiếng Việt theo mã lỗi trong [đặc tả auth](auth-and-sessions.md); không hiển thị mã kỹ thuật trần cho người dùng cuối.
- Dev login chỉ hiện trong khối riêng có nhãn “Công cụ phát triển” khi server cho phép; production không render khối này.

## 6. Component Phase 1

### Primitives (`components/ui`, shadcn/ui trên Radix)

Button, Input, Textarea, Label, Select, Checkbox, RadioGroup, Switch, Card, Badge, Avatar, Separator, Skeleton, Table, Tabs, Tooltip, Breadcrumb, Pagination, Dialog, AlertDialog, DropdownMenu, Sheet, Popover, Toast/Sonner.

Quy ước:

- Dùng shadcn CLI/nguồn chính thức, giữ Radix làm nền; không thay bằng bản viết tay.
- Mỗi primitive có đủ default/hover/focus-visible/disabled/loading (nếu áp dụng) và nhãn accessibility.
- Biến thể nguy hiểm dùng token danger; không dùng đỏ cho hành động an toàn.

### Patterns (`components/patterns`)

| Pattern | Trách nhiệm |
|---|---|
| `PageHeader` | Tiêu đề, mô tả ngắn, breadcrumb/actions |
| `FilterBar` | Bố cục bộ lọc + reset; giá trị do page/URL sở hữu |
| `SearchInput` | Icon, nút xoá, trạng thái loading, phím tắt hiển thị nếu có |
| `DataTable` | TanStack Table; sắp xếp, phân trang, toolbar, loading/empty/error, hành động dòng |
| `FormField` | Label, hint, lỗi nối `aria-describedby`, dấu bắt buộc |
| `EmptyState` | Icon, tiêu đề, mô tả, hành động gợi ý |
| `ErrorState` | Thông điệp theo lỗi, nút thử lại |
| `ConfirmDialog` | Xác nhận an toàn/nguy hiểm, mô tả hậu quả |
| `DetailDrawer` | Xem chi tiết bên phải trên desktop, toàn màn hình trên mobile |
| `StatusBadge` | Map trạng thái nghiệp vụ sang màu + nhãn tiếng Việt |

`DataTable` dùng `@tanstack/react-table`; API pattern nhận `columns`, `data`, `loading`, `error`, `empty`, `pagination`, `onPaginationChange`, `sorting`, `onSortingChange`.

### Layout

`AppShell`, `AppSidebar`, `AppHeader`, `AppFooter`, `ProjectHeader`, `AuthLayout`.

## 7. Route và menu Phase 1

Route được khai báo bằng metadata: `path`, `title`, `icon`, `capability`, `scope`, `navGroup`, `component`. Menu sinh từ metadata và quyền hiệu lực; không viết mảng menu riêng trong layout.

Phase 1 chỉ đăng ký:

| Route | Nội dung Phase 1 | Điều kiện |
|---|---|---|
| `/login` | Trang đăng nhập | Không cần phiên |
| `/` | Home placeholder bằng `EmptyState`, chưa có số liệu | Đã đăng nhập |
| `/forbidden` | Trang không đủ quyền | Đã đăng nhập |
| `/debug/ui-kit` | Thư viện component | Chỉ bản build dev/test có cờ debug |

Các route nghiệp vụ khác được đăng ký khi tới Phase 2–5. Deep link tới route chưa tồn tại trả trang 404; không tạo route giả.

## 8. Trạng thái và lỗi

- Mọi màn hình dữ liệu có bốn trạng thái: loading (skeleton), rỗng, lỗi (có thử lại), nội dung.
- Nút/control bị cấm quyền hoặc không hợp lệ theo trạng thái phải disable kèm giải thích ngắn; API vẫn là lớp quyết định cuối.
- Lỗi form hiển thị cạnh trường; lỗi API hiển thị toast/inline theo `message` đã localize từ server; không hiển thị stack trace.
- Không toast cho lỗi validation từng trường.

## 9. Accessibility và responsive

- Skip link, landmark `nav`/`main`/`footer`, thứ tự heading đúng.
- Focus visible 2 px màu brand, offset 2 px; không xoá outline nếu không có thay thế tương đương.
- Control có label; icon-only có `aria-label`; trạng thái lỗi nối bằng `aria-describedby`.
- Radix đảm nhiệm focus trap/escape cho Dialog, Sheet, DropdownMenu; kiểm tra thủ công bằng bàn phím.
- Bảng rộng cuộn ngang có wrapper; mobile chuyển dữ liệu phức tạp sang danh sách thẻ khi cần.
- Không phụ thuộc màu đơn thuần để phân biệt trạng thái.
- Kiểm tra thủ công ở 360 px, 768 px, 1440 px và zoom 200%; không yêu cầu axe tự động.

## 10. Checklist nghiệm thu Phase 1D

- [ ] Token Aether nằm một nơi, không hardcode màu trong component.
- [ ] shadcn/Radix thật được dùng cho toàn bộ primitive Phase 1.
- [ ] Login page và AppShell dùng được ở 360/768/1440 px.
- [ ] Sidebar thu gọn/mở rộng; mobile dùng drawer; active state rõ.
- [ ] Menu sinh từ metadata, chỉ hiện mục có quyền và có thật; không có mục “Sắp có”.
- [ ] Truy cập route không đủ quyền thấy trang giải thích; 404 đúng.
- [ ] Bàn phím đi được skip link → sidebar → topbar → nội dung; focus không bị mất.
- [ ] Không có `ProjectSwitcher` toàn cục; dự án nằm trên URL/form.
- [ ] `/debug/ui-kit` chỉ xuất hiện ngoài production.
