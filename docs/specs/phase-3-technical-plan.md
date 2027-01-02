# Đặc tả và kế hoạch kỹ thuật Phase 3 — Yêu cầu QA

- **Phiên bản:** 1.0
- **Trạng thái:** Đã triển khai 3A–3G (2027-01-02), xem kết quả chốt ở §11. Khi một quyết định trong tài liệu này được duyệt, nó thắng các đoạn mâu thuẫn đã chỉ rõ ở §2 và phải được đồng bộ ngược vào tài liệu nguồn ở các increment tương ứng (§10).
- **Liên quan:** [Roadmap Phase 3](../roadmap.md), [Đặc tả yêu cầu & lịch QA](requests-and-qa-schedule.md), [Ma trận quyền](../product/access-matrix.md), [Bản đồ sản phẩm](../product/domain-map.md), [Nền tảng giao diện](ui-foundation.md), [Kế hoạch kỹ thuật Phase 2](phase-2-technical-plan.md), [Kiến trúc](../architecture/sad.md)
- **Story:** P3-01 … P3-08

## 1. Mục tiêu và cách đọc tài liệu này

Phase 3 xây nghiệp vụ lõi đầu tiên trên nền Phase 2: **yêu cầu** loại `qa` và `server` trong phạm vi một dự án — tạo, danh sách theo quyền, chi tiết, sửa, hủy, tiếp nhận, hoàn tất (loại `qa`), lịch sử thay đổi. Loại `server` ở Phase 3 chỉ tạo và hủy; tiếp nhận/xếp hàng thuộc Phase 5.

Tài liệu này là **hybrid** theo đúng tiền lệ Phase 2, cộng lớp black-box để chống bỏ sót:

1. **Black-box (§3):** hành vi quan sát được theo vai trò — đúng/sai quyền, chuyển trạng thái, biên dữ liệu, đồng thời, trạng thái UI. Đây là phần dùng để viết test và checklist nghiệm thu; không nhắc hàm hay file.
2. **Interface freeze (§4):** các điểm hai đầu (BE/FE, contract/DB) phải khớp nhau ngay từ đầu — tên schema, trường DTO, mã lỗi và `details`, chữ ký hàm thuần, bảng/index, route và query key. Người implement viết thân hàm theo TDD trong từng increment (§5), không tự đổi các interface đã chốt.
3. **Increment (§5):** mỗi đợt có deliverable chạy được, test ở biên mới, `pnpm check`/`pnpm build`, OpenAPI không lệch, và bằng chứng kiểm chứng ghi theo đợt như Phase 2.

Thứ tự ưu tiên khi các nguồn lệch nhau: roadmap quyết định **phạm vi/gate**; đặc tả yêu cầu quyết định **nghiệp vụ**; ma trận quyền quyết định **ai được làm gì**; đặc tả UI quyết định **hiển thị**; tài liệu này quyết định **cách triển khai và các điểm hai nguồn còn mâu thuẫn** (§2). Luật cứng trong `AGENTS.md` (contract trước, không SQL ngoài query của module, không import xuyên feature, không thêm `any`, chỉ pattern khi có màn hình dùng thật) thắng mọi đề xuất trong này.

## 2. Quyết định đã chốt (Decision log)

Các fork dưới đây đã được chọn trong tài liệu này thay vì để mở. Đổi một quyết định phải sửa cả bảng trắng đen này và test tương ứng.

| ID | Vấn đề | Quyết định | Hệ quả phải có |
|---|---|---|---|
| D3-01 | Tiếp nhận `server` ở Phase 3 hay 5 | `POST /requests/:id/accept` ở Phase 3 chỉ áp dụng loại `qa`. Gọi accept cho loại `server` trả **409 `REQUEST_STATE_CONFLICT`** | UI detail loại `server` ở `submitted` không hiện nút Tiếp nhận; hiện ghi chú “tiếp nhận và xếp hàng đợi Server thuộc giai đoạn hàng đợi”. Test phủ định ở 3C. Đoạn §1.4 đặc tả yêu cầu sẽ được sửa ở 3A (§10) |
| D3-02 | Hoàn tất `qa` cần phiên đã hoàn tất, nhưng phiên là Phase 4 | Migration 3A tạo **bảng `qa_sessions` tối thiểu** (§4.1) chỉ để cổng complete, seed và test dùng; **không** có route/service phiên nào ở Phase 3. Phase 4 thêm sự kiện phiên bằng migration tiếp theo, không sửa migration này | Complete chạy được thật ở Phase 3 khi có fixture/seed phiên `completed`; dữ liệu người dùng thật trước Phase 4 luôn nhận lý do chặn đọc được từ `details` (§4.2), không phải nút chết im lặng |
| D3-03 | Chi tiết theo loại: bảng riêng hay chung | **Một bảng `requests`** với cột nullable của từng loại + `CHECK` (§4.1) | List/facet không JOIN bảng chi tiết; Phase 5 gắn lượt chạy vào `requests.id` |
| D3-04 | Bốn route trùng (global + theo dự án) | Route global là canonical cho detail/edit; route theo dự án là **vỏ mỏng** preset phạm vi, dùng chung feature (§4.5) | Một form, một detail, một list component; khác nhau chỉ ở scope + link quay lại |
| D3-05 | Facet count, sort, “của tôi”, `openOnly` | **Đưa vào Phase 3** trong cùng list contract (§3.3, §4.2), tính ở server sau khi áp scope | UI không lọc ở client; facet không được rò số của dự án ngoài quyền |
| D3-06 | `DetailDrawer` nghiệp vụ | Phase 3 làm **trang chi tiết**; không dựng drawer | Deep link/copy link hoạt động; drawer chỉ thêm khi Phase 5 có màn hình cần thật |
| D3-07 | Idempotency cho tạo yêu cầu | **Không** có ở Phase 3 (idempotency thuộc tạo phiên ở Phase 4 theo đặc tả) | FE disable nút gửi khi đang gửi; server validate strict. Đánh giá lại ở Phase 4 khi đã có mẫu khóa |
| D3-08 | Tìm không dấu | Chấp nhận black-box “tìm `kiem thu` khớp `Kiểm thử`”. 3A kiểm chứng collation của DB hiện tại bằng integration test; nếu trượt, thêm cột `title_normalized` do service ghi từ hàm thuần của domain, có index | Không cột normalized thừa nếu collation accent-insensitive đã đúng; test là cổng quyết định |
| D3-09 | Dự án archived | Người không phải Admin: mọi thứ thuộc dự án archived **không thấy** (list/detail/history/mutation → 404 như ngoài phạm vi). Admin xem được để quản trị nhưng **mọi mutation vẫn bị chặn 409 `PROJECT_ARCHIVED`** cho đến khi dự án được khôi phục | Phủ định ở 3C cho cả list lẫn mutation bằng Admin |
| D3-10 | Hoàn tất dùng capability nào | Giữ nguyên đặc tả hiện tại: `request:accept` cho cả accept và complete; **không** thêm capability mới ở Phase 3 | Không đổi `/me`/access ở Phase 3; nếu muốn tách `request:complete` thì là thay đổi ma trận quyền riêng, ngoài phạm vi này |
| D3-11 | Tìm kiếm trong Command Palette, đếm badge sidebar, thao tác hàng loạt, nháp tự lưu | **Ngoài Phase 3**, ghi ở §11 | Không có endpoint/màn hình nào cho các mục này trong Phase 3 |

## 3. Đặc tả black-box

### 3.1 Vai trò và phạm vi (nguồn: ma trận quyền, capability đã có ở `packages/access`)

Không thêm capability. `request:read/create/update/cancel/accept` đã tồn tại và đã có test ở Phase 1; Phase 3 chỉ dùng.

| Vai trò | Tạo | Đọc danh sách | Sửa / hủy | Tiếp nhận, hoàn tất |
|---|---|---|---|---|
| Admin | Mọi dự án active | Toàn cục + mọi dự án; archived chỉ-đọc | Mọi yêu cầu (trừ archived, xem D3-09) | Có |
| QA | Mọi dự án active | Toàn cục + mọi dự án active | Mọi yêu cầu trong phạm vi đọc | Có |
| Quản lý dự án | Dự án mình | Chỉ dự án mình; không thấy menu `/requests` toàn cục | Mọi yêu cầu trong dự án mình theo điều kiện trạng thái (§3.2) | Không |
| Thành viên dự án | Dự án mình tham gia | Chỉ dự án mình | **Chỉ yêu cầu do mình tạo và đang `submitted`** | Không |
| Người chỉ xem (viewer) | Không | Chỉ dự án mình tham gia | Không | Không |

Quy tắc chung: ngoài phạm vi đều trả **404** (không xác nhận tồn tại), thiếu capability trong phạm vi đọc được trả **403**. Quyền ở UI chỉ điều khiển hiển thị theo `/me` + `can()`; API kiểm tra lại từng request.

### 3.2 Máy trạng thái

```text
              accept (qa)                 complete
  submitted ──────────────► accepted ──────────────► completed
      │                        │
      │ cancel                 │ cancel
      ▼                        ▼
  cancelled                  cancelled
```

| Hành động | Từ → Đến | Ai | Điều kiện thêm | Lỗi khi vi phạm |
|---|---|---|---|---|
| Tạo | — → `submitted` | `request:create` trong dự án active | Validate theo loại (§3.4) | 400 `VALIDATION_ERROR` (+ `details.fieldErrors` khi bị chặn ở service) |
| Tiếp nhận | `submitted` → `accepted` | QA/Admin | Chỉ loại `qa` (D3-01) | `server`: 409 `REQUEST_STATE_CONFLICT` |
| Hoàn tất | `accepted` → `completed` | QA/Admin | Loại `qa`; ≥1 phiên `completed` và 0 phiên `scheduled` (D3-02) | 409 `REQUEST_COMPLETION_INCOMPLETE` kèm số đếm trong `details` |
| Hủy | `submitted`/`accepted` → `cancelled` | `request:cancel` | Lý do 3–500 ký tự; loại `qa` bị chặn khi đã có phiên `completed` | 409 `REQUEST_CANCEL_BLOCKED`; thiếu lý do → 400 |
| Sửa | giữ trạng thái | `request:update` | Chỉ field được phép theo trạng thái/loại (bảng dưới) | 409 `REQUEST_STATE_CONFLICT` hoặc 400 theo trường |
| Mọi thao tác ghi | — | — | `expectedRevision` phải khớp | 409 `REQUEST_REVISION_CONFLICT` kèm `currentRevision`, `currentStatus`; **không** thay đổi dữ liệu nào |

Sửa field theo trạng thái: `title`, `description`, `priority` sửa được ở `submitted`/`accepted`; `estimatedMinutes` (loại `qa`) sửa đến khi kết thúc; `mode`/`durationMinutes` (loại `server`) chỉ ở `submitted`. `kind`, `projectId`, `requesterId`, `status` không bao giờ sửa trực tiếp — gửi lên bị schema strict từ chối hoặc service từ chối kèm `fieldErrors`. Hai trạng thái cuối không mở lại (không có thao tác reopen).

Hủy loại `qa` đang `accepted` ở Phase 3 **chưa** hủy phiên theo (chưa có API phiên); ghi chú này có trong dialog xác nhận và được implement cascade ở Phase 4. Không giả vờ đã hủy phiên.

### 3.3 Kịch bản chính

- **BB-01 Tạo QA:** thành viên tạo yêu cầu `qa` hợp lệ từ tab dự án → `submitted`, `priority` mặc định `normal`, xuất hiện đầu danh sách “đang mở” theo sort mặc định, có sự kiện `created` và audit.
- **BB-02 Tạo Server:** tạo `draft` 90 phút hợp lệ → `submitted` kèm `mode`,`durationMinutes`; không tạo lượt chạy nào ở Phase 3.
- **BB-03 Triage toàn cục:** QA mở `/requests` → thấy yêu cầu của mọi dự án active, facet “Chờ tiếp nhận” khớp số thật, chuyển tab QA/Server giữ nguyên tìm kiếm/facet/sort trên URL.
- **BB-04 Tiếp nhận:** QA bấm Tiếp nhận trên chi tiết `qa` đang `submitted` → `accepted`, ghi `acceptedAt/By`, timeline có sự kiện, danh sách tự cập nhật số đếm.
- **BB-05 Hoàn tất:** với phiên fixture `completed` và không còn `scheduled`, QA hoàn tất → `completed`; thiếu một trong hai điều kiện → 409 kèm lý do bằng số, trạng thái không đổi.
- **BB-06 Hủy:** hủy kèm lý do → `cancelled`, lý do hiện trong timeline và chi tiết; hủy lần hai → 409 xung đột trạng thái.
- **BB-07 Sửa đúng quyền:** người tạo sửa tiêu đề khi `submitted` → revision tăng 1, sự kiện `updated` chỉ ghi tên trường đổi, không ghi nội dung cũ/mới.
- **BB-08 Lịch sử:** mọi người đọc được xem timeline đúng thứ tự thời gian, gồm trạng thái trước/sau, người làm, lý do hủy.
- **BB-09 Dự án archived:** thành viên của dự án vừa archived không còn thấy yêu cầu đó ở list/detail (404); Admin vẫn đọc được, mọi nút ghi đều bị API từ chối.

### 3.4 Biên dữ liệu và phủ định (mỗi dòng là một test)

| Nhóm | Trường hợp phải đúng |
|---|---|
| Title | 2 ký tự → 400; 3 và 160 → hợp lệ; 161 → 400; toàn khoảng trắng → 400 sau trim |
| Mô tả | 5.000 ký tự hợp lệ; 5.001 → 400; chứa thẻ HTML vẫn lưu dạng văn bản thuần (không render HTML ở mọi màn hình) |
| Ước lượng QA | 14, 16, 4.815 → 400; 15 và 4.800 → hợp lệ; gửi kèm `mode` → 400 trường lạ |
| Server | `test` + 359/361 → 400, `test` + 360 → hợp lệ; `draft` 29/31/390 → 400, 30 và 360 → hợp lệ; gửi kèm `estimatedMinutes` → 400 |
| Lý do hủy | 2 và 501 ký tự → 400; 3 và 500 → hợp lệ |
| Revision | Gửi revision cũ ở sửa/tiếp nhận/hủy/hoàn tất → 409 `REQUEST_REVISION_CONFLICT`, dữ liệu + history không thêm dòng nào |
| Phân quyền | Member sửa/hủy yêu cầu người khác; member sửa yêu cầu của mình khi đã `accepted`; manager thao tác dự án khác; viewer tạo; QA gọi list của archived với vai trò thường — đều 404/403 đúng §3.1 và không lộ tồn tại |
| Phân trang/lọc | `page=0`, `pageSize=0/101` → 400; `total` là tổng **sau** lọc trong phạm vi; facet không gồm số ngoài phạm vi dù tìm từ khóa khớp dự án khác |
| Tìm kiếm | `kiem thu` khớp tiêu đề có dấu; từ khóa khớp mã/tên dự án và người tạo trong phạm vi; từ khóa của dự án khác không làm lộ qua list hay facet |

### 3.5 Trạng thái UI và responsive

Mọi màn hình list/detail/form có đủ: loading (skeleton giữ bố cục), rỗng thật (có CTA tạo khi có quyền), rỗng do lọc (có hành động xóa lọc), lỗi tải (thử lại), không đủ quyền, bị khóa kèm lý do. Chấp nhận ở **360 / 768 / 1440px** và zoom 200%: không tràn ngang; danh sách chuyển thẻ ở `<768px` qua `renderMobileRow` sẵn có; vùng chạm `<768px` tối thiểu 44px; toàn bộ luồng tạo → xem → sửa → hủy/tiếp nhận làm được bằng bàn phím; trạng thái không phân biệt bằng màu thuần (badge luôn có chữ).

## 4. Interface freeze

### 4.1 Dữ liệu — migration kế tiếp `0006_…` (Drizzle sinh tên), không sửa `0000`–`0005`

Quy ước theo schema hiện tại: `char(36)` UUID ứng dụng sinh, `datetime(3)` UTC, thời gian do `now` tiêm vào, tham chiếu user là tham chiếu mềm như `project_members.user_id`.

**`requests`:** `id`, `project_id` (FK `projects`), `kind enum(qa,server)`, `title varchar(160)`, `description text` (mặc định `''`), `priority enum(low,normal,high,urgent)` mặc định `normal`, `requester_id`, `status enum(submitted,accepted,completed,cancelled)` mặc định `submitted`, `revision int` mặc định 1, `estimated_minutes int null`, `mode enum(test,draft) null`, `duration_minutes int null`, `accepted_at/accepted_by`, `completed_at/completed_by`, `cancelled_at/cancelled_by`, `cancel_reason varchar(500) null`, `created_at`, `updated_at`. Thêm `title_normalized varchar(160) null` **chỉ khi** D3-08 trượt.

`CHECK`: loại `qa` → `mode`/`duration_minutes` null; loại `server` → `estimated_minutes` null, `mode`/`duration_minutes` not null; `completed` → có `completed_at/by` và chưa hủy; `cancelled` → có `cancelled_at/by/reason`. Index: `(project_id,status,priority,created_at)`, `(status,kind,priority,created_at)`, `(requester_id,created_at)`, `(status,created_at)`.

**`request_events`:** `id`, `request_id` (FK), `actor_user_id null` (null dự phòng hệ thống Phase 5), `action varchar(32)` (`created|updated|accepted|completed|cancelled`), `from_status null`, `to_status`, `changed_fields json null` (chỉ `updated`, chỉ tên trường), `reason varchar(500) null` (chỉ `cancelled`), `created_at`. Index `(request_id,created_at,id)`.

**`qa_sessions` (tối thiểu, D3-02):** các cột như đặc tả §2.1 (`request_id`, `project_id`, `assignee_id`, `starts_at`, `ends_at`, `status`, `note`, người/thời điểm tạo/hoàn tất/hủy, `revision`, `created_at`, `updated_at`), `CHECK starts_at < ends_at`, index `(assignee_id,status,starts_at,ends_at)` và `(request_id,status)`. Không cột idempotency ở Phase 3.

### 4.2 Contracts — file mới `packages/contracts/src/requests.ts` (+ export ở `index.ts`)

- Enum: `requestKindSchema`, `requestStatusSchema`, `requestPrioritySchema`, `serverModeSchema`.
- Tạo: `createRequestSchema` là **discriminated union theo `kind`** gồm `createQaRequestSchema` (thêm `estimatedMinutes` nguyên 15–4.800 chia hết 15) và `createServerRequestSchema` (`mode`, `durationMinutes` theo đúng biên §3.4), đều `.strict()`, trường chung `projectId` uuid, `title` trim 3–160, `description` trim tối đa 5.000 mặc định `''`, `priority` mặc định `normal`.
- Sửa: `updateRequestSchema` strict gồm `expectedRevision` (nguyên dương, bắt buộc) và các field tùy chọn trong biên §3.4. Field theo loại gửi sai loại bị service từ chối ở §5/3C, không nới lỏng union.
- Hành động: accept/complete dùng `{ expectedRevision }`; cancel thêm `reason` trim 3–500. Schema đặt tên `acceptRequestSchema`, `completeRequestSchema`, `cancelRequestSchema`.
- List: `listRequestsQuerySchema` gồm `page`/`pageSize` mặc định như `paginationQuerySchema`, `q` trim tối đa 120, `kind`, `status`, `priority`, `projectId` uuid, `mine` boolean đồng bộ chuỗi, `openOnly` boolean, `sort` enum `priority|oldest|newest|updated` mặc định `priority`, `.strict()`; `status` và `openOnly=true` đi cùng nhau thì 400 (chỉ một cơ chế lọc trạng thái). Endpoint theo dự án dùng schema đã bỏ `projectId` (path là nguồn duy nhất). Định nghĩa sort: `priority` = priority giảm, `createdAt` giảm, `id` giảm; `oldest` = `createdAt` tăng, `priority` giảm, `id` tăng; `newest` = `createdAt` giảm, `id` giảm; `updated` = `updatedAt` giảm, `id` giảm.
- Response: `requestListItemSchema` (gồm project rút gọn `{id,code,name,status}`, requester `{id,email,displayName}` tái dùng `auditActorSummarySchema`, trường theo loại, `revision`, mốc thời gian; **không** `description`), `requestDetailSchema` (thêm `description`, `acceptedBy/completedBy/cancelledBy` dạng actor hoặc null, `cancelReason`), `requestFacetsSchema { byStatus (đủ 4 khóa), byKind (đủ 2 khóa) }`, `requestListResponseSchema` = `{items,page,pageSize,total,facets}`, `requestHistoryItemSchema` và `requestHistoryResponseSchema` (phân trang như list, sắp `createdAt` giảm).
- Ngữ nghĩa facet (D3-05): đếm **sau** khi áp scope + `q` + `projectId` + `priority` + `mine` + `openOnly`, **trước** `kind`/`status` cụ thể — nhờ vậy số ở tab khớp tập đang hiển thị (mặc định đang mở) nhưng vẫn chuyển tab/lọc trạng thái được. `total` tôn trọng mọi điều kiện kể cả `kind`/`status`/`openOnly`.
- Mã lỗi mới trong `errors.ts`: `REQUEST_REVISION_CONFLICT`, `REQUEST_STATE_CONFLICT`, `REQUEST_COMPLETION_INCOMPLETE`, `REQUEST_CANCEL_BLOCKED` (đều 409, có thông điệp tiếng Việt trong `apiErrorMessages`). `details` đã quy ước sẵn: conflict revision kèm `{currentRevision,currentStatus}`; xung đột trạng thái kèm `{currentStatus}`; complete thiếu kèm `{completedSessionCount,scheduledSessionCount}`; hủy bị chặn kèm `{currentStatus,completedSessionCount}`; từ chối field theo loại/kind kèm `{fieldErrors}`. FE parse phòng thủ, không giả định có `details`.
- Audit action mới trong `audit.ts`: `request.created`, `request.updated`, `request.accepted`, `request.completed`, `request.cancelled`; metadata chỉ chứa `kind`, `fromStatus`, `toStatus`, `changedFields` — không chứa mô tả, email hay lý do chi tiết.

### 4.3 Domain thuần — `packages/domain/src/requests.ts`

Không DB/HTTP/thời gian hệ thống; web được import qua `@aether/domain` như Phase 2 đã chốt.

- `canTransitionRequest(kind, status, action)`: bảng §3.2 viết thành dữ liệu thuần, có unit test mọi ô (kể cả ô cấm).
- `isRequestEditable({kind,status,hasInProgressServerRun})`: field nào sửa được; Phase 3 luôn truyền `false` cho cờ lượt chạy (điểm nối Phase 5, không có trường bịa trong DTO).
- `getServerDurationError(mode,durationMinutes)`: trả mã lỗi nghiệp vụ hoặc `null` theo biên §3.4.
- `normalizeSearchText(value)`: bỏ dấu tiếng Việt (gộp logic đã có trong `projects.ts` thành helper dùng chung nội bộ package, giữ nguyên test sinh mã cũ).

### 4.4 API — module `apps/api/src/modules/requests/`

Chia như các module Phase 2: `routes.ts` mỏng (schema + gọi service), `service.ts` (transaction, kiểm quyền theo bản ghi, máy trạng thái), `queries.ts` (toàn bộ truy vấn Drizzle: đọc theo phạm vi, insert, update có điều kiện `revision`, facet bằng `GROUP BY`, history, đếm phiên cho cổng complete; **không** SQL ở route/service), `index.ts` đăng ký. Service tự mở transaction ngắn và ghi request + event + audit nguyên tử, theo mẫu `DatabaseExecutor` Phase 2; `now` tiêm từ nơi đăng ký module.

Endpoint (đúng đặc tả §3.1, tiền tố `/api/v1`):

| Method & path | Quyền | Ghi chú freeze |
|---|---|---|
| `GET /requests` | `request:read` global | Scope toàn workspace (trừ archived của non-Admin); trả kèm facet |
| `POST /requests` | `request:create` theo dự án trong body | Dự án phải active; `requesterId` lấy từ phiên, không nhận từ body |
| `GET /requests/:id` | `request:read` theo bản ghi | Ngoài phạm vi/archived-non-Admin → 404 |
| `PATCH /requests/:id` | `request:update` theo bản ghi | Bắt buộc `expectedRevision`; update điều kiện theo revision, 0 dòng → phân biệt 404/409 trong cùng transaction |
| `POST /requests/:id/accept` | `request:accept` | Chỉ `qa` (D3-01) |
| `POST /requests/:id/complete` | `request:accept` | Điều kiện phiên theo D3-02 |
| `POST /requests/:id/cancel` | `request:cancel` theo bản ghi | Lý do bắt buộc; bị chặn khi đã có phiên `completed` |
| `GET /requests/:id/history` | `request:read` theo bản ghi | Phân trang, mới nhất trước |
| `GET /projects/:projectId/requests` | `request:read` theo dự án | Cùng service/list với endpoint toàn cục, scope bị ép bởi path |

Sau khi route chạy, sinh lại OpenAPI bằng lệnh hiện có của repo và commit output sinh ra cùng increment; web dùng client đã sinh như các feature Phase 2.

### 4.5 Web — feature `apps/web/src/features/requests/`

Import xuyên feature chỉ qua `index.ts`; page không tự viết `<button>/<input>` thô; pattern chỉ thêm khi màn hình này dùng thật.

- `api.ts`: hàm gọi API + `queryOptions` với khóa `['requests', scope, params]`, `['request', id]`, `['request', id, 'history', params]`; mutation thành công invalidate list liên quan + detail + history (không optimistic).
- `labels.ts`: nhãn tiếng Việt cho kind/status/priority/mode (status badge thêm vào `components/patterns/status-badge.tsx` cạnh các badge dự án/user hiện có — cùng khuôn pattern theo miền).
- `format.ts`: format thời gian tuyệt đối `vi-VN` theo `Asia/Ho_Chi_Minh` và tương đối (“3 ngày trước”), dùng chung list/detail.
- `request-list.tsx`: **một** component list cho cả toàn cục và tab dự án (khác scope), dùng `DataTable`/`FilterBar`/`Pagination` hiện có với `keepPreviousData`; filter nằm trên URL (`q,kind,status,openOnly,priority,projectId,mine,sort,page,pageSize`, mặc định web hiểu `openOnly=true` khi vắng mặt). Hàng bấm vào đi tới detail; không mutation trên hàng ở Phase 3.
- `request-form.tsx`: dùng chung tạo/sửa. Chọn loại bằng `RadioGroup` (primitive shadcn thêm ở increment này vì có màn hình dùng thật); khi sửa, loại bị khóa. Preview tóm tắt dính trên desktop, thu gọn trên mobile; validate bằng schema contracts, lỗi cạnh trường qua `FormField`; cảnh báo rời trang khi dữ liệu đã đổi. Không detail drawer, không lưu nháp.
- `request-detail.tsx` + `request-history.tsx`: header badge + chip dự án + nút sao chép liên kết; khối “việc tiếp theo” suy từ `canTransitionRequest`/quyền và lý do chặn đọc từ API; sửa đi trang edit, hủy mở `ConfirmDialog` có ô lý do; timeline lịch sử phân trang.

Route (file-based, theo mẫu `projects/$projectId`): `_app/requests/index.tsx`, `_app/requests/new.tsx`, `_app/requests/$requestId.tsx` (layout mỏng có `Outlet`) → `$requestId/index.tsx`, `$requestId/edit.tsx`; trong dự án: giữ route tab hiện tại `projects/$projectId/requests.tsx` thay placeholder bằng list dùng chung, thêm vỏ mỏng `projects/$projectId/requests/new.tsx`, `…/requests/$requestId/index.tsx`, `…/requests/$requestId/edit.tsx` preset dự án. Menu “Yêu cầu QA” chỉ hiện với người có `request:read` toàn cục; deep link thiếu quyền đi trang forbidden hiện có.

## 5. Kế hoạch increment

Mỗi increment: viết test đỏ ở biên mới trước, implement tối thiểu, rồi chạy `pnpm check`, `pnpm build`, sinh OpenAPI đối chiếu (từ 3B), và integration trên MySQL thật khi chạm API như tiền lệ Phase 2. Dừng cho người dùng xem ở cuối mỗi increment chạm UI.

### 3A — Nền: migration, contracts, domain (P3-01)

- Tạo/sửa: `packages/db/src/schema.ts` + migration `0006_…`; `packages/contracts/src/requests.ts`, `errors.ts`, `audit.ts`, `index.ts`; `packages/domain/src/requests.ts` (+ test), helper bỏ dấu dùng chung.
- Kiểm chứng D3-08 bằng integration test tìm không dấu trên DB trống chạy migration từ 0000.
- Sửa §1.4/§3.1 đặc tả yêu cầu cho khớp D3-01 (xem §10).
- **Không làm:** chưa route/API/UI nào.

### 3B — API đọc + tạo (P3-02, P3-03)

- `modules/requests/` với tạo, list toàn cục + theo dự án, detail, history; facet/sort/`mine`/`q`/`openOnly` đúng ngữ nghĩa §4.2; DTO join project/requester không N+1.
- Integration: phân quyền đọc theo vai trò, IDOR, archived (D3-09 phía đọc), facet không rò, biên §3.4 cho tạo, gửi thừa trường bị từ chối.
- Sinh lại OpenAPI + client web; `pnpm check`/`build` xanh.

### 3C — API ghi theo máy trạng thái (P3-04, P3-05)

- Sửa (đúng field theo trạng thái/loại), accept (chỉ `qa`), complete qua cổng phiên D3-02, cancel có cổng chặn khi có phiên `completed`; revision conflict ở cả bốn thao tác; event + audit nguyên tử.
- Integration phủ định + đồng thời: hai request cùng revision (một thắng, một 409), sửa sau khi hủy, accept `server` bị từ chối, member sửa yêu cầu người khác.
- **Không làm:** chưa cascade hủy phiên (Phase 4), chưa lượt chạy Server (Phase 5).

### 3D — Web danh sách dùng chung (P3-03, P3-06, một phần P3-07)

- Thay placeholder tab Yêu cầu trong dự án bằng list dùng chung; route toàn cục + menu theo quyền; URL state, facet tabs, chip lọc, `keepPreviousData`, skeleton/empty/error/forbidden; badge trạng thái+ưu tiên.
- Kiểm tay 360/768/1440 cho list toàn cục và trong dự án; router/điều hướng có test nhẹ như Phase 2.

### 3E — Web form tạo/sửa (P3-02, P3-06)

- `RadioGroup` primitive dùng thật; form một trang dùng chung tạo/sửa, preview, validate bằng contracts, khóa trường immutable, cảnh báo chưa lưu.
- Kiểm tay tạo đủ hai loại ở các cỡ màn hình; lỗi validate không toast, hiện cạnh trường.

### 3F — Web chi tiết + lịch sử + hành động (P3-04, P3-05, P3-07)

- Detail, khối việc tiếp theo, sửa/hủy/tiếp nhận/hoàn tất kèm dialog lý do, xử lý 409 kèm nút tải lại, timeline phân trang, toast thành công, sao chép liên kết.
- Kiểm tay luồng đủ quyền và thiếu quyền; disabled luôn kèm lý do nhìn thấy được.

### 3G — Seed, nghiệm thu, tài liệu (P3-08)

- Mở rộng `seedDevDatabase` (vẫn chỉ local/test, idempotent): thêm request mẫu nhiều loại/trạng thái/ưu tiên/tuổi khác nhau trên dự án DEMO và một dự án thứ hai, kèm một phiên `completed` fixture cho kịch bản BB-05; seed ghi rõ là dữ liệu dev.
- Chạy ma trận §6, checklist UI ghi kết quả thật, sửa lỗi P0/P1 phát sinh, cập nhật CHANGELOG + roadmap khi đạt exit gate.
- **Exit gate Phase 3:** đúng roadmap §6 — QA tạo/thấy/sửa/tiếp nhận/hoàn tất qua API integration và checklist UI; quản lý dự án chỉ thao tác trong dự án mình; không đường nào sửa `status` trực tiếp hay vượt revision; `server` dừng ở `submitted`/hủy.

## 6. Ma trận kiểm thử và truy vết

| Kiểm thử | Loại | Ánh xạ |
|---|---|---|
| Máy trạng thái + duration + bỏ dấu ở domain | Unit `packages/domain` | P3-01, §3.2, §3.4 |
| Contracts strict/discriminated union, list query, facet schema | Unit `packages/contracts` | P3-01, P3-02 |
| Tạo/list/detail/history đúng scope, facet, sort, không lộ archived | API integration MySQL | P3-02, P3-03, S-01/S-02 |
| Sửa/hủy/tiếp nhận/hoàn tất + revision + đồng thời | API integration MySQL | P3-04, P3-05, S-11/S-12 |
| Phủ định quyền theo vai trò × phạm vi × chủ sở hữu | API integration | P3-08, S-01/S-02/S-11/S-12 |
| Router/guard/menu toàn cục vs theo dự án | Test router + component nhẹ | P3-06 |
| Form validate, detail khóa nút kèm lý do, timeline | Component nhẹ + checklist tay | P3-07 |
| Seed tạo được dữ liệu nhiều trạng thái cho checklist | Chạy seed local/test | P3-08 |

Không Playwright/E2E browser, không snapshot tràn lan, không coverage gate toàn repo — giữ chủ trương test nhẹ đã chốt. Checklist UI thủ công ở 3D–3G: tạo QA/Server, lọc/tìm không dấu, mở chi tiết, sửa, hủy, tiếp nhận, hoàn tất (với fixture), revision conflict, ở 360/768/1440px và bằng bàn phím.

## 7. Review Focus — rủi ro spec dễ bỏ sót nhất

1. **Facet rò dữ liệu:** đếm phải sau scope; test từ khóa khớp dự án khác quyền phải cho facet 0. Gán 3B.
2. **Yêu cầu đã kết thúc chiếm đầu danh sách:** mặc định web `openOnly=true`; test sort mặc định không có `completed/cancelled` ở trang đầu. Gán 3B/3D.
3. **Nút Hoàn tất tưởng chết:** mọi disabled phải có lý do từ `details`/domain; test component kiểm chữ lý do. Gán 3F.
4. **Lịch sử rò nội dung:** event chỉ ghi tên trường + lý do hủy; test lịch sử không chứa chuỗi mô tả/tiêu đề cũ. Gán 3C.
5. **Revision conflict làm mất dữ liệu đang sửa:** form giữ dữ liệu người dùng nhập và chỉ mời tải lại khi xác nhận; không tự tải đè. Gán 3F.
6. **Archived bị lộ qua tìm kiếm/facet/deep-link:** phủ định cả bốn đường ở 3B/3C, gồm Admin ghi vào archived (D3-09).

## 8. Definition of Done

- Ma trận §6 xanh trên CI có MySQL thật; `pnpm check`, `pnpm build` xanh; OpenAPI sinh lại không lệch.
- Checklist UI 360/768/1440 và bàn phím đã chạy, ghi kết quả từng luồng; phần chưa kiểm chứng nêu rõ.
- Không seam sống song song: placeholder tab Yêu cầu được thay bằng list thật, không giữ bản form/list trùng lặp cho route dự án.
- Tài liệu §10 cập nhật trong đúng increment; CHANGELOG có mục Phase 3 khi đạt gate; roadmap chỉ đánh dấu đạt khi đủ exit gate §5/3G.

## 9. Thứ tự thực hiện và phụ thuộc

3A → 3B → 3C là mạch backend theo contract-first. 3D phụ thuộc list + OpenAPI của 3B; 3E phụ thuộc contracts của 3A; 3F phụ thuộc 3C + 3D. Không bắt đầu increment sau khi increment trước chưa xanh test ở biên của nó, trừ việc chuẩn bị checklist không phụ thuộc code.

## 10. Tài liệu phải đồng bộ

- Ở 3A: đặc tả yêu cầu — ghi rõ accept `server` mở ở Phase 5 (D3-01) và complete dùng `request:accept` (D3-10); roadmap §6 thêm liên kết tới tài liệu này.
- Ở 3D: `ui-foundation` — pattern `RequestStatusBadge` dùng thật, `DetailDrawer` tiếp tục defer.
- Ở 3E: `ui-foundation` — primitive `RadioGroup` vào danh mục đang dùng thật.
- Ở 3G: `domain-map` nếu tên route vỏ mỏng khác với bản đồ đã vẽ; `CHANGELOG`; trạng thái roadmap.

## 11. Kết quả triển khai (chốt sau 3A–3G)

- **D3-08 đã kiểm chứng:** collation của database là `utf8mb4_0900_ai_ci` (accent-insensitive), tìm không dấu chạy bằng `LIKE` như thiết kế; có integration test ghim collation để phát hiện sớm nếu môi trường lệch.
- **Lệch D3-04 có chủ đích:** chi tiết/sửa là route canonical duy nhất `/requests/$requestId`, link từ tab dự án truyền `?from=project` để nút quay lại về đúng danh sách của dự án; không dựng route vỏ mỏng trùng lặp. Riêng tạo mới giữ hai điểm vào (toàn cục có bộ chọn dự án, trong dự án preset cố định).
- **Không thêm primitive `RadioGroup`:** chọn loại yêu cầu ở form bằng cặp thẻ `Button` có `aria-pressed` (đã có trong design system), tránh thêm phụ thuộc chỉ cho một màn hình.
- **Facet `byStatus` không hiện đếm trong dropdown trạng thái:** với ngữ nghĩa facet hiện tại (tính sau `openOnly`), đếm theo trạng thái cụ thể dễ gây hiểu lầm; tab theo loại vẫn hiện đếm đúng tập đang xem. Cân nhắc lại khi có API facet độc lập.
- **Đường ống lỗi web được viết lại trước 3E/3F:** `ApiRequestError` ở `lib/api/client.ts` mang thêm `details`, một helper `throwOnApiError` dùng chung cho mọi feature (xoá 4 bản copy), `session.ts` re-export để không vỡ import cũ.
- **Seed 3G:** dự án DEMO có 7 yêu cầu mẫu đủ loại/trạng thái kèm phiên `completed`/`scheduled` làm fixture cho cổng hoàn tất; thêm dự án DEMO2 với một yêu cầu để đối chiếu phạm vi toàn cục. Seed idempotent và chỉ chạy ở môi trường dev/test.

## 12. Ngoài phạm vi Phase 3 (không làm, không dựng khung)

Phiên QA API/UI và cascade hủy phiên (Phase 4); lượt chạy, hàng đợi, bằng chứng (Phase 5); Home widget và badge đếm trên menu (Phase 6); tìm kiếm yêu cầu trong Command Palette; thao tác hàng loạt; nháp tự lưu; export; bình luận; gán QA vào request; “ngày mong muốn”; mở lại yêu cầu kết thúc; idempotency khóa cho tạo yêu cầu. Mỗi mục muốn làm phải có đặc tả và phase riêng theo roadmap §14.
