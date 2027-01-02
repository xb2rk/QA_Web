# Architecture Decision Records

Các quyết định dưới đây đã được chốt cho MVP. Thay đổi một ADR cần một ADR mới thay thế, kèm lý do và ảnh hưởng tới SAD, roadmap, test.

| ADR | Quyết định | Trạng thái |
|---|---|---|
| ADR-001 | Viết lại toàn bộ, schema mới, không tương thích bản cũ | Accepted |
| ADR-002 | Modular monolith: `apps/web` + `apps/api` | Accepted |
| ADR-003 | Một workspace nội bộ, không đa tenant | Accepted |
| ADR-004 | Google OIDC phía server và session cookie | Accepted |
| ADR-005 | RBAC + phạm vi + capability trung tâm | Accepted |
| ADR-006 | Hàng đợi Server xếp tự động, có xem trước và điều chỉnh | Accepted |
| ADR-007 | Domain thuần, không framework nghiệp vụ chung | Accepted |
| ADR-008 | Không có `packages/shared`; package theo trách nhiệm | Accepted |
| ADR-009 | `.env` chỉ cho cấu hình triển khai và secret | Accepted |
| ADR-010 | Debug chỉ tồn tại ngoài production | Accepted |
| ADR-011 | Phiên QA chưa có capacity/giờ làm việc trong MVP | Accepted |
| ADR-012 | API phục vụ luôn SPA đã build | Accepted |

---

## ADR-001 — Viết lại toàn bộ, schema mới

**Bối cảnh:** QA Web cũ tích luỹ nhiều lớp tương thích, adapter SQL, route và CSS không còn phù hợp.

**Quyết định:** Xây mới hoàn toàn route, API, schema, UI. Không đọc/ghi schema cũ, không giữ route cũ, không nhập dữ liệu nghiệp vụ.

**Hệ quả:**

- Được tự do thiết kế mô hình dữ liệu và quyền sạch.
- Phải nhập lại dữ liệu cấu hình tối thiểu trước go-live.
- Không có đường quay lại bản cũ bằng dữ liệu; bản cũ chỉ giữ làm tham chiếu.

## ADR-002 — Modular monolith

**Quyết định:** Chỉ có `apps/web` và `apps/api` trong MVP; API phục vụ SPA. Chưa có worker, message queue hay Redis.

**Hệ quả:**

- Một đơn vị triển khai, một pipeline, một database.
- Khi cần xử lý nền hoặc tích hợp ngoài, thêm `apps/worker` dùng chung package.
- Không gọi dịch vụ ngoài trong transaction.

## ADR-003 — Một workspace

**Quyết định:** Bỏ khái niệm tenant. Mọi dự án, người dùng và cấu hình thuộc một workspace.

**Hệ quả:**

- Giảm điều kiện lặp lại trong schema, truy vấn và quyền.
- Nếu sau này cần nhiều workspace, đó là dự án mở rộng lớn phải thiết kế lại khóa và phạm vi.

## ADR-004 — OIDC server-side và cookie session

**Quyết định:** API thực hiện Authorization Code + PKCE với Google, lưu session hash trong DB, đặt cookie `HttpOnly`, `Secure`, `SameSite=Lax`.

**Hệ quả:**

- Trình duyệt không giữ access token/ID token.
- Reload không mất phiên; thu hồi session có hiệu lực ngay.
- Web và API phải cùng origin.

## ADR-005 — RBAC + phạm vi + capability

**Quyết định:** Quyền là `resource:action`; vai trò hệ thống và vai trò dự án là các gói quyền; `schedule:read` là quyền bổ sung theo dự án.

**Hệ quả:**

- Mọi route/service dùng policy chung.
- Danh sách phải lọc phạm vi trong SQL trước khi đếm/phân trang.
- Chức danh Dev/PM/GD/PIC không được dùng làm điều kiện phân quyền.

## ADR-006 — Hàng đợi Server xếp tự động có xem trước

**Quyết định:** Một scheduler thuần xếp hai làn theo thứ tự; QA đổi thứ tự bằng xem trước rồi xác nhận; phiên bản hàng đợi chống ghi đè. Chính sách v1 đã được xác nhận ngày 2026-12-31: `Asia/Ho_Chi_Minh`, 09:00–24:00, 2 làn, nghỉ 15 phút, D+0..D+2, Test 360 phút, Draft 30–360 phút bước 30.

**Hệ quả:**

- Hành vi xếp lịch kiểm thử được không cần DB/UI.
- Không dùng AI/trình giải tối ưu phức tạp.
- Lượt đang chạy là điểm neo không thể di chuyển.
- Chính sách v1 là hằng số có kiểm thử, chưa chỉnh trên UI.

## ADR-007 — Domain thuần, không framework nghiệp vụ

**Quyết định:** Quy tắc request, lịch QA, hàng đợi Server nằm trong package domain thuần; API điều phối và lưu trữ.

**Hệ quả:**

- Domain không đọc giờ hệ thống; luôn nhận `now`.
- Test nhanh, không cần dựng DB.
- Không che giấu logic trong repository hay stored procedure.

## ADR-008 — Không có `packages/shared`

**Quyết định:** Dùng các package theo trách nhiệm: `contracts`, `domain`, `access`, `db`, `config`. Không tạo `shared`, `common`, `utils`.

**Hệ quả:**

- Mọi thứ dùng chung phải có lý do và vị trí rõ ràng.
- UI dùng chung nằm trong `apps/web/src/components`.
- Kiểm tra phụ thuộc bằng `scripts/check-boundaries.mjs` trong CI.

## ADR-009 — `.env` chỉ cho triển khai và secret

**Quyết định:** `.env` chứa biến triển khai và bí mật; dữ liệu nghiệp vụ nằm trong DB/UI quản trị; hằng số sản phẩm nằm trong code có test.

**Hệ quả:**

- Không cần deploy lại để đổi dự án, thành viên, link.
- Không có secret trong bundle web.
- Mọi biến bắt buộc được validate lúc khởi động.

## ADR-010 — Debug ngoài production

**Quyết định:** Debug bị tắt bằng cờ build và cờ server; production không có route/API debug.

**Hệ quả:**

- Không thể dùng dữ liệu giả để thao tác trên dữ liệu thật.
- QA có thể tự xem persona/quyền trên môi trường dev/test.
- Cần test khẳng định production trả 404 cho debug.

## ADR-011 — Phiên QA chưa có capacity/giờ làm việc

**Quyết định:** MVP chỉ chặn trùng lịch theo người, bước 15 phút, 15 phút–8 giờ, không vượt ngày địa phương. Chưa có capacity theo giờ làm việc hoặc tối ưu phân bổ.

**Hệ quả:**

- Lịch QA đơn giản, dễ hiểu và kiểm thử.
- Khi thêm capacity, tạo policy riêng và migration, không sửa ý nghĩa dữ liệu cũ.

## ADR-012 — API phục vụ SPA

**Quyết định:** Build web thành tệp tĩnh và để Fastify phục vụ tại `/`; API dưới `/api`.

**Hệ quả:**

- Cùng origin nên cookie và CSP đơn giản.
- Không có CORS cho web chính thức.
- Có thể tách CDN/reverse proxy sau mà không đổi API.
