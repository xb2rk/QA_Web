# Thiết kế Phase 2 — Dự án, thành viên, quản trị

- **Ngày:** 2027-01-01
- **Trạng thái:** Bản thảo chờ duyệt
- **Liên quan:** [Roadmap Phase 2](../../roadmap.md), [Ma trận quyền](../../product/access-matrix.md), [Bản đồ sản phẩm](../../product/domain-map.md), [SAD](../../architecture/sad.md), [Đặc tả kỹ thuật Phase 2](../../specs/phase-2-technical-plan.md), [Kế hoạch kỹ thuật Phase 1](../../specs/phase-1-technical-plan.md)

## 1. Intent và lý do

Phase 1 đã dựng xong khung (monorepo, auth, access engine, contract/OpenAPI, web shell) nhưng chưa có nghiệp vụ. Phase 2 là phase đầu tiên chạm vào dữ liệu được phân quyền theo dự án: dự án, link, thành viên, quyền bổ sung `schedule:read`, quản trị tài khoản và audit. Mọi phase sau (yêu cầu, lịch, hàng đợi) đều đứng trên dữ liệu và cơ chế phân quyền của Phase 2, nên đây là lúc chốt kiến trúc đích một lần rồi triển khai theo từng increment thay-thế được.

QA_Web (bản gốc) chỉ là nguồn tham khảo hành vi và thương hiệu; không port mã. Các nợ điển hình của bản gốc — `App.tsx` ôm điều hướng hash tự chế + project lưu ở `sessionStorage`, trang đơn file 700+ dòng kèm CSS cục bộ, route API chứa cả nghiệp vụ lẫn truy vấn, 28 migration SQL viết tay — đã được V2 thay bằng representation đúng và khóa bằng test. Phase 2 không thay khung lần nữa.

## 2. Goals, non-goals, anti-goals

**Goals**

- Đạt toàn bộ story P2-01..P2-08 và exit gate Phase 2 (S-01..S-03, S-06..S-10, S-15..S-17 ở API trên MySQL thật).
- Chốt các seam mà Phase 3–5 sẽ dùng lại: transaction + audit trong transaction, actor loading theo membership, guard route theo dự án, pattern bảng/lọc/phân trang, quy ước list contract.
- Đóng các điểm yếu đã biết của Phase 1 trước khi chúng bị nhân rộng (boundary script mù alias, `server.ts` phình, thiếu security headers).

**Non-goals**

- Luồng xin gia nhập dự án / tự yêu cầu cấp tài khoản (xem quyết định D2) — ghi backlog sau MVP, kiến trúc không cản trở việc thêm sau.
- Màn hình lịch của dự án (Phase 4) và tab Yêu cầu có dữ liệu thật (Phase 3). Phase 2 chỉ tạo dữ liệu quyền `schedule:read` và khung tab.
- Cấu hình hệ thống trên giao diện (`settings:manage`) — chính sách MVP là hằng số có test.

**Anti-goals**

- Không có đường ghi dữ liệu nào bỏ qua `can()` hoặc tự suy diễn quyền từ tên vai trò.
- Không xóa cứng dữ liệu nghiệp vụ; dự án lưu trữ và thành viên gỡ đều bằng trạng thái.
- Không tạo package `shared`/`utils`, không deep import xuyên feature/module.
- Không sống song song hai đường cũ/mới: seam thay thế xong phải xóa seam cũ trong cùng increment.

## 3. Các cách triển khai đã xét

### Cách A — Kiến trúc đích cố định, triển khai theo increment thay seam (được chọn)

Chốt đích trước (module, bảng, endpoint, route, pattern), rồi đi từng increment: test ở biên mới fail trước → thay seam → xóa đường cũ → cổng `pnpm check` + `pnpm build` + OpenAPI drift + integration MySQL thật. Mỗi increment dừng lại để xem trước như tiền lệ Phase 1.

Ưu: pattern và cơ chế quyền được làm đúng một lần; Phase 3–5 kế thừa không phải sửa lại nền. Nhược: increment đầu (nền) chưa có màn hình thấy được — chấp nhận được vì nó nhỏ và là điều kiện của mọi thứ sau.

### Cách B — Big-bang rewrite toàn bộ V2 lần nữa (bị loại)

Viết lại khung Phase 1 theo “thiết kế tốt nhất mới”. Bị loại vì khung hiện tại không phải nguyên nhân của vấn đề: các representation lõi (contracts trước, access thuần, file-based routes, module API) đã đúng và được 84 test + CI khóa. Rewrite sẽ trả lại toàn bộ chi phí Phase 1 để thu về một khung tương đương, đồng thời mất hành vi đã kiểm chứng.

### Cách C — Đi thẳng P2-01..P2-08, refactor inline khi gặp (bị loại)

Làm nghiệp vụ theo thứ tự roadmap và vá nền tại chỗ. Bị loại vì nền (transaction, guard theo dự án, DataTable) sẽ bị làm lại ở mỗi story, và các quyết định khó sửa (sở hữu bảng, caller của audit) bị chốt ngầm bởi story đầu tiên chạm vào.

## 4. Quyết định về routing frontend khi một feature có nhiều routes

Hai phương án đã so sánh:

**Phương án đang dùng (TanStack file-based, thư mục = URL):**

```text
routes/_app/projects/index.tsx            → /projects
routes/_app/projects/$projectId.tsx       → layout dự án (header + tab, <Outlet/>)
routes/_app/projects/$projectId/index.tsx → tab Tổng quan
routes/_app/projects/$projectId/team.tsx  → tab Thành viên
features/projects/                        → toàn bộ page/component của feature
```

**Phương án folder theo feature (`routeA/index.tsx`, `routeA/:id.tsx`, `layout.tsx`):** cú pháp `:id` và `layout.tsx` là quy ước của React Router/Next.js, không phải TanStack; nếu áp dụng nguyên xi sẽ mất route tree sinh tự động, type-safe params/links/search và `beforeLoad`. Nếu dịch sang cú pháp TanStack (`$id.tsx`, file layout đặt tên theo segment) thì nó thực chất là cùng một mô hình, chỉ khác cách nhóm file.

**Chốt phương án đang dùng, với quy ước:**

- Thư mục trong `routes/` phản ánh **URL hierarchy**, không phản ánh cây feature. Feature đã được nhóm ở `features/`; tạo thêm cây thứ hai giống hệt trong `routes/` chỉ gây lệch hai chiều.
- Layout lồng nhau là lợi thế chính: `_app.tsx` (AppShell + guard đăng nhập một lần), `$projectId.tsx` (ProjectHeader + tabs dùng chung, tải chi tiết dự án một lần trong layout, các tab con không tải lại), `admin.tsx` (tabs Quản trị). Phương án folder phẳng `routeA/{index,:id}` không có layout cho cặp list/detail nên header và dữ liệu dự án bị lặp ở từng trang.
- Một feature nhiều routes: mỗi URL là một file route mỏng (metadata, guard, `validateSearch`, lazy component) trỏ tới page tương ứng đã export qua `index.ts` của feature. Component dùng chung trong feature nằm trong thư mục feature, không export xuyên feature.
- Route có tham số luôn đặt `showInNav: false`; `buildMenuSections` thêm bộ lọc an toàn loại path chứa `$` để menu không bao giờ sinh link lỗi.

## 5. Ba điểm backend và cách xử lý trước Phase 2

Ba điểm này được đưa thành **Increment 0 — hardening trước Phase 2** trong đặc tả kỹ thuật, làm như refactor thuần thay đổi không hành vi (ngoài headers):

1. **`server.ts` (209 dòng) ôm composition + OpenAPI + static SPA.** Tách thành hàm đăng ký OpenAPI (đặt cạnh `openapi.ts` hiện có), đăng ký module (`registerApiModules`), và fallback SPA tĩnh — `buildServer` chỉ còn điều phối, giữ nguyên chữ ký công khai để test cũ chạy không đổi. Cổng parity: OpenAPI sinh lại phải không khác bản đã commit, toàn bộ test cũ xanh không sửa.
2. **`IdentityService` 414 dòng.** Không tách trước: file này cohesive theo một aggregate (vòng đời phiên), và chưa có consumer thứ hai. Tách sạch auth/session khi chưa có nhu cầu chỉ tạo churn. Thay vào đó, khi tạo `users.ts` ở Phase 2C sẽ trích đúng phần dùng chung (`revokeAllSessionsForUser` ở repository, hàm map user, `createProvisionedUser` mở rộng sang executor) — chia tách có consumer thật, kèm ngưỡng xem xét tách tiếp nếu file vượt ~500 dòng hoặc xuất hiện consumer thứ ba.
3. **Thiếu security headers** (bản gốc có `@fastify/helmet`, V2 chưa có). Thêm `@fastify/helmet` ở Increment 0 với CSP cấu hình cho SPA cùng origin + API JSON, kiểm chứng bằng test header và chạy thử bản production được API phục vụ.

## 6. Các quyết định đã chốt cho Phase 2

| Mã | Quyết định | Lý do |
|---|---|---|
| D1 | Mã dự án: hệ thống tự điền từ tên (bỏ dấu, chữ đầu các từ, thêm hậu tố số khi trùng), Admin sửa được trước khi lưu, khóa cứng sau khi tạo; server là nguồn sự thật khi mã bị bỏ trống | Chống trùng/trống/ký tự lạ thay vì phụ thuộc nhập tay, giữ quyền quyết định cho Admin |
| D2 | Giữ nguyên cơ chế hiện tại: chỉ tài khoản đã provision mới đăng nhập Google được; chưa có nút xin gia nhập. Đưa vào backlog sau MVP cùng self-service access (roadmap §14) | Luồng tự xin phải cho xem danh sách dự án (lộ dữ liệu ngược P2-08), phát sinh hàng đợi duyệt và bề mặt giả mạo; Phase 2 không có thông báo hỗ trợ |
| D3 | Danh bạ `/members` hiển thị tối giản; hành động quản trị tài khoản nằm ở `/admin/users` (Admin), QA chỉ xem. Không liệt kê dự án của người khác ngoài Admin/QA hoặc dự án chung | Đúng ma trận: `user:manage` là Admin-only, `member:read` của QA là quyền đọc |
| D4 | `projects` có `revision` cho sửa thông tin đa người sửa; memberships dùng khóa dòng project trong transaction thay vì revision | Chặn race “xóa quản lý cuối” bằng serialize tại project, đơn giản và đúng ngữ nghĩa |
| D5 | Dự án archived vẫn xuất hiện trong `/me` kèm `status`; đọc được, mọi ghi bị chặn 409 | Cần restore và hiển thị trạng thái chỉ-đọc; loại khỏi `/me` sẽ mất đường quay lại bằng UI |
| D6 | Module `projects` sở hữu cả 4 bảng (gồm members/grants); module `admin` chỉ đọc audit; ghi `users` thuộc `identity`. Đọc chéo: `queries.ts` của module khác được JOIN đọc bảng của module sở hữu, cấm ghi xuyên bảng | Giải quyết mâu thuẫn SAD 6.1/8.2 theo hướng ít module biên nhất mà vẫn một chủ sở hữu cho mỗi bảng |
| D7 | Web được import `@aether/domain` cho hàm thuần dùng chung duy nhất là sinh mã dự án (cùng thuật toán phía server) | Một nguồn thuật toán, tránh hai bản sao lệch nhau; `domain` thuần không kéo DB/HTTP vào bundle ngoài mã hàm |
| D8 | Thêm tài khoản vào dự án bằng **email** (quản lý dự án nhập email công ty) | Quản lý dự án không cần quyền duyệt danh bạ toàn workspace; API tự tìm tài khoản đang hoạt động |

## 7. Rủi ro chính

- **Guard theo dự án là điểm dễ sai nhất:** `me.permissions` là hợp nhất toàn workspace nên không dùng để kết luận quyền trong một dự án cụ thể được; đặc tả yêu cầu kiểm tra `me.projects[].permissions` kèm bypass toàn cục cho `qa`/`admin`, và API luôn là lớp quyết định cuối (404 ngoài phạm vi, 403 thiếu quyền).
- **Race khi hạ quyền:** hai Admin cùng tự hạ quyền lẫn nhau, hoặc hai quản lý cùng gỡ quản lý còn lại — xử lý bằng khóa dòng trong transaction (khóa tập hợp Admin đang hoạt động; khóa dòng project) và có test đồng thời bắt buộc.
- **Integration test bị skip ở local nếu thiếu `TEST_DATABASE_URL`** — gate thật là CI; bản ghi nghiệm thu phải nói rõ đã chạy ở đâu.

## 8. Bước tiếp theo

Tài liệu này được duyệt xong thì triển khai theo đúng thứ tự increment trong [Đặc tả kỹ thuật Phase 2](../../specs/phase-2-technical-plan.md): Increment 0 (hardening) → 2A (nền) → 2B (dữ liệu + `/me`) → 2C (API dự án) → 2D (API quản trị) → 2E (web). Sai lệch khỏi kế hoạch phải sửa tài liệu trước khi sửa mã.
