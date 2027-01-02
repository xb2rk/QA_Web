# Bản đồ sản phẩm MVP

- **Phiên bản:** 1.0
- **Phạm vi:** MVP QA Web V2
- **Liên quan:** [Ma trận quyền](access-matrix.md), [Roadmap](../roadmap.md)

## 1. Mục tiêu MVP

Một workspace nội bộ giúp:

- **QA** thấy và xử lý mọi yêu cầu, xếp lịch QA, vận hành hàng đợi Server trên mọi dự án.
- **Quản lý dự án (Dev/PM/GD/PIC được phân vai trò)** quản lý thông tin, link, thành viên và yêu cầu trong dự án của mình.
- **Thành viên dự án** tạo và theo dõi yêu cầu của dự án; xem lịch nếu được cấp quyền.
- **Admin** quản trị người dùng, dự án, phân quyền, cấu hình và audit.

MVP không cố gắng tái tạo toàn bộ QA Web cũ. Các module ngoài phạm vi chỉ được thêm sau khi nền tảng và nghiệp vụ cốt lõi ổn định.

## 2. Trong và ngoài phạm vi

| Trong MVP | Ngoài MVP (để sau) |
|---|---|
| Home theo quyền | Dashboard tùy biến, widget kéo thả |
| Yêu cầu QA và Server test | Package, checklist phức tạp, phân tích AI, retest nhiều vòng |
| Lịch QA: phiên QA, lịch tháng/tuần/ngày | Tối ưu capacity nâng cao, tự động chia slot QA |
| Hàng đợi Server đầy đủ | Tự động điều khiển GTOP/GMTool, adapter extension |
| Dự án, link dự án, thành viên dự án | Release, performance, tri thức, config, localization, social, cuộc họp |
| Thành viên, vai trò hệ thống, yêu cầu cấp tài khoản chờ duyệt | Đồng bộ nhân sự từ hệ thống ngoài |
| Quản trị, audit | Cấu hình động cho mọi chính sách nghiệp vụ |
| Bằng chứng tải lên thủ công | Chụp ảnh tự động, xử lý ảnh, OCR |
| Debug chỉ ở môi trường phát triển | Môi trường demo công khai dùng dữ liệu giả trong production |
| Thông báo trong ứng dụng ở mức cơ bản | Email, SeaTalk, push notification |

### Black-box

GTOP, GMTool và công cụ đo là hệ thống bên ngoài. QA Web:

- không lưu tài khoản hoặc cookie của các hệ thống đó;
- không gọi trực tiếp hoặc tự động thao tác trên giao diện của chúng;
- không phụ thuộc extension để vận hành hàng đợi;
- chỉ nhận bằng chứng do QA tải lên trong MVP.

Adapter cho extension là hạng mục sau MVP.

---

## 3. Cấu trúc điều hướng

### Điều hướng chính

| Mục | Route | Người thấy |
|---|---|---|
| Home | `/` | Mọi tài khoản đang hoạt động |
| Yêu cầu QA | `/requests` | Chỉ người có `request:read` toàn cục (QA, Admin) |
| Lịch QA | `/schedule` | QA, Admin hoặc người có ít nhất một quyền `schedule:read` theo dự án |
| Dự án | `/projects` | Mọi tài khoản; danh sách được lọc theo quyền |
| Thành viên | `/members` | Mọi tài khoản; thao tác quản lý chỉ với Admin |
| Quản trị | `/admin` | Chỉ Admin |
| Debug | `/debug` | Chỉ môi trường phát triển có bật cờ debug |

Quản lý dự án và thành viên dự án không thấy mục **Yêu cầu QA** toàn cục. Họ làm việc với yêu cầu trong tab của từng dự án.

### Route chi tiết

```text
/login
/

/requests
/requests/new
/requests/:requestId

/schedule

/projects
/projects/new                          (Admin)
/projects/:projectId
/projects/:projectId/requests
/projects/:projectId/requests/new
/projects/:projectId/requests/:requestId
/projects/:projectId/team
/projects/:projectId/schedule          (có schedule:read hoặc QA/Admin)

/members

/admin
/admin/users
/admin/projects
/admin/audit
/admin/settings

/debug                                 (chỉ môi trường phát triển)
/debug/fixtures
/debug/personas
/debug/ui-kit
/debug/permissions
```

Phase 1 chỉ đăng ký `/debug` (hub chẩn đoán: phiên/quyền thật, health, tài khoản dev, UI Kit) và `/debug/ui-kit` (tab con gọn). Các route `/debug/fixtures`, `/debug/personas`, `/debug/permissions` để phase sau khi có dữ liệu/công cụ thật dùng; không dựng route giả. Production trả 404 cho toàn bộ `/debug*`.

Tên route là tiếng Anh, nội dung giao diện là tiếng Việt. Route có thể đổi trước khi triển khai Phase 1 nhưng không giữ song song route cũ.

### Quy tắc điều hướng

- Mỗi route khai báo tiêu đề, icon Lucide, capability cần có và cách chọn mục đang active.
- Menu chính được sinh từ metadata route; không viết tay một mảng menu khổng lồ trong `App`.
- Route không có quyền truy cập trả trang “Không có quyền” nếu người dùng đã đăng nhập; API vẫn là lớp quyết định cuối cùng.
- `/requests` và `/schedule` là route toàn cục. Với người dùng chỉ có quyền theo dự án, dữ liệu luôn được lọc theo các dự án được cấp và không hiển thị bộ chọn dự án ngoài phạm vi.
- Bộ lọc, tab, ngày đang xem, từ khóa và phân trang nằm trên URL.
- **Không có ProjectSwitcher toàn cục ẩn.** Dự án luôn nằm trên URL `/projects/:projectId/...` hoặc là một trường/bộ lọc tường minh trong trang. Trong trang dự án có nút chuyển dự án (khi người dùng có từ 2 dự án trở lên); chuyển dự án giữ tab hiện tại nếu tab đó tồn tại ở dự án mới.
- Form tạo yêu cầu có trường **Dự án** bắt buộc: mở từ trong dự án thì chọn sẵn; mở từ Home/route toàn cục thì chọn sẵn nếu người dùng chỉ có một dự án được tạo yêu cầu, còn lại phải chọn rõ. PM/Dev tạo yêu cầu QA cho dự án được giao, không tự tạo dự án mới.
- QA xem yêu cầu/lịch toàn cục dùng bộ lọc dự án mặc định **Tất cả dự án**; bộ lọc này nằm trên URL và không ảnh hưởng trang tạo yêu cầu.

---

## 4. Màn hình theo module

### 4.1. Home

Một trang tổng quan theo quyền, không có quyền riêng và không có layout riêng cho từng vai trò. Các widget tự ẩn hoặc thay đổi nội dung theo dữ liệu người dùng được phép thấy.

| Widget | Nội dung | Điều kiện hiển thị |
|---|---|---|
| Lời chào & việc cần làm | Lối tắt theo vai trò | Mọi tài khoản |
| Yêu cầu chờ tiếp nhận | Số lượng và danh sách rút gọn | QA, Admin |
| Yêu cầu của tôi | Yêu cầu do người dùng tạo, đang mở | Người dùng có thể tạo yêu cầu |
| Yêu cầu trong dự án | Yêu cầu mở thuộc các dự án được phép | Người dùng có `request:read` theo dự án |
| Lịch sắp tới | Phiên QA và khung giờ Server trong 7 ngày tới | Người dùng có `schedule:read` ở phạm vi nào đó |
| Hàng đợi Server hôm nay | Số lượt chờ, đang chạy, bị chặn | QA, Admin |
| Thống kê quản trị | Số dự án, tài khoản, yêu cầu mở | Admin |

Widget dùng chung endpoint đọc đã được lọc quyền; không tự gọi nhiều API ngoài phạm vi.

### 4.2. Yêu cầu QA

| Màn hình | Nội dung chính |
|---|---|
| Danh sách toàn cục `/requests` | Tabs loại yêu cầu, tìm kiếm, lọc dự án/trạng thái/loại, sắp xếp, phân trang |
| Danh sách theo dự án | Cùng thành phần bảng, phạm vi dự án |
| Tạo yêu cầu | Chọn dự án, loại QA/Server, tiêu đề, mô tả, ưu tiên, thông tin riêng theo loại |
| Chi tiết | Thông tin chung, phần theo loại, lịch sử trạng thái, hành động theo quyền |
| Chỉnh sửa | Form theo quyền và trạng thái |
| Hủy | Hộp thoại xác nhận, lý do bắt buộc |

Trạng thái yêu cầu: `submitted → accepted → completed`, nhánh `cancelled`. Chi tiết ở [đặc tả yêu cầu & lịch QA](../specs/requests-and-qa-schedule.md).

### 4.3. Lịch QA

| Thành phần | Nội dung |
|---|---|
| Lịch tháng | Ô ngày hiển thị phiên QA và khung giờ Server, tối đa hóa thông tin hữu ích |
| Lịch tuần | Cột ngày, trục giờ, phiên QA theo người và khung Server |
| Lịch ngày | Danh sách theo giờ, dễ đọc trên mobile |
| Bộ lọc | Dự án, loại, người phụ trách, chỉ yêu cầu còn mở |
| Chi tiết khi chọn | Drawer hiển thị yêu cầu, khung giờ, hành động được phép |

QA/Admin thấy lịch mọi dự án. Người có `schedule:read` chỉ thấy các dự án được cấp. Số thứ tự và thứ tự hàng đợi Server không xuất hiện với người chỉ có `schedule:read`.

### 4.4. Hàng đợi Server

Trang vận hành riêng `/server-queue` dành cho người có `server_queue:read` (QA/Admin), mở từ menu Công việc và từ dải theo dõi trên Lịch QA. Trang Lịch vẫn là nơi theo dõi tổng thể: khung Server cạnh phiên QA và dải “Server trong ngày” (đang chạy/sắp chạy/chưa có chỗ/đã xong) không kèm làn/vị trí với bất kỳ ai.

| Thành phần | Nội dung |
|---|---|
| Bảng hàng đợi | Theo ngày, hai làn, trục giờ 09:00–24:00; mobile dùng danh sách |
| Thẻ lượt chạy | Tên yêu cầu, dự án, mode, thời lượng, trạng thái, giờ dự kiến |
| Danh sách chưa xếp | Các lượt chưa có chỗ trong tầm đặt lịch |
| Đổi thứ tự | Nút lên/xuống (chuột, cảm ứng, bàn phím); mở bản xem trước kèm lý do trước khi lưu |
| Hành động | Bắt đầu, tạm dừng/bị chặn, đưa lại hàng đợi, hoàn tất, hủy, tải bằng chứng |

Chi tiết ở [đặc tả hàng đợi Server](../specs/server-queue.md).

### 4.5. Dự án

| Màn hình | Nội dung |
|---|---|
| Danh sách dự án | Dự án đang hoạt động; Admin có thêm bộ lọc lưu trữ và nút tạo |
| Tổng quan dự án | Tên, mã, mô tả, trạng thái, danh sách link, quản lý dự án, PIC và QA chính/phụ |
| Tab Yêu cầu | Danh sách/tạo yêu cầu trong dự án |
| Tab Thành viên | Thành viên, vai trò dự án, quyền xem lịch, phân công PIC/QA; quản lý bởi quản lý dự án/Admin |
| Tab Lịch | Chỉ xuất hiện nếu được xem lịch |

Thông tin dự án và link là dữ liệu có cấu trúc; không nhận HTML tự do.

### 4.6. Thành viên

- Danh bạ tài khoản đang hoạt động: tên, email, vai trò hệ thống, trạng thái, các dự án đang tham gia (trong phạm vi người xem được biết).
- Admin có thể lọc cả tài khoản bị khóa, tạo tài khoản trước theo email, đổi vai trò hệ thống, khóa/mở khóa, xem và thu hồi phiên.
- Không xóa cứng tài khoản; khóa là trạng thái vô hiệu hóa đăng nhập và quyền truy cập.

### 4.7. Quản trị

- Người dùng và vai trò hệ thống.
- Dự án: lưu trữ/khôi phục.
- Audit log: lọc theo người, hành động, đối tượng, thời gian.
- Cấu hình hệ thống của MVP: các thông số vận hành không bí mật và không thuộc chính sách hàng đợi Server.
- Không có trang quản lý tính năng động trong MVP.

### 4.8. Debug

Chỉ dùng khi phát triển/tests:

- Reset và nạp dữ liệu mẫu.
- Chuyển persona trong bộ dữ liệu mẫu.
- Xem quyền hiệu lực của persona.
- UI kit: mọi trạng thái component chuẩn.
- Xem hợp đồng API đang chạy.

Debug không thao tác trên dữ liệu thật và không tồn tại trong bản production.

---

## 5. Cây module nghiệp vụ

```text
Identity & Access
  tài khoản, vai trò hệ thống, phiên, quyền

Projects
  dự án, link dự án, thành viên dự án, quyền bổ sung

Requests
  yêu cầu loại qa, yêu cầu loại server, trạng thái, lịch sử

QA Schedule
  phiên QA, phân bổ người, lịch tháng/tuần/ngày, kiểm tra trùng lịch

Server Queue
  lượt Server, làn, thứ tự, khung giờ, vòng đời, bằng chứng

Home
  widget đọc dữ liệu từ các module trên theo quyền

Administration
  quản trị người dùng/dự án, audit, cấu hình

Debug
  dữ liệu mẫu và công cụ phát triển, ngoài production
```

Các module sau MVP sẽ thêm vào cùng cấu trúc: Release, Performance, Test Management, Knowledge, Localization, Collaboration, Social. Chúng không được làm thay đổi các quy tắc cốt lõi ở trên.

---

## 6. Điểm mở rộng đã chuẩn bị

- Thêm module mới bằng thư mục feature phía web, module phía API, contract, migration và capability riêng.
- Home đóng góp widget tĩnh theo quyền.
- `requests.kind` cho phép thêm loại yêu cầu trong tương lai, nhưng không dựng sẵn cột cho loại chưa có.
- Chính sách hàng đợi Server nằm trong package domain thuần, có thể mở rộng loại kiểm thử mà không đổi giao diện hàng đợi.
- Audit và lịch sử trạng thái là bắt buộc ngay từ MVP để các module sau kế thừa.
- Adapter extension sẽ nằm ở module tích hợp riêng, không được import vào core request/queue.
