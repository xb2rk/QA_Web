# Đặc tả Yêu cầu QA & Lịch QA

- **Phiên bản:** 1.0
- **Phạm vi:** MVP QA Web V2
- **Liên quan:** [Ma trận quyền](../product/access-matrix.md), [Hàng đợi Server](server-queue.md)

## 1. Yêu cầu QA

### 1.1. Khái niệm

Một **yêu cầu** là đơn vị công việc do thành viên dự án, QA hoặc Admin tạo cho một dự án. Có hai loại:

- `qa`: công việc QA được phân bổ thành một hoặc nhiều **phiên QA**.
- `server`: công việc Server test được thực thi bởi đúng một **lượt Server** trong hàng đợi.

Mỗi yêu cầu chỉ thuộc một dự án. Không hỗ trợ yêu cầu liên dự án trong MVP.

### 1.2. Trường dữ liệu chung

| Trường | Kiểu / ràng buộc | Ghi chú |
|---|---|---|
| `id` | UUID | Bất biến |
| `projectId` | UUID | Bất biến sau khi tạo |
| `kind` | `qa \| server` | Bất biến |
| `title` | Chuỗi 3–160 ký tự sau khi trim | Bắt buộc |
| `description` | Chuỗi 0–5.000 ký tự | Văn bản thuần; xuống dòng được giữ; không nhận HTML |
| `priority` | `low \| normal \| high \| urgent` | Mặc định `normal` |
| `requesterId` | UUID | Người tạo; bất biến |
| `status` | `submitted \| accepted \| completed \| cancelled` | Chỉ đổi qua hành động hợp lệ |
| `revision` | Số nguyên dương | Tăng sau mỗi lần ghi; dùng chống ghi đè |
| `createdAt`, `updatedAt` | Thời điểm UTC | Hệ thống đặt |
| `acceptedAt`, `acceptedBy` | Thời điểm / UUID | Có khi đã tiếp nhận |
| `completedAt`, `completedBy` | Thời điểm / UUID | Có khi hoàn tất |
| `cancelledAt`, `cancelledBy`, `cancelReason` | Thời điểm / UUID / chuỗi 3–500 | Có khi hủy |

### 1.3. Trường theo loại

#### Loại `qa`

| Trường | Kiểu / ràng buộc |
|---|---|
| `estimatedMinutes` | Tùy chọn; số nguyên 15–4.800, chia hết cho 15 |

Ước lượng chỉ để hiển thị và đối chiếu với tổng thời lượng các phiên; không bắt buộc phiên phải khớp ước lượng.

#### Loại `server`

| Trường | Kiểu / ràng buộc |
|---|---|
| `mode` | `test \| draft` |
| `durationMinutes` | Nếu `test`: đúng 360. Nếu `draft`: 30–360, chia hết cho 30 |

`mode` và `durationMinutes` là dữ liệu cố định của lượt chạy. Chúng chỉ được sửa khi yêu cầu còn `submitted`. Sau khi tiếp nhận, muốn đổi thì hủy và tạo yêu cầu mới.

Không có trường “ngày mong muốn” trong MVP. Hệ thống tự xếp lượt Server vào khung sớm nhất còn chỗ theo [chính sách hàng đợi](server-queue.md).

### 1.4. Trạng thái yêu cầu

```text
             accept                 complete
 submitted ──────────► accepted ──────────────► completed
     │                    │
     │ cancel             │ cancel
     ▼                    ▼
 cancelled            cancelled
```

| Hành động | Từ | Đến | Ai | Điều kiện |
|---|---|---|---|---|
| Tạo | — | `submitted` | Người có `request:create` | Dự án đang hoạt động |
| Tiếp nhận | `submitted` | `accepted` | QA, Admin | Yêu cầu hợp lệ. Ở Phase 3 chỉ áp dụng loại `qa`; tiếp nhận loại `server` (phát sinh xếp hàng) thuộc Phase 5 — xem quyết định D3-01 trong [đặc tả Phase 3](phase-3-technical-plan.md) |
| Hoàn tất loại `qa` | `accepted` | `completed` | QA, Admin | Có ít nhất một phiên `completed` và không còn phiên `scheduled` |
| Hủy | `submitted` | `cancelled` | Người có `request:cancel` | Lý do bắt buộc |
| Hủy loại `qa` | `accepted` | `cancelled` | Người có `request:cancel` | Không có phiên `completed`; mọi phiên `scheduled` bị hủy theo |
| Hủy loại `server` | `accepted` | `cancelled` | Người có `request:cancel` | Lượt chưa `in_progress`; lượt `queued`, `scheduled` hoặc `blocked` bị hủy theo |
| Hoàn tất loại `server` | `accepted` | `completed` | Hệ thống | Lượt Server chuyển `completed` |

Các trạng thái `completed` và `cancelled` là trạng thái cuối. Không mở lại; tạo yêu cầu mới nếu cần.

### 1.5. Quy tắc sửa

- `title`, `description`, `priority` được sửa khi yêu cầu còn `submitted` hoặc `accepted`, trừ khi yêu cầu đang có lượt Server `in_progress`.
- `kind`, `projectId`, `requesterId` không bao giờ được sửa.
- Với loại `server`, `mode` và `durationMinutes` chỉ sửa được khi `submitted`.
- Với loại `qa`, `estimatedMinutes` sửa được đến khi yêu cầu hoàn tất/hủy.
- Mọi thao tác sửa gửi kèm `expectedRevision`. Revision lệch trả `409 REQUEST_REVISION_CONFLICT`; không ghi đè.
- Không xóa cứng yêu cầu.

### 1.6. Lịch sử và audit

Mỗi sự kiện sau ghi vào lịch sử yêu cầu và audit hệ thống:

- tạo yêu cầu;
- sửa trường (chỉ ghi tên trường, không cần ghi toàn bộ nội dung cũ/mới);
- tiếp nhận;
- hoàn tất;
- hủy và lý do;
- với loại `server`: mọi sự kiện của lượt chạy và thay đổi hàng đợi liên quan.

Lịch sử người dùng xem được gồm thời điểm, người thực hiện, hành động, trạng thái trước/sau và lý do. Metadata kỹ thuật không chứa mô tả đầy đủ hoặc bằng chứng.

### 1.7. Quyền thấy danh sách

- `GET /api/v1/requests` là danh sách toàn cục, chỉ dành cho người có `request:read` ở phạm vi global (QA, Admin).
- `GET /api/v1/projects/:projectId/requests` yêu cầu `request:read` trong dự án đó.
- Quản lý dự án, thành viên và người chỉ xem không thấy dữ liệu yêu cầu ngoài dự án mình.
- Người có quyền đọc được xem yêu cầu ở trạng thái nào cũng được, trừ khi yêu cầu thuộc dự án đã lưu trữ chỉ Admin xem được (xem quy tắc dự án).

---

## 2. Lịch QA

### 2.1. Phiên QA

**Phiên QA** là một khoảng thời gian được phân bổ cho một yêu cầu loại `qa`.

| Trường | Kiểu / ràng buộc |
|---|---|
| `id` | UUID |
| `requestId` | UUID; yêu cầu phải loại `qa`, trạng thái `accepted` |
| `projectId` | UUID, suy ra từ yêu cầu và lưu để lọc |
| `assigneeId` | UUID; tài khoản đang hoạt động có vai trò hệ thống `qa` hoặc `admin` |
| `startsAt`, `endsAt` | Thời điểm UTC; `startsAt < endsAt`; cùng một ngày theo `Asia/Ho_Chi_Minh`; thời lượng 15 phút–8 giờ; bước 15 phút |
| `status` | `scheduled \| completed \| cancelled` |
| `note` | Tùy chọn, tối đa 1.000 ký tự |
| `createdBy`, `createdAt` | Người tạo, thời điểm |
| `completedAt`, `completedBy` | Có khi hoàn tất |
| `cancelledAt`, `cancelledBy`, `cancelReason` | Có khi hủy; lý do 3–500 ký tự |
| `revision` | Số nguyên dương; tăng mỗi lần ghi |

### 2.2. Quy tắc xếp lịch phiên QA

MVP không có bảng phân bổ capacity theo giờ làm việc. Các quy tắc bắt buộc:

1. Yêu cầu phải đang `accepted`, loại `qa`.
2. Người được phân bổ phải đang hoạt động và có vai trò hệ thống `qa` hoặc `admin`.
3. `startsAt` của phiên mới hoặc phiên đổi lịch phải ở tương lai so với thời điểm thao tác.
4. Thời lượng từ 15 phút đến 8 giờ, theo bước 15 phút.
5. Phiên không vượt qua nửa đêm theo giờ Việt Nam: ngày bắt đầu và ngày kết thúc (theo lịch địa phương) phải giống nhau.
6. Không cho phép hai phiên chưa hủy của cùng một người trùng nhau, trên **mọi dự án**:

```text
overlap(a, b) = a.startsAt < b.endsAt && a.endsAt > b.startsAt
```

7. Không có giới hạn số phiên cho một yêu cầu.
8. Không có giới hạn giờ làm việc mặc định trong MVP. Giao diện gợi ý 09:00–18:00 nhưng không chặn ngoài khung đó.

### 2.3. Hành động trên phiên QA

| Hành động | Điều kiện | Kết quả |
|---|---|---|
| Tạo phiên | Yêu cầu `accepted`; không trùng lịch; thời gian hợp lệ | `scheduled` |
| Đổi lịch / người | Phiên `scheduled`; không trùng lịch; thời gian mới hợp lệ | `scheduled`, tăng revision, ghi audit |
| Hoàn tất | Phiên `scheduled` | `completed`; lưu người/thời điểm hoàn tất thực tế |
| Hủy | Phiên `scheduled` | `cancelled`; lý do bắt buộc |
| Sửa ghi chú | Phiên `scheduled` hoặc `completed` | Cập nhật `note`, tăng revision |

- Chỉ QA/Admin có `schedule:manage` được thao tác.
- Cho phép hoàn tất một phiên trước giờ bắt đầu dự kiến vì đây là công cụ lập kế hoạch, không phải chấm công.
- Phiên `completed`/`cancelled` không đổi lịch hoặc người.
- Hủy phiên không tự hủy yêu cầu.
- Khi hủy một yêu cầu `accepted` loại `qa`, mọi phiên `scheduled` của yêu cầu bị hủy theo trong cùng transaction.

### 2.4. Đồng thời và toàn vẹn

- Mọi thao tác tạo/đổi lịch phiên phải mở transaction, khóa dòng người dùng được phân bổ (`SELECT ... FOR UPDATE`) trước khi kiểm tra trùng lịch.
- Nếu đổi người phụ trách, khóa cả người cũ và người mới theo thứ tự ID tăng dần để tránh deadlock.
- Kiểm tra trùng lịch và ghi phiên nằm trong cùng transaction.
- `expectedRevision` bảo vệ thao tác sửa/hoàn tất/hủy phiên. Revision lệch trả `409 QA_SESSION_REVISION_CONFLICT`.
- Tạo phiên dùng khóa idempotency do client gửi để tránh nhân đôi khi mạng lỗi; khóa lưu tối thiểu 24 giờ.

### 2.5. Lịch và quyền xem

- Endpoint lịch trả về:
  - phiên QA thuộc các dự án người dùng được xem theo `schedule:read` (global hoặc theo dự án);
  - khung giờ của lượt Server thuộc các dự án đó;
  - thông tin dự án, tiêu đề yêu cầu, người phụ trách phiên QA, trạng thái rút gọn.
- Với lượt Server, người chỉ có `schedule:read` chỉ nhận `plannedStartAt`, `plannedEndAt`, mode và tên yêu cầu/dự án. Không nhận thứ tự hàng đợi, làn, vị trí queue hoặc hành động điều khiển.
- Bộ lọc dự án của người dùng theo dự án luôn bị giới hạn trong danh sách dự án được cấp. Truyền `projectId` ngoài phạm vi trả `404`.
- Khoảng truy vấn lịch tối đa 93 ngày mỗi request.
- Mọi thời gian trả về là ISO 8601 UTC; giao diện hiển thị theo `Asia/Ho_Chi_Minh`.

---

## 3. API

Tiền tố: `/api/v1`. Tất cả request/response dùng Zod schema trong `packages/contracts`.

### 3.1. Yêu cầu

| Method & path | Quyền | Mô tả |
|---|---|---|
| `GET /requests` | `request:read` global | Danh sách toàn cục; query `kind`, `status`, `projectId`, `priority`, `q`, `page`, `pageSize` |
| `POST /requests` | `request:create` | Tạo yêu cầu |
| `GET /requests/:id` | `request:read` theo phạm vi bản ghi | Chi tiết |
| `PATCH /requests/:id` | `request:update` theo phạm vi bản ghi | Sửa; body có `expectedRevision` |
| `POST /requests/:id/accept` | `request:accept` | Tiếp nhận (Phase 3 chỉ loại `qa`; gọi cho loại `server` trả 409 `REQUEST_STATE_CONFLICT`); body `{ expectedRevision }` |
| `POST /requests/:id/complete` | `request:accept` | Hoàn tất yêu cầu QA; body `{ expectedRevision }` |
| `POST /requests/:id/cancel` | `request:cancel` theo phạm vi | Hủy; body `{ expectedRevision, reason }` |
| `GET /requests/:id/history` | `request:read` theo phạm vi | Lịch sử nhìn thấy được |
| `GET /projects/:projectId/requests` | `request:read` theo dự án | Danh sách trong dự án |

Quy ước danh sách:

- `page` bắt đầu từ 1; `pageSize` mặc định 20, tối đa 100.
- Trả `{ items, page, pageSize, total }`.
- Sắp xếp mặc định: `priority` giảm dần (urgent → low), sau đó `createdAt` giảm dần, sau đó `id` để ổn định.
- `q` tìm trên `title`; không tìm trong `description` ở MVP để tránh quét toàn văn bản lớn.
- Tìm kiếm và lọc chạy sau khi áp phạm vi quyền.

### 3.2. Phiên QA

| Method & path | Quyền | Mô tả |
|---|---|---|
| `POST /requests/:id/sessions` | `schedule:manage` | Tạo phiên; body `{ assigneeId, startsAt, endsAt, note?, idempotencyKey }` |
| `GET /requests/:id/sessions` | `request:read` theo phạm vi | Danh sách phiên của yêu cầu |
| `PATCH /qa-sessions/:id` | `schedule:manage` | Đổi lịch/người/ghi chú; body `{ assigneeId?, startsAt?, endsAt?, note?, expectedRevision }` |
| `POST /qa-sessions/:id/complete` | `schedule:manage` | Hoàn tất; body `{ expectedRevision }` |
| `POST /qa-sessions/:id/cancel` | `schedule:manage` | Hủy; body `{ expectedRevision, reason }` |
| `GET /schedule` | `schedule:read` ở phạm vi nào đó | Lịch tổng hợp; query `from`, `to`, `projectId?`, `kind?`, `assigneeId?` |

### 3.3. Mã lỗi nghiệp vụ chính

| Mã | HTTP | Khi nào |
|---|---|---|
| `REQUEST_REVISION_CONFLICT` | 409 | Revision yêu cầu đã cũ |
| `REQUEST_STATE_CONFLICT` | 409 | Hành động không hợp lệ với trạng thái hiện tại |
| `REQUEST_NOT_ACCEPTED` | 409 | Tạo phiên cho yêu cầu chưa tiếp nhận |
| `REQUEST_COMPLETION_INCOMPLETE` | 409 | Chưa có phiên hoàn tất hoặc còn phiên đang xếp |
| `REQUEST_CANCEL_BLOCKED` | 409 | Có phiên đã hoàn tất hoặc lượt Server đang chạy |
| `QA_SESSION_OVERLAP` | 409 | Người phụ trách bị trùng lịch |
| `QA_SESSION_REVISION_CONFLICT` | 409 | Revision phiên đã cũ |
| `QA_SESSION_STATE_CONFLICT` | 409 | Sửa phiên đã hoàn tất/hủy |
| `QA_ASSIGNEE_INVALID` | 400 | Người không đang hoạt động hoặc không phải QA/Admin |
| `QA_SESSION_INVALID_TIME` | 400 | Sai thời lượng, bước thời gian, vượt ngày hoặc ở quá khứ |
| `IDEMPOTENCY_KEY_REUSED` | 409 | Cùng khóa nhưng payload khác |

---

## 4. Tiêu chí chấp nhận chính

### Yêu cầu

- Tạo được cả hai loại; dữ liệu riêng của loại kia bị từ chối khi gửi thừa.
- Thành viên chỉ thấy và thao tác yêu cầu trong dự án của mình.
- QA/Admin thấy mọi yêu cầu; bộ lọc dự án hoạt động trên toàn bộ danh sách.
- `expectedRevision` cũ trả 409 và không làm đổi dữ liệu.
- Không có endpoint nào cho phép sửa `status`, `requesterId`, `projectId`, `kind` trực tiếp.
- Hủy yêu cầu QA đang có phiên đã hoàn tất trả 409.
- Hủy yêu cầu Server đang có lượt `in_progress` trả 409.
- Yêu cầu đã hoàn tất/hủy không sửa được.

### Phiên QA

- Tạo hai phiên trùng giờ cho cùng một QA, kể cả ở hai dự án khác nhau, chỉ một phiên thành công.
- Hai request đồng thời cố tạo phiên trùng lịch cho cùng QA: một request nhận `409 QA_SESSION_OVERLAP`.
- Không phân bổ được cho tài khoản bị khóa, không có vai trò `qa`/`admin`.
- Không tạo phiên cho yêu cầu `submitted`, `completed`, `cancelled` hoặc yêu cầu loại `server`.
- Phiên vắt qua nửa đêm giờ Việt Nam bị từ chối ở cả API và giao diện.
- Người có `schedule:read` chỉ thấy dữ liệu lịch của dự án được cấp và không thấy trường hàng đợi Server bị cấm.
- Lịch tháng/tuần/ngày hiển thị đúng múi giờ và giữ nguyên bộ lọc khi đổi view.
- Hoàn tất phiên cuối cùng cho phép QA hoàn tất yêu cầu; nếu còn phiên `scheduled`, hoàn tất yêu cầu trả 409.

---

## 5. Annex triển khai Phase 4 (2027-01-02)

Phần này ghi cách triển khai của Phase 4 trên nền đặc tả §2–§4 ở trên; khi hai nơi lệch nhau, đặc tả hành vi ở §2 thắng, annex quyết định cách làm và các điểm hai nguồn còn mâu thuẫn.

- **Increment:** 4A contracts/domain/migration `0007` (`qa_session_events`, cột `idempotency_key`/`payload_hash` trên `qa_sessions`) → 4B API module `sessions` + cascade hủy phiên khi hủy yêu cầu QA → 4C web phiên trên trang chi tiết yêu cầu → 4D trang Lịch (tháng/tuần/ngày) + menu theo quyền.
- **Máy trạng thái phiên** đặt ở `packages/domain` (`canTransitionQaSession`, validate khung giờ gồm cả biên kết thúc đúng nửa đêm và ngày theo `Asia/Ho_Chi_Minh`); API và giao diện dùng chung, API là nơi quyết định cuối.
- **Đồng thời:** tạo/đổi lịch khóa dòng người phụ trách (`SELECT ... FOR UPDATE`), đổi người khóa cả cũ lẫn mới theo thứ tự id tăng dần; idempotency-key chống tạo đôi được kiểm tra trong cùng transaction sau khi khóa người tạo, payload hash phân biệt dùng lại khóa với dữ liệu khác (`IDEMPOTENCY_KEY_REUSED`).
- **Lịch:** tuần bắt đầu thứ Hai; xem tháng/tuần/ngày chuyển đổi giữ `projectId` và ngày neo trên URL; truy vấn tối đa 93 ngày. Ngày lễ/nghỉ chưa có trong MVP (đưa vào đợt nguồn lực sau MVP như bản cũ đã xếp loại), cuối tuần chỉ là lớp hiển thị.
- **Mật độ hiển thị (polish 2027-01-02):** phiên đã hủy ẩn mặc định trên lịch và trong danh sách phiên của yêu cầu, mở bằng toggle/nút bật (trạng thái nằm trên URL lịch); màn nhỏ (<640px) mở liên kết trần mặc định view tuần; dưới `lg` panel ngày ở view tháng hiện dạng bottom-sheet thay vì cột dưới lưới; bộ lọc người phụ trách của lịch suy từ dữ liệu đã tải của khoảng hiện tại; giờ nhập trong form xếp phiên được hiểu theo `Asia/Ho_Chi_Minh` bất kể múi giờ máy. Lịch sử thay đổi ở chi tiết yêu cầu thu gọn sau nút bật và chỉ tải khi mở.
- **Hủy yêu cầu QA đang `accepted`** hủy mọi phiên `scheduled` trong cùng transaction, ghi sự kiện phiên và audit từng phiên; phiên `completed` vẫn chặn hủy như Phase 3.
- **Khung Server trên lịch** chưa xuất hiện ở Phase 4 (lượt chạy thuộc Phase 5); schema lịch đã chừa `kind` để Phase 5 thêm mà không đổi cấu trúc response.
