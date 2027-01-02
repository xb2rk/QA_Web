# Đặc tả và kế hoạch kỹ thuật Phase 5 — Yêu cầu Server và hàng đợi đầy đủ

- **Phiên bản:** 1.0
- **Trạng thái:** Đã triển khai 5A–5G, đạt thực tế (2027-01-02), xem kết quả chốt ở §12. Đây là tài liệu freeze của Phase 5: phần triển khai đã tuân thủ interface §4; các điểm lệch thực tế được ghi ở §12 thay vì sửa ngược các quyết định đã chốt.
- **Liên quan:** [Roadmap Phase 5](../roadmap.md), [Đặc tả Hàng đợi Server](server-queue.md) (nguồn hành vi và chính sách v1 — tài liệu này không quyết định lại chính sách), [Đặc tả yêu cầu & lịch QA](requests-and-qa-schedule.md), [Ma trận quyền](../product/access-matrix.md), [Bản đồ sản phẩm](../product/domain-map.md), [Nền tảng giao diện](ui-foundation.md), [Kế hoạch kỹ thuật Phase 3](phase-3-technical-plan.md), [Kiến trúc](../architecture/sad.md)
- **Story:** P5-01 … P5-10

## 1. Mục tiêu, cách đọc và quyết định kiến trúc tổng

Phase 5 biến yêu cầu loại `server` từ “tạo được, dừng ở `submitted`” thành luồng đầy đủ: tiếp nhận → tạo lượt → scheduler xếp vào 2 làn trong tầm `D+0..D+2` → QA đổi thứ tự có xem trước → vận hành vòng đời lượt (bắt đầu/tạm dừng/đưa lại/hoàn tất/hủy) → bằng chứng → lịch tích hợp có redaction. Cộng thêm một lát thông báo trong ứng dụng (chuông) mở rộng P5-10, đã chốt gom vào Phase 5.

Tài liệu này là **hybrid** theo tiền lệ Phase 3:

1. **Black-box (§3):** hành vi quan sát được theo vai trò, dùng để viết test và checklist nghiệm thu.
2. **Interface freeze (§4):** tên schema/DTO/mã lỗi/bảng/route/query key — implement thân hàm theo TDD, không đổi các điểm đã chốt.
3. **Increment (§5):** mỗi đợt có deliverable chạy được và cổng kiểm chứng riêng.

**Quyết định tổng về cách làm — incremental, không big-bang rewrite:**

- MVP phát hành một lần (big-bang ở Phase 6 go-live) theo roadmap §1; nhưng **code Phase 5 đi theo lát dọc 5A–5G trên một nhánh** `feat/phase-5-…`, mỗi lát xanh `pnpm check` + integration MySQL thật trước khi sang lát sau, merge về `main` chỉ khi đạt exit gate (§6).
- **Không viết lại hệ thống cũ.** Requests (Phase 3), sessions/lịch (Phase 4), home widgets (B3) giữ nguyên; Phase 5 chỉ mở các điểm nối đã chừa sẵn (bảng §4.6 liệt kê đủ để không phải rà lại toàn repo khi code).
- Scheduler là hàm thuần tách riêng (§4.2) nên phần rủi ro thuật toán cao nhất được test độc lập trước mọi API/UI — đây là lớp bảo hiểm thay cho big-bang.
- Thứ tự nguồn khi lệch nhau: đặc tả Hàng đợi Server quyết định **hành vi hàng đợi**; roadmap quyết định **phạm vi/gate**; ma trận quyền quyết định **ai**; đặc tả UI quyết định **hiển thị**; tài liệu này quyết định **cách triển khai và các điểm hai nguồn còn mâu thuẫn** (§2). Luật cứng `AGENTS.md` thắng mọi đề xuất ở đây.

## 2. Quyết định đã chốt (Decision log)

| ID | Vấn đề | Quyết định | Hệ quả phải có |
|---|---|---|---|
| D5-01 | Big-bang hay incremental | Incremental 5A–5G trên một nhánh, merge khi đạt gate; không rewrite requests/sessions/schedule | Mỗi increment có cổng xanh riêng (§5); `main` không chứa hàng đợi nửa vời |
| D5-02 | Scheduler đặt ở đâu | Thuần trong `packages/domain/src/server-queue.ts`: `SERVER_QUEUE_POLICY` + `scheduleServerQueue({now, pending, active})`. Không DB/HTTP/`Date.now()` | Unit test 24 tình huống §12.1 của đặc tả hàng đợi + property test bất biến I1–I4, I6–I8 chạy trước API |
| D5-03 | Singleton `server_queue_state` | Một dòng với `id` hằng số `00000000-0000-4000-8000-000000000001`; service `INSERT IGNORE` rồi `SELECT … FOR UPDATE` trong mọi transaction ghi hàng đợi | Không cần lệnh seed riêng; reset DB trong test không vỡ khóa |
| D5-04 | Requests ↔ hàng đợi nối nhau thế nào | Requests giữ endpoint `/accept`, `/cancel` hiện có; với loại `server`, `RequestsService` gọi hook của module server-queue **trong cùng transaction** (interface §4.4). Thứ tự khóa thống nhất: `server_queue_state → request → run theo queue_position` | Một transaction nguyên tử cho accept/cancel cả hai loại; không có đường vòng qua HTTP nội bộ |
| D5-05 | Hoàn tất yêu cầu Server | Không qua `POST /requests/:id/complete` (domain giữ nguyên: complete chỉ loại `qa`). Lượt `completed` tự đặt yêu cầu `completed` trong cùng transaction của server-queue | Test phủ định: gọi complete cho `server` vẫn 409 như Phase 3 |
| D5-06 | Redaction ở lịch | `GET /schedule` trả khung Server cho người có `schedule:read` nhưng **không bao giờ** kèm làn/vị trí/phiên bản hàng đợi — kể cả QA. Làn chỉ qua `GET /server-queue` (`server_queue:read`) | Bất biến I11 kiểm bằng integration ở cả hai endpoint |
| D5-07 | Bằng chứng lưu ở đâu | Interface `FileStorage` trong `apps/api/src/lib/storage.ts`; MVP chỉ driver `local` (thư mục git-ignore như `STORAGE_LOCAL_DIR` hiện có). Thêm `@fastify/multipart` | S3/object storage là việc cấu hình sau MVP, không đổi API; `storageKey` không bao giờ ra response |
| D5-08 | Đổi thứ tự bằng cách nào | Nút lên/xuống (bàn phím + cảm ứng) là đường chính thức; **không** kéo-thả và không có “chuyển làn” trực tiếp — làn là kết quả của scheduler, người dùng chỉ đổi thứ tự ý định. Sửa mẫu §10.2 của đặc tả hàng đợi tại 5C | Hộp thoại xem trước không đổi; người dùng không tưởng mình chọn làn được |
| D5-09 | Thông báo trong ứng dụng (P5-10 mở rộng) | Bảng `notifications` ghi trong cùng transaction của các thao tác; chuông ở topbar; polling 30s riêng cho query thông báo. Không websocket/SSE/email/SeaTalk | Recipient theo bảng §3.5; không tự thông báo cho chính người thao tác |
| D5-10 | Thời gian trôi có tự chạy scheduler không | Không (đúng đặc tả §5.7). UI chỉ đánh dấu lượt đã đến/quá giờ của ngày đang xem | Không cần cronjob/worker cho Phase 5 |
| D5-11 | Sửa yêu cầu khi lượt đang chạy | Mọi sửa bị chặn khi còn lượt `in_progress` (dùng cờ sẵn có `isRequestEditable(kind, status, hasInProgressServerRun)`); `mode`/`durationMinutes` chỉ sửa khi `submitted` (đã có `canEditServerFields`) | Phủ định ở integration 5B; form khóa trường kèm lý do |

## 3. Đặc tả black-box

### 3.1 Vai trò và phạm vi

Capability `server_queue:read`/`server_queue:manage` (scope global) đã có trong `packages/access` từ Phase 1 và chỉ Admin/QA được cấp — Phase 5 dùng nguyên, không thêm capability.

| Vai trò | Hàng đợi | Lượt (đọc) | Thao tác lượt | Bằng chứng |
|---|---|---|---|---|
| Admin/QA (`server_queue:*`) | Xem toàn workspace; đổi thứ tự; vận hành lượt | Đầy đủ gồm làn, vị trí, giờ dự kiến | Có (`server_queue:manage`) | Tải lên + xem/tải xuống |
| Quản lý dự án / thành viên dự án (`schedule:read` + `request:read` trong dự án) | Không vào trang Hàng đợi (`403` API, menu ẩn) | Qua chi tiết yêu cầu/lịch: chỉ giờ, mode, trạng thái — **không** làn/vị trí/version | Không; hủy yêu cầu theo `request:cancel` trong dự án mình được phép qua endpoint hủy yêu cầu/lượt với cùng cổng chặn `in_progress` | Xem/tải xuống theo `request:read` |
| Viewer | Như thành viên ở quyền đọc | Như trên | Không | Xem/tải xuống |
| Ngoài phạm vi dự án | `403`/`404` theo quy ước module | `404` | `404` | `404` |

### 3.2 Máy trạng thái lượt và yêu cầu liên quan

Đúng đặc tả Hàng đợi Server §4: `queued → scheduled → in_progress → completed`, `in_progress → blocked → queued` (đưa lại), hủy từ `queued/scheduled/blocked` bằng lý do bắt buộc; hủy `in_progress` bị chặn. Yêu cầu tương ứng: `accepted` khi lượt ở bốn trạng thái đầu, `completed` khi lượt hoàn tất, `cancelled` khi lượt hủy. Không có đường nào sửa `status`/`queuePosition`/làn trực tiếp từ client — mọi thay đổi qua hành động ở §3.3 và scheduler.

### 3.3 Kịch bản chính

- **BB-01 Tiếp nhận:** QA tiếp nhận yêu cầu `server` đang `submitted` → yêu cầu `accepted`, tạo đúng một lượt `queued` ở cuối thứ tự, scheduler xếp chỗ trong cùng transaction; chi tiết yêu cầu hiện khối lượt (trạng thái, làn/giờ nếu đã xếp, mode/thời lượng cố định từ yêu cầu).
- **BB-02 Không xếp được:** hàng đầy trong `D+2` → lượt và mọi lượt sau nó ở `queued` chưa có chỗ; trang Hàng đợi có khu vực riêng “chưa có chỗ” cuối danh sách.
- **BB-03 Đổi thứ tự:** QA bấm lên/xuống tạo thứ tự nháp cục bộ → Xem trước thấy `moved/placed/unplaced` gồm lượt bị đẩy sang hôm sau và lượt mất chỗ → nhập lý do → Xác nhận. Người khác đã đổi trước (phiên bản cũ) → `409 SERVER_QUEUE_VERSION_CHANGED`, UI tải lại và bỏ nháp, không áp dụng một phần.
- **BB-04 Bắt đầu đúng điều kiện:** đủ bốn điều kiện §4.4 của đặc tả (đã đến giờ, đầu làn theo giờ dự kiến rồi vị trí, làn không bận). Thiếu điều kiện nào nút bị khóa kèm lý do cụ thể lấy từ dữ liệu lượt + máy chủ kiểm lại khi bấm.
- **BB-05 Vòng đời:** bắt đầu muộn neo lại giờ thực tế và dời các lượt sau; tạm dừng kèm lý do giải phóng làn cho lượt sau; đưa lại hàng vào cuối thứ tự; hoàn tất sớm kéo các lượt sau lên; yêu cầu tự `completed` kèm mốc thời gian/người.
- **BB-06 Hủy:** hủy lượt/yêu cầu kèm lý do khi chưa chạy → yêu cầu `cancelled`, các lượt sau dời lên; hủy khi `in_progress` → `409` không đổi gì.
- **BB-07 Bằng chứng:** tải PNG/JPEG/WebP/PDF ≤ 15 MiB (tối đa 20/lượt) khi `in_progress`/`blocked`/`completed`; sai magic bytes hoặc quá giới hạn bị từ chối kèm mã lỗi; quản lý dự án tải xuống được qua API có xác thực; danh sách không lộ khóa lưu trữ.
- **BB-08 Lịch:** trang Lịch hiện khung Server cạnh phiên QA (nhãn “Server” kèm chữ, không chỉ màu); member chỉ thấy giờ/mode/tên như §3.1. Đầu trang Lịch có dải theo dõi Server của ngày đang chọn (đang chạy/sắp chạy/chưa có chỗ/đã xong) cho mọi người được xem lịch, theo mẫu ServerMonitor của bản gốc; nút mở bảng vận hành hàng đợi chỉ hiện với người có `server_queue:read`.
- **BB-09 Thông báo:** QA nhận chuông “Yêu cầu Server mới ở dự án X” trong tối đa 30s khi đang mở tab; người tạo nhận “yêu cầu đã được tiếp nhận/xếp lịch”; người phụ trách phiên nhận khi phiên bị xếp/đổi giờ/hủy bởi người khác.

### 3.4 Biên dữ liệu và phủ định (mỗi dòng là một test)

| Nhóm | Trường hợp phải đúng |
|---|---|
| Validate Server (P5-01) | `test` + ≠360 → 400; `draft` ngoài 30–360/bước 30 → 400; sửa `mode`/`durationMinutes` khi đã `accepted` → 409/400 kèm `fieldErrors`; sửa bất kỳ trường khi lượt `in_progress` → 409 |
| Tiếp nhận | Accept `server` đã `accepted`/đã hủy → 409; accept hai lần đồng thời chỉ tạo đúng một lượt |
| Đổi thứ tự | `orderedRunIds` thiếu/thừa/trùng/lẫn lượt `in_progress`/`blocked` → `400 QUEUE_ORDER_INVALID`; lý do <3 hoặc >500 → 400; version cũ → 409 không ghi một phần |
| Bắt đầu | Chưa đến giờ / không phải đầu làn / làn bận → lần lượt `SERVER_RUN_NOT_DUE`, `SERVER_RUN_NOT_HEAD`, `SERVER_LANE_BUSY`; trạng thái không đổi |
| Revision | Mọi hành động lượt với `expectedRevision` cũ → `409 SERVER_RUN_REVISION_CONFLICT` kèm revision hiện tại |
| Bằng chứng | Sai magic bytes theo từng loại; >15 MiB; lượt thứ 21; tải lên khi `cancelled`; tải xuống bởi người ngoài phạm vi → 404; response không chứa `storageKey` |
| Đồng thời | 20 accept đồng thời: không trùng giờ cùng làn (I1), mỗi lượt một vị trí duy nhất; hai reorder cùng version: một thắng một 409; gửi lại `requeue` sau mất kết nối: không tạo vị trí trùng |
| Redaction | Member gọi `GET /server-queue` → 403; gọi `GET /schedule` → item Server không có khóa `lane`/`queuePosition`/`queueVersion` ở bất kỳ dạng nào; chi tiết lượt qua `request:read` lược bỏ các trường đó |

### 3.5 Thông báo: sự kiện và người nhận (P5-10 mở rộng)

| Sự kiện | Người nhận | Ghi chú |
|---|---|---|
| Yêu cầu tạo mới (mọi loại) | Mọi người có `request:accept` toàn cục (QA/Admin) | Gồm cả yêu cầu dự án thành viên quản lý? Không — chỉ triage toàn cục |
| Yêu cầu tiếp nhận/hoàn tất/hủy | Người tạo yêu cầu | Trừ khi tự thao tác |
| Phiên QA tạo/đổi giờ-đổi người/hủy | Người phụ trách phiên | Đổi chỉ ghi chú thì không báo |
| Lượt Server đổi lịch (được xếp chỗ, bị dời giờ/làn, mất chỗ) | Người tạo yêu cầu của lượt đó | Chỉ khi placement thực tế thay đổi trong lượt scheduler đó; `unchanged` không báo |
| Lượt Server bắt đầu/tạm dừng/hoàn tất/hủy | Người tạo yêu cầu | |
| Yêu cầu cấp tài khoản mới | Mọi Admin | |

## 4. Interface freeze

### 4.1 Dữ liệu — migration `0008_…` (không sửa migration đã áp dụng)

Quy ước repo: `char(36)` UUID ứng dụng sinh, `datetime(3)` UTC, `now` tiêm vào.

- **`server_runs`:** `id`, `request_id` FK `requests` **unique**, `project_id` FK, `mode enum(test,draft)`, `duration_minutes int`, `status enum(queued,scheduled,in_progress,blocked,completed,cancelled)`, `queue_position int null`, `planned_lane int null (1|2)`, `planned_start_at/planned_end_at datetime null`, `actual_start_at null`, `actual_end_at null`, `blocked_at null`, `blocked_reason varchar(500) null`, `revision int mặc định 1`, `created_at/updated_at`. CHECK: `queued/scheduled` có `queue_position`; `in_progress` có `actual_start_at` và không `queue_position`; `blocked` có `blocked_at/reason`; `completed` có `actual_end_at`; `cancelled` không kế hoạch. Index: `(status,queue_position)`, `(planned_lane,status,planned_start_at)`, `(project_id,status)`.
- **`server_queue_state`:** `id char(36)` hằng số D5-03, `version int mặc định 1`, `updated_at`. Một dòng duy nhất (service đảm bảo tồn tại).
- **`server_run_events`:** `id`, `run_id` FK, `request_id`, `actor_user_id null` (null = hệ thống/scheduler), `action varchar(32)` (`created|placed|rescheduled|unplaced|reordered|started|blocked|requeued|completed|cancelled`), `from_status null`, `to_status`, `reason varchar(500) null`, `snapshot json null` (chỉ `{lane,startsAt,endsAt}` trước/sau rút gọn — không nội dung bằng chứng), `created_at`. Index `(run_id,created_at,id)`.
- **`evidence_files`:** `id`, `run_id` FK, `request_id`, `project_id`, `storage_key varchar(255)` unique (không expose), `filename varchar(255)` đã làm sạch, `mime_type`, `size_bytes`, `sha256 char(64)`, `uploaded_by`, `created_at`. Index `(run_id,created_at)`.
- **`notifications`:** `id`, `user_id` FK mềm như các bảng khác, `kind varchar(48)`, `title varchar(255)`, `body varchar(500) null`, `target_type varchar(32)` (`request|qa_session|server_run|access_request`), `target_id char(36)`, `read_at null`, `created_at`. Index `(user_id,read_at,created_at)`, `(user_id,created_at)`. Xóa cứng sau này không thuộc MVP; danh sách API lấy tối đa 50 mục mới nhất.

`queue_position` được service duy trì liên tục `1..n` cho tập `queued/scheduled` trong transaction có khóa `server_queue_state` (append = max+1; reorder ghi lại toàn bộ; rời tập được nén lại).

### 4.2 Domain thuần — `packages/domain/src/server-queue.ts`

- `SERVER_QUEUE_POLICY` đóng băng đúng bảng đặc tả §2 (múi giờ `Asia/Ho_Chi_Minh`, cửa sổ 09:00–24:00, 2 làn, tầm `D+0..D+2`, nghỉ 15 phút, bước bắt đầu 5 phút).
- Kiểu vào: `PendingRun {id, requestId, durationMinutes, queuePosition}`, `ActiveRun {id, lane, plannedEndAt, actualStartAt}`.
- `scheduleServerQueue({now, policy?, pending, active}) → { placements: Placement[], unplacedRunIds: string[] }` với `Placement = {runId, lane, startsAt, endsAt}`; phần đuôi không xếp được không có trong `placements`. Thuật toán đúng §5.3 kể cả phá hòa làn 1, neo lượt đang chạy §5.6 và quy tắc không chen lên §5.4.
- `canTransitionServerRun(status, action)` bảng trạng thái §3.2 dạng dữ liệu thuần (dùng cả API lẫn web qua `@aether/domain`).
- Múi giờ: dùng `Intl` với `timeZone` như `schedule-model` phía web đã làm; không tự cộng 7 giờ. Domain test độc lập với múi giờ máy test (CI chạy UTC vẫn xanh).
- **Không** đưa policy vào `packages/contracts`; contracts chỉ chứa DTO.

### 4.3 Contracts — file mới `packages/contracts/src/server-queue.ts` (+ `notifications.ts`, export ở `index.ts`)

- `serverRunStatusSchema`, `serverRunSchema` (DTO đầy đủ cho người có `server_queue:read`: kèm `queuePosition/plannedLane` nullable theo trạng thái, `revision`), `serverRunPublicSchema` (bản lược bỏ 3 trường hàng đợi cho `request:read`). Không dùng `.nullable()` lấp liếm: hai schema riêng như nguyên tắc hợp đồng.
- `serverQueueQuerySchema {from,to}` ISO, khoảng ≤93 ngày (dùng lại kiểm tra của `scheduleQuerySchema`). `serverQueueResponseSchema {queueVersion, from, to, computedAt, runs[]}` — `runs` gồm lượt thuộc khoảng: `scheduled/in_progress` chồng khoảng, `queued` chưa xếp (kèm vị trí), `blocked`, và `completed/cancelled` nếu hoàn tất/hủy trong khoảng.
- Đổi thứ tự: `reorderPreviewSchema {orderedRunIds: uuid[] min 1}`; `reorderConfirmSchema {orderedRunIds, expectedQueueVersion: int dương, reason trim 3–500}` đều `.strict()`. Response preview/confirm dùng chung `queueReorderResultSchema {baseVersion, resultVersion, computedAt, placements[], changes[{runId,kind moved|unchanged|placed|unplaced,before,after}], unplacedRunIds}` đúng mẫu đặc tả §7.2.
- Hành động lượt: `startServerRunSchema {expectedRevision}`, `blockServerRunSchema {expectedRevision, reason 3–500}`, `requeueServerRunSchema {expectedRevision}`, `completeServerRunSchema {expectedRevision}`, `cancelServerRunSchema {expectedRevision, reason 3–500}`. Response thao tác: `{run, queueVersion, placements}` (kế hoạch mới của lượt còn chờ) để UI khỏi tải lại toàn bộ khi không cần.
- Bằng chứng: `evidenceFileSchema` (metadata không `storageKey`), `evidenceListResponseSchema {items}`.
- Lịch: `scheduleItemSchema` thành **union phân biệt theo `kind`** — nhánh `qa` giữ nguyên như Phase 4; nhánh `server` gồm `{kind:'server', runId, requestId, requestTitle, project, startsAt, endsAt, mode, status}` (không làn/vị trí/version theo D5-06).
- Thông báo: `notificationKindSchema`, `notificationSchema`, `notificationListResponseSchema {items, unreadCount}`, body đánh dấu đã đọc rỗng/`{ids}` (chọn một endpoint: `POST /notifications/:id/read` và `POST /notifications/read-all`).
- Mã lỗi mới (đều có thông điệp tiếng Việt trong `apiErrorMessages`): `SERVER_RUN_NOT_FOUND` 404, `SERVER_RUN_REVISION_CONFLICT` 409, `SERVER_RUN_STATE_CONFLICT` 409, `SERVER_RUN_NOT_DUE` 409, `SERVER_RUN_NOT_HEAD` 409, `SERVER_LANE_BUSY` 409, `SERVER_QUEUE_VERSION_CHANGED` 409, `QUEUE_ORDER_INVALID` 400, `EVIDENCE_TYPE_NOT_ALLOWED` 400, `EVIDENCE_TOO_LARGE` 400, `EVIDENCE_LIMIT_REACHED` 409, `EVIDENCE_UPLOAD_FAILED` 502.

### 4.4 API — module `apps/api/src/modules/server-queue/`

Cấu trúc `{routes, service, queries, storage?, index}.ts` như các module khác; route mỏng, toàn bộ SQL trong `queries.ts`, service giữ transaction/kiểm quyền/máy trạng thái. `FileStorage` (D5-07) khai báo ở `apps/api/src/lib/storage.ts`, composition root tiêm driver local; service bằng chứng không biết đường dẫn đĩa.

**Giao diện nối requests (D5-04)** — `server-queue/index.ts` export:

```ts
export interface ServerQueueHooks {
  acceptServer(tx, ctx: {request, actorUserId, now, httpRequestId, itemsToNotify}): Promise<void>;
  cancelServer(tx, ctx: {request, actorUserId, reason, now, httpRequestId}): Promise<{run}>;
}
```

`RequestsService` nhận hooks qua deps (composition root ở `apps/api/src/app/modules.ts` nối vào). Accept/cancel loại `server` mở transaction bằng cách **khóa `server_queue_state` trước** rồi mới khóa request — thứ tự khóa thống nhất cho mọi đường ghi hàng đợi. `createRun` trong hook: khóa singleton → kiểm yêu cầu `submitted` (đã kiểm ở requests) → thêm cuối (`max(queue_position)+1`) → chạy scheduler thuần trên toàn pending → ghi placement + event cho lượt mới (`created`, và `placed` nếu được xếp ngay) + event `placed/rescheduled/unplaced` cho các lượt đổi placement + notification theo §3.5 → tăng `version`.

| Method & path | Quyền | Ghi chú freeze |
|---|---|---|
| `GET /server-queue` | `server_queue:read` | Trả `queueVersion` hiện tại; chạy scheduler “ảo” với `now` hiện tại để hiển thị kế hoạch tươi nhưng **không ghi** (đúng §5.7: thời gian trôi không tự ghi) |
| `POST /server-queue/reorder/preview` | `server_queue:manage` | Không khóa ghi, không tăng version (§6.3 đặc tả) |
| `POST /server-queue/reorder` | `server_queue:manage` | Khóa singleton; kiểm `expectedQueueVersion`; xác thực hoán vị toàn bộ tập chờ |
| `GET /server-runs/:id` | `server_queue:read` hoặc `request:read` trong phạm vi | Hai DTO theo quyền (D5-06 phía chi tiết) |
| `POST /server-runs/:id/start|block|requeue|complete` | `server_queue:manage` | Đủ điều kiện §4.4 cho start; mọi thao tác chạy lại scheduler trong cùng tx |
| `POST /server-runs/:id/cancel` | `request:cancel` theo phạm vi của yêu cầu | Chặn `in_progress`; dùng chung đường hủy với `POST /requests/:id/cancel` loại server |
| `GET /server-runs/:id/evidence` | `request:read` trong phạm vi | |
| `POST /server-runs/:id/evidence` | `server_queue:manage` | multipart; thứ tự: kiểm trạng thái + magic bytes + size → ghi file → insert metadata trong tx; insert lỗi thì xóa file vừa ghi |
| `GET /evidence/:id/download` | `request:read` trong phạm vi | Stream qua API, `Content-Disposition: attachment` với tên đã làm sạch |
| `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all` | Đã đăng nhập | Chỉ dữ liệu của chính người dùng |

Scheduler chạy lại (trong tx) sau: accept, reorder confirm, start, block, requeue, complete, cancel. Ghi placement: lượt `queued` có chỗ → `scheduled` + event; `scheduled` đổi làn/giờ → event `rescheduled` với snapshot trước; mất chỗ → về `queued` xóa làn/giờ + event `unplaced`. `queueVersion` chỉ tăng khi tập chờ/thứ tự/placement/trạng thái neo thay đổi (§6.1 đặc tả); đọc, tải bằng chứng, sửa mô tả không tăng.

Thông báo được ghi bởi helper dùng chung `apps/api/src/lib/notifications.ts` (`notifyUsers(tx, userIds, kind, title, target)`) gọi trong tx của requests/sessions/server-queue/access-requests; loại trừ chính actor. Sinh OpenAPI lại sau mỗi increment chạm API bằng lệnh hiện có.

### 4.5 Web — feature mới `apps/web/src/features/server-queue/`

- `api.ts`: hàm gọi API + query key `['server-queue', params]`, `['server-run', id]`, `['evidence', runId]`, `['notifications']`; mutation thành công invalidate `server-queue`, `schedule`, `request(s)`, `notifications` liên quan. Riêng query thông báo đặt `refetchInterval: 30_000` (mặc định nền của React Query không poll khi tab ẩn).
- Trang Hàng đợi (`routes/_app/server-queue.tsx`, capability `server_queue:read`, navGroup “Công việc”): tiêu đề ngày + điều hướng ngày/hôm nay; desktop trục 09:00–24:00 hai làn với vạch “bây giờ” khi xem hôm nay theo giờ VN; mobile (dưới `lg`) danh sách theo ngày/làn thay trục ngang (bài học mật độ Phase 4); khu “chưa có chỗ” riêng cuối trang; nút lên/xuống từng lượt chờ (vùng chạm 44px ở mobile) tạo thứ tự nháp; hộp thoại Xem trước (thay đổi trước→sau, bị đẩy hôm sau, mất chỗ, ô lý do) rồi Xác nhận; `409` version → thông báo + tải lại + bỏ nháp.
- Khối lượt trong chi tiết yêu cầu `server` (thay vị trí khối Phiên QA): trạng thái lượt, mode/thời lượng, làn/giờ dự kiến, các nút hành động theo trạng thái + quyền kèm lý do khóa (chưa đến giờ/chưa phải đầu lượt/làn bận), hủy kèm lý do, lịch sử lượt rút gọn, mục Bằng chứng (danh sách, tải, tải lên khi đủ điều kiện). Sửa yêu cầu: `mode`/`durationMinutes` khóa sau `submitted`, mọi trường khóa khi lượt `in_progress` (lấy trạng thái từ khối lượt, không bịa).
- Lịch: item Server hiển thị chip có chữ “Server” + giờ + mã dự án (không màu thuần), bấm tới chi tiết yêu cầu; member không thấy dữ liệu lane vì API không trả. Đầu trang Lịch (mọi dạng xem) có dải “Server trong ngày” theo ngày đang chọn, nhóm lượt từ dữ liệu `/schedule` đã redaction thành đang chạy/sắp chạy/chưa có chỗ/đã xong (không làn/vị trí với bất kỳ ai — làn chỉ xem ở trang Hàng đợi theo D5-06); nút “Mở bảng Hàng đợi” chỉ hiện với `server_queue:read`, mở `/server-queue` với ngày đang chọn được chọn sẵn. Theo dõi nằm ở Lịch như bản gốc; đổi thứ tự, bắt đầu/dừng lượt là việc của trang Hàng đợi riêng vì bề mặt đó cần trục làn, phiên bản hàng đợi và trạng thái thao tác mà lưới lịch không chứa được (và member xem lịch không được thấy).
- Chuông thông báo trong `components/layout/app-header.tsx`: nút chuông + badge chưa đọc (ẩn khi 0), `Popover` danh sách mới nhất, đánh dấu đã đọc khi mở/mở từng mục, bấm mục điều hướng tới target; loading/empty/error đầy đủ như các pattern khác.
- Home: widget B3 mở rộng — QA/Admin thấy số lượt Server hôm nay (`scheduled`+`in_progress` theo giờ VN); không thêm widget mới ngoài phạm vi này.

Pattern/primitive chỉ thêm khi màn hình dùng thật: `ServerRunStatusBadge` vào `components/patterns/status-badge.tsx` (cạnh các badge hiện có); `Popover` đã có từ Phase 2.

### 4.6 Bản đồ điểm chạm (đọc một lần, không rà lại)

| Nơi | Thay đổi |
|---|---|
| `packages/domain/src/requests.ts` | `canTransitionRequest` accept: mở cho `server` + `submitted` (test cập nhật) |
| `packages/contracts/src/sessions.ts` | `scheduleItemSchema` → union theo `kind` |
| `apps/api/src/modules/requests/service.ts` | Accept/cancel loại `server` gọi hook (D5-04); sửa chặn khi lượt `in_progress` (D5-11) |
| `apps/api/src/modules/sessions/service.ts` | `getSchedule` thêm item Server theo D5-06 (chỉ đọc lượt chồng khoảng, đã redaction ở query) |
| `apps/api/src/modules/identity` (access-requests) | Ghi notification cho Admin khi có yêu cầu cấp mới |
| `apps/api/src/app/modules.ts` | Nối hooks + đăng ký module server-queue + tiêm `FileStorage` |
| `packages/db/src/seed.ts` | Mẫu lượt các trạng thái ở 5G |
| `apps/web/src/app/navigation.ts` | Mục Hàng đợi sinh từ route metadata như các mục khác (không sửa tay) |
| `apps/web/src/features/home/home-page.tsx` | Widget lượt hôm nay |

### 4.7 Ngoài phạm vi (không dựng khung)

Adapter/extension GTOP (đặc tả §11 để sau MVP), chạy lượt tự động theo giờ, websocket/SSE, email/SeaTalk, nhiều lượt cho một yêu cầu, retest, gán lượt cho nhiều người, sửa policy qua UI, xóa bằng chứng, signed URL tải file. Mỗi mục muốn làm phải có đặc tả và phase riêng (roadmap §14).

## 5. Kế hoạch increment

Mỗi increment: test đỏ ở biên mới trước → implement tối thiểu → `pnpm check` + `pnpm build` xanh → integration MySQL thật khi chạm API → sinh OpenAPI đối chiếu. Dừng cho người dùng xem ở cuối mỗi increment chạm UI.

### 5A — Nền: domain + contracts + migration (P5-02 nền)

- `packages/domain/src/server-queue.ts` (policy thuần + scheduler + máy trạng thái lượt) với 24 tình huống §12.1 và property test I1–I4/I6–I8; test máy trạng thái yêu cầu cập nhật accept `server`.
- Contracts `server-queue.ts` + `notifications.ts` + union lịch; mã lỗi/audit action mới (`server_run.*`, `server_queue.reordered`, `evidence.uploaded`).
- Migration `0008` năm bảng §4.1.
- **Không làm:** chưa route/service/UI nào.

### 5B — API lõi hàng đợi (P5-01, P5-03)

- Module `server-queue` (trừ bằng chứng): hook accept/cancel nối requests, `GET /server-queue` (kế hoạch tươi không ghi), reorder preview/confirm, start/block/requeue/complete/cancel với điều kiện §4.4, event + audit + notification cho lượt/người tạo.
- Integration: bộ §12.2 của đặc tả (20 accept đồng thời, reorder đua version, start sai điều kiện, hủy khi đang chạy, requeue gửi lại), phủ định quyền §3.1, chặn sửa khi `in_progress` (D5-11).
- **Không làm:** chưa bằng chứng, chưa trang Hàng đợi.

### 5C — Web hàng đợi + chi tiết lượt + lịch (P5-04, P5-08)

- Feature `server-queue`: trang Hàng đợi (trục giờ desktop, danh sách mobile, thứ tự nháp bằng nút lên/xuống, dialog xem trước), khối lượt trong chi tiết yêu cầu, item Server trên Lịch, widget Home lượt hôm nay.
- Sửa mẫu §10.2 đặc tả hàng đợi theo D5-08 (bỏ kéo-thả/chuyển làn) trong cùng increment.
- Kiểm tay 360/768/1440 + bàn phím cho luồng đổi thứ tự và vận hành lượt.

### 5D — Bằng chứng (P5-07)

- `FileStorage` + driver local, `@fastify/multipart`, upload/download/list đúng §3.4 ngạch bằng chứng; UI tải lên/xem/tải xuống trong khối lượt.
- Integration: magic bytes từng loại, quá size/số lượng, tải lên khi `cancelled`, IDOR tải xuống, response không lộ `storageKey`.

### 5E — Chuông thông báo (P5-10 mở rộng)

- API thông báo (list/unread/read) + ghi notification từ requests/sessions/access-requests theo bảng §3.5 (phần lượt đã ghi từ 5B).
- Chuông topbar + popover + polling 30s; kiểm tay thông báo chạy chéo hai tài khoản dev.

### 5F — Redaction và lịch chéo (P5-06 phần lịch, P5-08 chốt)

- Phủ định chéo: member thấy khung Server trên lịch qua `schedule:read`, gọi API hàng đợi 403, chi tiết lượt lược bỏ trường hàng đợi; QA thấy làn ở trang Hàng đợi nhưng không ở `/schedule`.
- Seed lượt mẫu các trạng thái phục vụ checklist (ghi rõ dữ liệu dev, idempotent).

### 5G — Nghiệm thu và tài liệu (P5-09)

- Ma trận §6 đầy đủ; checklist UI thủ công §12.3 đặc tả hàng đợi ở 360/768/1440px; sửa lỗi P0/P1 phát sinh; cập nhật CHANGELOG, roadmap (đánh dấu gate khi đủ), `domain-map`/`ui-foundation` nếu tên route/pattern lệch.
- **Exit gate Phase 5:** đúng roadmap §8 — bất biến I1–I12 có test tự động; luồng trọn vẹn tiếp nhận → xếp lịch → đổi thứ tự xem trước → xác nhận → bắt đầu → tạm dừng → đưa lại → hoàn tất → bằng chứng đạt ở API integration + checklist UI; không hủy/di chuyển được lượt đang chạy; scheduler không phụ thuộc đồng hồ hệ thống/DB; người chỉ có `schedule:read` không nhận trường hàng đợi nhạy cảm ở bất kỳ response nào.

## 6. Ma trận kiểm thử và truy vết

| Kiểm thử | Loại | Ánh xạ |
|---|---|---|
| Scheduler 24 tình huống + bất biến + xác định | Unit/property `packages/domain` | P5-02, I1–I8 |
| Contracts strict, union lịch, reorder body | Unit `packages/contracts` | P5-03, P5-08 |
| Accept đồng thời, reorder đua version, start đủ điều kiện, hủy chạy | API integration MySQL | P5-03, P5-06, I9–I10 |
| Bằng chứng magic/size/quyền/IDOR | API integration | P5-07 |
| Redaction lịch + chi tiết lượt theo quyền | API integration + component nhẹ | P5-08, I11 |
| Thông báo đúng người nhận, không tự báo, đã đọc | API integration + kiểm tay 2 tài khoản | P5-10 mở rộng |
| UI hàng đợi/lượt/bằng chứng/chuông | Component nhẹ + checklist tay 360/768/1440 | P5-04, P5-09 |

Không Playwright/E2E browser như chủ trương đã chốt ở các phase trước.

## 7. Review Focus — rủi ro spec dễ bỏ sót nhất

1. **Thứ tự khóa làm deadlock:** mọi đường ghi hàng đợi khóa `server_queue_state` trước; accept/cancel qua requests cũng vậy (D5-04). Test đồng thời 5B là cổng.
2. **`queuePosition` lệch sau khi rời tập:** nén lại liên tục trong cùng tx đã khóa; scheduler chỉ tin thứ tự này.
3. **Lịch tươi nhưng không ghi:** `GET /server-queue` tính lại hiển thị theo `now` mà không lưu — UI phải phân biệt “kế hoạch hiển thị” với bản đã lưu khi đối chiếu preview.
4. **Rò lane qua `/schedule`:** union item Server không chứa trường lane từ schema (D5-06); test phủ định quét mọi khóa lạ trong response của member.
5. **Bằng chứng mồ côi:** ghi file trước insert metadata; lỗi insert phải xóa file đi kèm, ngược lại lỗi ghi file không tạo metadata (đúng mẫu §8.2 `EVIDENCE_UPLOAD_FAILED`).
6. **Thông báo spam:** chỉ báo lượt thực sự đổi placement; test reorder không đổi giờ của lượt nào thì không có notification `moved`.
7. **Sửa yêu cầu khi đang chạy:** cổng ở service phía máy chủ, không chỉ khóa form (D5-11).

## 8. Definition of Done

- Ma trận §6 xanh trên MySQL thật; `pnpm check`, `pnpm build` xanh; OpenAPI sinh lại không lệch.
- Checklist UI 360/768/1440 và bàn phím đã chạy cho Hàng đợi, chi tiết lượt, bằng chứng, chuông; phần chưa kiểm chứng nêu rõ.
- Không seam sống song song: khối lượt là nơi duy nhất hiển thị/vận hành lượt; `main` chỉ nhận code khi đạt exit gate 5G.
- Tài liệu đồng bộ trong đúng increment (đặc tả hàng đợi §10.2 tại 5C; CHANGELOG từng increment chạm người dùng; roadmap chỉ đánh dấu đạt ở 5G).

## 9. Thứ tự thực hiện và phụ thuộc

5A → 5B là mạch nền. 5C phụ thuộc 5B (API hàng đợi) và 5A (contracts); 5D phụ thuộc 5B; 5E phụ thuộc 5B (ghi notification lượt) nhưng phần requests/sessions/access-request có thể làm ngay sau 5A; 5F phụ thuộc 5B+5C; 5G cuối. Không bắt đầu increment sau khi increment trước chưa xanh ở biên của nó.

## 10. Tài liệu phải đồng bộ theo increment

- Ngay khi chốt tài liệu này: roadmap P5-10 mở rộng theo D5-09 và liên kết tới tài liệu này ở đầu mục Phase 5.
- Ở 5C: đặc tả Hàng đợi Server §10.2 (D5-08), `ui-foundation` (pattern `ServerRunStatusBadge`, trang Hàng đợi), `domain-map` (route `/server-queue`).
- Ở 5G: CHANGELOG mục Phase 5, trạng thái roadmap theo exit gate.

## 11. Ngoài phạm vi Phase 5

Adapter extension/GTOP (§4.7), websocket/SSE, thông báo ngoài (email/SeaTalk), tự động bắt đầu lượt, nhiều lượt cho một yêu cầu, chỉnh sửa policy qua giao diện, driver object storage production, xóa bằng chứng, tải file bằng signed URL, lịch ngày lễ. Mỗi mục muốn làm phải có đặc tả và phase riêng theo roadmap §14.

## 12. Kết quả triển khai (chốt sau 5A–5G)

- **Exit gate đạt ở mức “đạt thực tế”** như các phase trước: bất biến I1–I12 có test tự động (scheduler property test cho I1–I4/I6–I8, deterministic I7; integration đồng thời cho I9–I10; phủ định chéo cho I11 kể cả snapshot lịch sử lượt; event/audit nguyên tử trong cùng transaction cho I12); luồng trọn vẹn tiếp nhận → xếp lịch → đổi thứ tự xem trước/xác nhận → bắt đầu → tạm dừng → đưa lại → bắt đầu lại → hoàn tất → bằng chứng đạt ở API integration. Kiểm tra bằng mắt bằng bàn phím sâu và nghiệm thu nghiệp vụ để ở UAT Phase 6.
- **D5-08 đã áp dụng thực tế**: đổi thứ tự bằng nút lên/xuống ở cả chuột/cảm ứng/bàn phím, không kéo-thả hay chọn làn trực tiếp; đặc tả Hàng đợi §10.2 và bản đồ sản phẩm đã đồng bộ ở 5G.
- **Vận hành black-box đúng D5-12**: QA tự chạy công cụ ngoài rồi xác nhận Bắt đầu/Hoàn tất trên web; `actualStartAt/actualEndAt` là mốc xác nhận, UI ghi rõ điều này ở khối lượt và thẻ hàng đợi.
- **Hai điểm lệch kỹ thuật đã sửa trong phase**: (1) scheduler ban đầu khóa cứng UTC+7 — đã chuyển sang tính theo `policy.timeZone` bằng `Intl` kèm test múi giờ khác trong đợt audit 5E; (2) lịch sử lượt rò snapshot chứa làn cho người chỉ có `request:read` — đã vá redaction đệ quy và có phủ định chéo ở 5F.
- **Upload bằng chứng chịu tải đúng+rủi ro stream**: tầng đếm kích thước phía service chặn file >15 MiB trước khi plugin multipart kịp cắt âm thầm tại giới hạn; tap dùng async generator để pipeline hủy sạch khi vượt giới hạn hoặc lỗi nguồn.
- **Không tách package mới**: ranh giới domain thuần/contracts/API theo module/web theo feature giữ nguyên; ứng viên tách duy nhất ghi nhận là tách service bằng chứng khỏi `server-queue/service.ts` trong cùng module khi file lớn hơn nữa (chưa đáng làm ở MVP).
- **Checklist UI 5G**: Edge headless qua CDP với phiên dev ở 360/768/1440px cho Hàng đợi, Lịch, Home và chi tiết yêu cầu Server — không tràn ngang, không lỗi console, mọi control có tên truy cập được (sau khi gắn nhãn cho ô chọn tệp); sửa một lỗi cắt badge trong khối trục làn phát hiện qua ảnh chụp. Ảnh chụp và script kiểm tra nằm trong `.local/` (không commit).
