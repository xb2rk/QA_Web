# Ma trận quyền MVP

- **Phiên bản:** 1.0
- **Phạm vi:** MVP QA Web V2 (một workspace nội bộ)
- **Trạng thái:** Chốt cho triển khai MVP

## 1. Mô hình

Quyền được quyết định bởi ba thành phần:

1. **Vai trò hệ thống** — gắn với tài khoản trong toàn workspace.
2. **Vai trò dự án** — gắn với tài khoản trong từng dự án.
3. **Quyền bổ sung theo dự án** — `schedule:read` nằm sẵn trong mọi gói vai trò dự án; cơ chế grant thủ công theo thành viên được giữ tương thích nhưng không còn dùng trên giao diện.

Chức danh như Dev, GD, PM, PIC **không phải vai trò phân quyền**. Một người có chức danh PM chỉ có quyền quản lý dự án khi được gán vai trò dự án tương ứng.

Mỗi capability có dạng `resource:action` và được kiểm tra trong một phạm vi:

- `global`: toàn workspace.
- `project`: một dự án cụ thể.
- `own`: bản ghi do chính người dùng sở hữu, trong phạm vi dự án được phép.

### Vai trò hệ thống

| Vai trò | Mục đích |
|---|---|
| `admin` | Quản trị toàn bộ hệ thống và nghiệp vụ |
| `qa` | Làm việc với mọi yêu cầu QA và lịch QA trên toàn workspace |
| `member` | Người dùng thông thường; quyền nghiệp vụ đến từ vai trò dự án |

### Vai trò dự án

| Vai trò | Mục đích |
|---|---|
| `manager` | Quản lý thông tin dự án, link, thành viên và công việc trong dự án |
| `member` | Xem dự án, xem và tạo yêu cầu |
| `viewer` | Chỉ xem dự án và yêu cầu |

### Quyền bổ sung

- `schedule:read`: cho phép xem lịch của một dự án cụ thể. Mọi vai trò dự án (`manager`/`member`/`viewer`) đều có sẵn quyền này trong gói quyền của mình — ai trong dự án cũng xem được lịch của dự án đó.
- Grant thủ công `schedule:read` theo thành viên (API cũ) vẫn được tôn trọng khi tồn tại nhưng không còn là cách cấp chính; giao diện không còn mục cấp/thu hồi riêng.
- Admin và QA đã có `schedule:read` toàn workspace, không cần là thành viên dự án.

---

## 2. Ma trận capability

Ký hiệu:

- **Tất cả**: toàn workspace.
- **Dự án**: chỉ trong phạm vi dự án được phép.
- **Có điều kiện**: xem cột điều kiện bên dưới.
- `—`: không có quyền.

| Capability | Phạm vi | Admin | QA | Quản lý dự án | Thành viên | Chỉ xem |
|---|---|---|---|---|---|---|
| `project:read` | Dự án / tất cả | Tất cả | Tất cả | Dự án phụ trách | Dự án tham gia | Dự án tham gia |
| `project:create` | Global | Có | — | — | — | — |
| `project:update` | Dự án | Tất cả | — | Dự án phụ trách | — | — |
| `project:link:manage` | Dự án | Tất cả | — | Dự án phụ trách | — | — |
| `project:member:manage` | Dự án | Tất cả | — | Dự án phụ trách | — | — |
| `project:archive` | Global | Có | — | — | — | — |
| `request:read` | Global hoặc dự án | Tất cả | Tất cả | Dự án tham gia | Dự án tham gia | Dự án tham gia |
| `request:create` | Dự án | Tất cả | Tất cả | Dự án tham gia | Dự án tham gia | — |
| `request:update` | Bản ghi | Tất cả | Tất cả | Dự án tham gia | Chỉ yêu cầu của mình khi `submitted` | — |
| `request:cancel` | Bản ghi | Tất cả | Tất cả | Dự án tham gia | Chỉ yêu cầu của mình khi `submitted` | — |
| `request:accept` | Bản ghi | Có | Có | — | — | — |
| `schedule:read` | Dự án / tất cả | Tất cả | Tất cả | Dự án tham gia | Dự án tham gia | Dự án tham gia |
| `schedule:manage` | Dự án / tất cả | Tất cả | Tất cả | — | — | — |
| `server_queue:read` | Global | Có | Có | — | — | — |
| `server_queue:manage` | Global | Có | Có | — | — | — |
| `member:read` | Global | Có | Có | Có | Có | Có |
| `user:manage` | Global | Có | — | — | — | — |
| `audit:read` | Global | Có | — | — | — | — |
| `settings:manage` | Global | Có | — | — | — | — |

### Ghi chú theo capability

- `request:read`: QA và Admin có quyền toàn cục nên thấy mọi yêu cầu và được lọc theo dự án. Quản lý dự án, thành viên và người chỉ xem chỉ có quyền theo dự án; họ không thấy menu yêu cầu toàn cục.
- `request:update` / `request:cancel` với thành viên chỉ áp dụng cho yêu cầu do chính họ tạo và đang ở trạng thái `submitted`.
- `request:cancel` không áp dụng khi yêu cầu đang có lượt Server chạy (`in_progress`) hoặc đã có phiên QA hoàn tất.
- `project:member:manage` của quản lý dự án bị giới hạn bởi các quy tắc ở mục 3.
- `schedule:read` theo dự án chỉ cho đọc. Quyền xem lịch không bao gồm quyền xem thứ tự hàng đợi Server (`server_queue:read`).
- `server_queue:read` cho phép thấy số thứ tự, làn và toàn bộ hàng đợi. Người chỉ có `schedule:read` chỉ thấy khung giờ và tên yêu cầu/dự án trong lịch.
- `settings:manage` áp dụng cho cấu hình hệ thống của MVP. Chính sách hàng đợi Server là hằng số có kiểm thử trong phiên bản này, chưa mở chỉnh sửa trên giao diện.

### Quyền mặc định của tài khoản

- Tài khoản mới được Admin tạo trước theo email công ty, vai trò hệ thống mặc định là `member`.
- Tài khoản chưa được thêm vào dự án nào vẫn đăng nhập được, thấy Home ở trạng thái hướng dẫn và danh bạ thành viên; không thấy dữ liệu dự án.
- QA và Admin không cần là thành viên dự án để xem yêu cầu/lịch. Nếu được gán thêm vai trò dự án, họ có thêm quyền tương ứng của vai trò đó.

---

## 3. Quy tắc nghiệp vụ đi kèm

### Thành viên và dự án

- Chỉ Admin được tạo, lưu trữ và khôi phục dự án.
- Dự án đã lưu trữ ở chế độ chỉ đọc; không nhận yêu cầu, lịch hoặc thay đổi thành viên mới cho đến khi được khôi phục.
- Không xóa cứng dự án, yêu cầu, phiên, lượt chạy hoặc audit trong MVP.
- Quản lý dự án được thêm tài khoản **đang hoạt động** vào dự án của mình với vai trò `manager`, `member` hoặc `viewer`.
- Quản lý dự án được đổi vai trò dự án và phân công PIC/QA cho thành viên dự án của mình (một dialog chỉnh sửa thành viên duy nhất).
- Quản lý dự án không được:
  - thay đổi vai trò hệ thống;
  - thêm tài khoản bị khóa hoặc chưa được provision;
  - thêm người ngoài workspace;
  - xóa hoặc hạ vai trò quản lý cuối cùng của dự án.
- Admin có toàn bộ các quyền trên, không bị giới hạn bởi quy tắc “quản lý cuối cùng”, nhưng phải giữ ít nhất một tài khoản Admin đang hoạt động trong workspace.

### Phân công theo dự án (không phải quyền)

- Mỗi dự án có tối đa một **PIC** (người phụ trách chính của dự án) và tối đa một **QA chính**, một **QA phụ**. Đây là phân công trách nhiệm, không tự cấp thêm capability nào; quyền vẫn do vai trò hệ thống/dự án quyết định.
- PIC và QA chính/phụ phải là thành viên đang hoạt động của dự án với vai trò `manager` hoặc `member` (không gán cho `viewer`); gán/tháo phân công thuộc quyền quản lý dự án (`project:update`).
- Gỡ thành viên, hạ vai trò xuống `viewer`, hoặc khóa tài khoản khi người đó đang giữ PIC/QA: hệ thống thực hiện ngay và tự để trống các vị trí phân công liên quan trong cùng transaction (ghi audit kèm danh sách vị trí đã trống). Không bắt buộc tìm người thay thế cùng lúc — quản lý dự án gán lại sau. Các chốt còn lại giữ nguyên: không gỡ/hạ quản lý cuối cùng nếu người thao tác không phải Admin (S-10).
- Chức danh nghề nghiệp (DEV, GD, PM, OPS...) là nhãn hiển thị, không phải vai trò phân quyền.

### Yêu cầu cấp tài khoản

- Email Google thuộc miền công ty đã xác minh nhưng chưa được provision sẽ tạo yêu cầu truy cập ở trạng thái `pending` thay vì bị từ chối thẳng; mỗi email tối đa một yêu cầu đang chờ. Email ngoài miền công ty vẫn bị từ chối ngay.
- Admin (qua `user:manage`) duyệt yêu cầu sẽ cấp tài khoản với vai trò hệ thống mặc định `member` (Admin chọn khi duyệt) hoặc từ chối kèm lý do tùy chọn; mọi quyết định ghi audit. Yêu cầu bị từ chối chỉ gửi lại được sau 7 ngày.

### Yêu cầu QA

- Người tạo phải là thành viên dự án đang hoạt động hoặc QA/Admin.
- Quản lý dự án cập nhật được mọi yêu cầu trong dự án khi yêu cầu chưa hoàn tất/hủy và không có lượt Server đang chạy.
- Thành viên chỉ sửa/hủy được yêu cầu của mình khi còn `submitted`.
- Chỉ QA/Admin được tiếp nhận yêu cầu.
- Khi yêu cầu đã `completed` hoặc `cancelled`, mọi thao tác ghi ngoài audit đều bị từ chối.

### Lịch QA

- Chỉ QA/Admin được tạo, đổi, hủy hoặc hoàn tất phiên QA.
- Người được phân bổ phiên QA phải là tài khoản đang hoạt động có vai trò hệ thống `qa` hoặc `admin`.
- Người có `schedule:read` theo dự án chỉ đọc được lịch của dự án đó.
- Khi một người mất quyền dự án hoặc bị khóa, hiệu lực mất từ request kế tiếp; không cần đăng nhập lại.

### Hàng đợi Server

- Chỉ QA/Admin được xem chi tiết hàng đợi và thực hiện thay đổi hàng đợi hoặc vòng đời lượt chạy.
- Người sáng tạo/quản lý dự án có thể hủy yêu cầu Server khi lượt chưa bắt đầu, theo quy tắc `request:cancel`.
- Quản lý dự án/thành viên có `schedule:read` được thấy khung giờ Server trên lịch nhưng không thấy số thứ tự hàng đợi.

### Debug

- Debug không phải capability và không được cấp cho vai trò nào.
- Route `/debug` và API `/api/v1/debug/*` chỉ tồn tại khi cả hai điều kiện đúng:
  - môi trường không phải production;
  - cờ debug phía server được bật.
- Bản production phải trả 404 cho các route/API debug và không chứa dữ liệu mẫu.

---

## 4. Cách hệ thống thực thi quyền

### Trình tự kiểm tra

1. Xác thực phiên; tài khoản phải đang hoạt động.
2. Xác định phạm vi truy cập của người dùng từ vai trò hệ thống, thành viên dự án và quyền bổ sung.
3. Gọi policy trung tâm: `can(actor, capability, target)`.
4. Với danh sách, áp dụng phạm vi vào truy vấn **trước khi lọc, đếm và phân trang**.
5. Trả dữ liệu đã được giới hạn phạm vi.

Không route nào được tự viết điều kiện kiểu `role === 'admin' || role === 'qa'`.

### Nguyên tắc trả lỗi

- Chưa đăng nhập: `401`.
- Thiếu quyền trên một hành động trong phạm vi được phép: `403`.
- Bản ghi hoặc dự án nằm ngoài phạm vi được phép: `404` để không tiết lộ sự tồn tại.
- Dữ liệu đầu vào sai: `400`.
- Xung đột phiên bản hoặc trạng thái: `409`.

### Hợp đồng với giao diện

- `/me` trả về vai trò hệ thống, danh sách dự án được phép và quyền hiệu lực cần cho việc hiển thị.
- Menu, tab và nút thao tác được hiển thị theo quyền hiệu lực.
- Ẩn nút chỉ là trải nghiệm; API luôn kiểm tra lại.
- Khi quyền thay đổi, lần tải dữ liệu kế tiếp phải phản ánh quyền mới. Không cache quyền lâu hơn phiên bản quyền hiện tại.

---

## 5. Tình huống nghiệm thu bắt buộc

| Mã | Tình huống | Kết quả bắt buộc |
|---|---|---|
| S-01 | QA mở danh sách yêu cầu toàn cục | Thấy yêu cầu của mọi dự án, kể cả dự án chưa là thành viên |
| S-02 | Quản lý dự án X mở danh sách yêu cầu dự án X | Chỉ thấy yêu cầu của X |
| S-03 | Quản lý dự án X gọi API danh sách của dự án Y | `404`; không lộ dữ liệu Y |
| S-04 | Người dùng không thuộc dự án X mở `/schedule` lọc theo X | Không thấy dữ liệu lịch của X; API từ chối |
| S-05 | Thành viên dự án X (kể cả `viewer`) xem lịch | Chỉ thấy lịch X; không thấy số thứ tự hàng đợi Server |
| S-06 | Quản lý dự án X sửa link của X | Thành công |
| S-07 | Quản lý dự án X sửa link của Y | `404` |
| S-08 | Quản lý dự án X thêm một tài khoản đang hoạt động vào X | Thành công; người đó thấy X ở lần tải kế tiếp |
| S-09 | Quản lý dự án X cố gán vai trò hệ thống `qa` cho thành viên | `403` |
| S-10 | Quản lý dự án X cố xóa quản lý cuối cùng của X | `409` |
| S-11 | Thành viên tạo yêu cầu rồi sửa khi còn `submitted` | Thành công |
| S-12 | Thành viên cố sửa yêu cầu sau khi QA đã tiếp nhận | `403` |
| S-13 | Quản lý dự án cố hủy yêu cầu Server đang chạy | `409` |
| S-14 | QA hủy yêu cầu Server đang chạy trực tiếp | `409`; phải tạm dừng hoặc hoàn tất trước |
| S-15 | Admin khóa một tài khoản đang đăng nhập | Request kế tiếp của tài khoản bị `401`; phiên bị thu hồi |
| S-16 | Người dùng bị xóa khỏi dự án X | Mất dữ liệu X từ request kế tiếp; các dự án khác không đổi |
| S-17 | Người dùng gọi endpoint admin khi chỉ có vai trò `member` | `403` |
| S-18 | Người dùng gọi `/api/v1/debug/...` trên production | `404` |

Mỗi tình huống từ S-01 đến S-18 phải có ít nhất một test API tích hợp; các luồng giao diện chính được kiểm tra thủ công theo checklist (không yêu cầu Playwright/E2E browser).

---

## 6. Thay đổi ma trận

1. Cập nhật tài liệu này và mục Quyết định trong SAD nếu là thay đổi mô hình.
2. Cập nhật registry capability, role bundle và policy.
3. Thêm hoặc sửa test tương ứng, đặc biệt test phủ định và test danh sách.
4. Ghi rõ thay đổi quyền trong `CHANGELOG.md`.
5. Không thêm điều kiện vai trò trực tiếp trong route, service hoặc component để “xử lý nhanh”.
