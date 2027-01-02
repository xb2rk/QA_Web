# Đặc tả và kế hoạch kỹ thuật Phase 6 — Home, hoàn thiện và go-live

- **Phiên bản:** 1.0
- **Trạng thái:** Chốt trước khi code (2027-01-02). Đây là tài liệu freeze của Phase 6: interface các increment chạm tới (§4) phải khớp ngay từ đầu; phần kiểm chứng/thủ tục (§3.4–§3.8) là cổng nghiệm thu.
- **Liên quan:** [Roadmap Phase 6](../roadmap.md), [Bản đồ sản phẩm §4.1 Home](../product/domain-map.md), [Ma trận quyền](../product/access-matrix.md), [Nền tảng giao diện](ui-foundation.md), [Kế hoạch kỹ thuật Phase 5](phase-5-technical-plan.md), [Kiến trúc](../architecture/sad.md)
- **Story:** P6-01 … P6-08

## 1. Mục tiêu, cách đọc và quyết định tổng

Phase 6 biến MVP từ “chạy được ở local” thành “phát hành được”: **Home theo vai trò dạng hàng đợi việc**, **Debug center hoàn thiện**, **quét accessibility/responsive**, **rà bảo mật**, **đo hiệu năng và quan sát**, **khởi tạo dữ liệu + backup/restore đã thử**, **UAT theo vai trò có ký nhận**, và **cutover có runbook**.

Tài liệu theo khuôn hybrid của Phase 3/5: black-box (§3) → interface freeze (§4) → increment (§5) → ma trận kiểm chứng (§6). Thứ tự nguồn khi lệch: roadmap quyết định phạm vi/gate; bản đồ sản phẩm quyết định màn hình; ma trận quyền quyết định ai thấy gì; tài liệu này quyết định **cách làm và điểm hai nguồn còn mâu thuẫn** (§2). Luật cứng `AGENTS.md` thắng mọi đề xuất ở đây.

**Quyết định tổng — Home làm lại hoàn toàn (big-bang có kiểm soát), phần còn lại là các đợt rà soát tăng tiến:**

- Home hiện tại (B3 lite: lưới thẻ số liệu của `apps/web/src/features/home/home-page.tsx`) bị **thay thế toàn bộ**, không vá thêm widget: trang trở thành một *inbox* — hàng đợi việc của chính người dùng, lọc bằng dải chip có số đếm, mỗi dòng việc có “việc tiếp theo” suy từ dữ liệu thật. Lưới thẻ số và lưới thẻ dự án bị xóa, không giữ seam sống song song.
- Bài học vay mượn (tinh thần, không chép mã): bản archived (`QA_Web_archived`) chứng minh hàng đợi có chip đếm + nhóm ưu tiên + phạm vi theo vai trò; bản FF (`QA_Web`) chứng minh giá trị của dòng “Tiếp theo: …” và hạng ưu tiên có tên. Cả hai đều thua ở cách lấy dữ liệu (archived cần endpoint tổng quan riêng nhưng làm tốt; FF tải tới 10.000 việc về client để tính) — Aether chọn đường ở giữa: **endpoint tổng quan phía server** (§4.2) tính queue/count/item theo quyền, client không tự suy phạm vi.
- Các mảng còn lại (debug, a11y, bảo mật, hiệu năng, dữ liệu, UAT, cutover) không viết lại hệ thống: rà soát theo checklist đóng băng ở §3, sửa phát hiện trong cùng increment, và ghi bằng chứng. Thứ tự dựa vào phụ thuộc dữ liệu: Home cần trạng thái lượt Server của Phase 5 để có hàng “lượt hôm nay” đầy đủ.

## 2. Quyết định đã chốt (Decision log)

| ID | Vấn đề | Quyết định | Hệ quả phải có |
|---|---|---|---|
| D6-01 | Home: vá B3 hay làm lại | **Làm lại hoàn toàn theo inbox queue** (§3.1, §4.2, §4.5). Xóa `HomeWidgets`/lưới thẻ số cũ trong cùng increment 6B | Không giữ hai bản Home; badge chờ tiếp nhận ở sidebar giữ nguyên (nguồn khác, không trùng) |
| D6-02 | Dữ liệu Home lấy từ đâu | Endpoint mới `GET /api/v1/home` thuộc module `home` ở API, tính queue/count/item/today/projects theo quyền ở server; domain thuần chứa định nghĩa queue, hạng ưu tiên và mã “việc tiếp theo” | Client Home chỉ gọi một endpoint (+ `/me` có sẵn); không lặp logic phân quyền ở web |
| D6-03 | “Việc tiếp theo” tính ở đâu | Domain thuần `packages/domain/src/home.ts` trả **mã** (`nextAction`), nhãn tiếng Việt ở `apps/web` (đúng khuôn nhãn trạng thái hiện có) | FE/BE không lệch chữ; test domain phủ mọi ô mã |
| D6-04 | Reset dữ liệu mẫu từ Debug | Endpoint `POST /api/v1/debug/seed/reset` với bốn cổng: `APP_ENV != production`, `DEBUG_TOOLS_ENABLED`, `DEV_AUTH_ENABLED`, phiên đăng nhập hợp lệ + body `{confirm: "RESET-DEMO-DATA"}` | Không có đường reset nào khi thiếu một cổng; có test phủ định từng cổng chính |
| D6-05 | Admin đầu tiên ở production | CLI `provision-admin` của `@aether/db` (email + tên), từ chối khi email đã tồn tại; không có cơ chế tự nâng quyền qua web | Runbook cutover dùng CLI này; mọi tài khoản sau tạo qua UI quản trị |
| D6-06 | Backup/restore làm bằng gì | `mysqldump` của MySQL 8.4 (native local hoặc `docker exec` với compose) + thư mục bằng chứng; restore vào DB trống rồi migrate; diễn tập ghi biên bản trong runbook | Không thêm công cụ backup mới; secret không nằm trong gói backup |
| D6-07 | Rate-limit toàn cục | Giữ nguyên fixed-window cho nhóm auth (đã có); không thêm plugin rate-limit toàn cục trong MVP | Ghi nhận quyết định trong rà soát bảo mật 6E; mở internet công khai là điều kiện đổi quyết định |
| D6-08 | Cảnh báo hệ thống | Không thêm APM/worker: dùng log JSON sẵn có (request id, thời gian phản hồi, redact) + `/health/live|ready`; runbook ghi quy trình kiểm tra thủ công khi sự cố | 6F đo và ghi số đo, không xây hạ tầng giám sát mới |
| D6-09 | Bản cũ khi cutover | Không chuyển dữ liệu nghiệp vụ; bản cũ chuyển chỉ đọc/lưu trữ theo quyết định ở runbook cutover, URL mới thông báo qua kênh nội bộ | Rollback = quay về URL cũ + khôi phục backup nếu đã ghi dữ liệu mới (tiêu chí cụ thể ở §3.8) |

## 3. Đặc tả black-box

### 3.1 Home theo vai trò (P6-01) — inbox queue

Một route `/`, một layout khung chung; **nội dung queue và thứ tự ưu tiên khác nhau theo quyền hiệu lực từ `/me`** (đúng domain-map §4.1: widget tự ẩn/thay đổi theo dữ liệu được phép thấy, không dựng layout riêng cho từng vai trò).

**Dải chip hàng đợi** (dạng chip có số đếm, bấm để lọc ngay; queue đang chọn nằm trên URL `?queue=`):

| Queue | Ai thấy | Tập item |
|---|---|---|
| `action` (mặc định) | Mọi người | Việc cần tôi xử lý nhất theo hạng (§4.2): QA/Admin = chờ tiếp nhận; người tạo = yêu cầu của mình bị chặn bởi bước tiếp theo; quản lý dự án = chờ tiếp nhận trong dự án phụ trách |
| `triage` | QA/Admin | Mọi yêu cầu `submitted` (cũ nhất trước) |
| `in-progress` | QA/Admin, Quản lý dự án (trong dự án mình) | Mọi yêu cầu `accepted` |
| `mine` | Người có thể tạo yêu cầu | Do tôi tạo, đang mở |
| `today` | Người có `schedule:read` phạm vi nào đó | Yêu cầu có phiên QA hoặc lượt Server hôm nay (giờ VN) trong phạm vi xem |
| `access-requests` | Chỉ Admin | Đếm yêu cầu cấp tài khoản đang chờ; item rỗng, chip dẫn tới trang quản trị |

Queue không áp dụng với người dùng thì server không trả trong danh sách `queues` (không hiện chip chết). Viewer chỉ thấy `action` thu hẹp thành “đang mở trong dự án” dạng đọc.

**Dòng việc** (cột chính): icon loại kèm chữ “QA”/“Server”, tiêu đề, mã+tên dự án, badge trạng thái, ưu tiên nếu khác thường, dòng “Tiếp theo: …”, người phụ trách liên quan (phiên/lượt hôm nay nếu có), và chip giờ hôm nay khi có phiên/lượt trong ngày đang xem. Bấm dòng đi tới chi tiết yêu cầu tương ứng. Tối đa 10 dòng một lượt tải + nút “Xem tất cả” dẫn tới danh sách đã lọc sẵn tương ứng.

**Cột phụ (rail)** dưới `lg` xếp sau danh sách chính:

- **Hôm nay**: phiên QA hôm nay trong phạm vi xem (kèm người phụ trách), lượt Server hôm nay (chỉ QA/Admin thấy tên lượt; member thấy khung giờ Server của dự án mình như trên lịch). Trống thì nói rõ “Không có phiên/lượt hôm nay”.
- **Dự án của bạn**: dòng gọn mỗi dự án (mã, tên, vai trò dự án, số yêu cầu đang mở và số chờ tiếp nhận) — thay lưới thẻ lớn cũ.
- **Tín hiệu quản trị** (chỉ Admin): số yêu cầu cấp tài khoản chờ + link; các widget còn lại của roadmap P6-01 (thống kê, nhật ký gần đây) chỉ hiện khi có số thật từ endpoint đã có — không bịa số.

**Trạng thái:** loading skeleton giữ khung (chip + dòng), lỗi tải độc lập theo khối (queue lỗi không làm mất rail nếu rail tải được và ngược lại — endpoint home trả một lần nên lỗi library áp cho cả trang; rail dự án suy từ `/me` luôn có dữ liệu nên vẫn hiện), rỗng thật có hướng dẫn đúng vai trò (QA: “Không có yêu cầu chờ tiếp nhận”; member chưa có dự án: liên hệ PIC/Admin như hiện tại).

### 3.2 Debug center hoàn thiện (P6-02)

Hiện trạng: web đã có `/debug` (Tổng quan quyền hiệu lực từ `/me`, Hệ thống health/xây dựng, Tài khoản dev đổi persona bằng đăng nhập dev thật, UI Kit). API debug mới có dev-login. Phase 6 bổ sung phần còn thiếu:

- **Reset fixture**: nút “Đặt lại dữ liệu mẫu” trong tab Tài khoản dev, xác nhận hai lớp (hộp thoại + gõ đúng chuỗi xác nhận phía client gửi lên), gọi endpoint D6-04; thành công thì tải lại `/me` + điều hướng về Tổng quan. Đây là đường duy nhất reset từ UI; API/CLI ngoài UI giữ nguyên như cũ.
- **Persona**: giữ cơ chế đăng nhập dev bằng email tài khoản seed đã provision (không preview quyền giả ở client). Tab tổng quan phải hiện rõ đang đăng nhập tài khoản nào và quyền hiệu lực theo dự án từ `/me`.
- **UI Kit đủ trạng thái**: rà soát mọi primitive/pattern đang dùng thật (gồm badge lượt Server, chuông thông báo, chip queue, sheet dưới) — thiếu trạng thái nào (disabled/loading/error/empty) bổ sung minh họa đó; không thêm component chỉ để trưng.
- **Ranh giới production**: giữ nguyên cổng đăng ký route ở API (`APP_ENV=production` hoặc tắt cờ thì không tồn tại) và gate lazy ở web; bổ sung test production trả 404 cho `/debug`, `/debug/ui-kit`, `/api/v1/debug/*` ở cả API (server test) lẫn khẳng định bundle production không chứa chunk debug.
- Dữ liệu mẫu chỉ tồn tại khi đã seed dev; đường reset không chạy được trên DB production theo D6-04 (kể cả khi quên tắt cờ, `APP_ENV=production` chặn ở tầng đăng ký module).

### 3.3 Accessibility và responsive (P6-03)

Checklist thủ công đóng băng tại `docs/uat/accessibility-checklist.md` (tạo ở 6D), chạy trên mọi luồng chính: đăng nhập, Home (chip + bàn phím), danh sách/lọc yêu cầu, form tạo/sửa, chi tiết + hủy/phiên/lượt, Lịch (3 view + sheet ngày), Hàng đợi (nút lên/xuống, dialog xem trước), bằng chứng, chuông thông báo, quản trị (tài khoản/dự án/thành viên/yêu cầu cấp), hồ sơ.

Mỗi luồng kiểm: toàn bộ thao tác bằng bàn phím (Tab/Shift-Tab/Enter/Space/Escape, thứ tự tab hợp lý, focus không bị nuốt), focus-visible rõ ở mọi control, vùng chạm ≥44px dưới 768px, không tràn ngang ở 360/768/1440px và zoom 200%, `prefers-reduced-motion` được tôn trọng (animation slide/fade phải có đường tắt trong CSS), trạng thái không phân biệt bằng màu thuần (badge/chip luôn có chữ), contrast chữ ≥4.5:1 trên nền tương ứng (kiểm token `text-muted`/`text-meta` trên surface/soft/soft-brand; trượt thì sửa token trong cùng increment).

Mobile không cắt nội dung: bảng chuyển thẻ như các phase trước; Home rail xếp dưới queue; hàng đợi Server dạng danh sách; dialog `max-h` theo `dvh` + cuộn dọc (pattern đã có).

### 3.4 Rà bảo mật (P6-04)

Rà theo checklist, mỗi mục ghi kết quả pass/fix vào `docs/uat/security-review.md`, sửa phát hiện P0/P1 trong increment:

1. **IDOR/phân quyền**: chạy lại ma trận phủ định theo vai trò × phạm vi × chủ sở hữu cho mọi module (requests, sessions, server-queue, evidence, notifications, admin, projects, home); ngoài phạm vi = 404, thiếu quyền trong phạm vi đọc = 403.
2. **CSRF/Origin**: mọi method ghi đều qua origin-guard (unsafe methods) kể cả endpoint debug reset + upload bằng chứng; test gửi thiếu/sai `Origin` → 403.
3. **Session/cookie**: HttpOnly, SameSite, Secure theo môi trường (production schema đã bắt buộc Secure + HTTPS); khóa tài khoản thu hồi phiên ngay (đã có — kiểm chứng lại); logout thu hồi; TTL cấu hình được.
4. **Upload**: bằng chứng — magic bytes, giới hạn size/số lượng, tên 파일 làm sạch, không thực thi file tải lên (tải xuống qua API với `attachment`, không serve từ thư mục tĩnh), `storageKey` không lộ.
5. **Rate limit**: nhóm auth đã có fixed-window theo IP (giới hạn hiện tại ghi trong biên bản); xác nhận endpoint debug reset được tính vào nhóm nhạy cảm hoặc có cổng riêng.
6. **Security headers**: helmet đã đăng ký đầu tiên trong `server.ts` (CSP self, frame deny, referrer same-origin) — kiểm chứng response thật của `/health/live`, SPA và API đều mang header; bổ sung test khẳng định để không hồi quy.
7. **Secret trong bundle/log**: tìm toàn repo các chuỗi dạng secret trong `apps/web` và bundle build; `VITE_*` chỉ biến không nhạy cảm; log đã redact authorization/cookie/set-cookie/password/token/secret — kiểm chứng bằng cách login thật rồi rà log mẫu.
8. **Dependency audit**: chạy `pnpm audit` (và rà soát các gói “awaiting approval” của pnpm còn tồn khi cài lần đầu), ghi kết quả + quyết định xử lý vào biên bản; lỗi nghiêm trọng phải nâng cấp trong increment.
9. **SQL injection**: rà soát truy vấn có nội suy chuỗi thủ công ngoài `sql` template của Drizzle (đặc biệt tìm kiếm/collation, sắp xếp động); sort/filter đều đi qua schema contracts.

Kết quả mong đợi: 0 phát hiện P0/P1 mở khi qua 6E; phát hiện P2/P3 ghi nhận có chủ đích.

### 3.5 Hiệu năng và quan sát (P6-05)

- **Ngân sách đo được** (máy local, DB đã seed khối lượng ở 6F): các API chính (`GET /home`, list yêu cầu, `/schedule`, `/server-queue`) thời gian phía server trung vị < 300ms ở tải 50 request liên tiếp sau warm-up; ghi số đo thật vào `docs/uat/performance.md` kể cả khi trượt và sửa gì.
- **Không N+1 rõ rệt**: rà soát truy vấn của module home và các list chính (join/where-in thay vì truy vấn trong vòng lặp theo từng dòng); endpoint Home tính queue bằng số truy vấn hằng số theo số queue áp dụng, không theo số dự án.
- **Bundle**: ghi kích thước JS/CSS production; ngân sách tải đầu (JS qua `index.html`) ≤ 400KB gzip. Trượt ngân sách thì xử lý trong increment (kiểm tra route lazy/debug chunk, tách vendor nếu cần) và ghi lại số sau sửa.
- **Quan sát**: giữ log JSON có request id + thời gian phản hồi + redact (§3.4); `/health/live` và `/health/ready` được dùng làm kiểm tra sống/chết trong runbook; “cảnh báo” ở MVP là thao tác thủ công theo nhịp trong runbook (hết thời gian dùng thử thì kiểm tra), không thêm hệ thống cảnh báo tự động.

### 3.6 Khởi tạo dữ liệu, backup và restore (P6-06)

- **Provision Admin đầu tiên**: CLI `provision-admin` (D6-05) chạy trên máy triển khai với `DATABASE_URL` production sau khi migrate; biên bản cutover ghi email Admin đầu tiên (không ghi secret vì CLI không dùng mật khẩu — tài khoản đăng nhập Google lần đầu sẽ bind theo email đã provision). Các tài khoản/dự án/thành viên/link còn lại nhập qua UI quản trị theo checklist nhập liệu tối thiểu ở §3.8.
- **Backup**: gói backup = file dump `mysqldump` (đặt tên kèm ngày giờ) + thư mục bằng chứng + danh sách biến môi trường **không giá trị secret** để đối chiếu cấu hình. Lệnh mẫu cho cả hai đường (MySQL native của dev và `docker exec` cho compose) nằm trong `docs/runbooks/backup-restore.md`; thư mục đích cấu hình ngoài repo (biến môi trường trên máy chạy lệnh), không commit backup.
- **Restore diễn tập**: tạo DB trống → restore dump → chạy migrate (phải idempotent trên DB đã có schema) → kiểm đếm bảng chính → đăng nhập thử bằng tài khoản đã provision trong bản restore → tải thử một bằng chứng. Ghi biên bản từng bước + kết quả vào runbook (mục nhật ký diễn tập có ngày tháng).

### 3.7 UAT theo vai trò (P6-07)

Bộ kịch bản tại `docs/uat/uat-checklist.md`, người thật thuộc từng vai trò thực hiện trên môi trường nội bộ (không phải dev seed):

| Vai trò | Kịch bản bắt buộc |
|---|---|
| QA | Thấy yêu cầu chờ tiếp nhận trên Home; tiếp nhận; xếp phiên; chạy trọn luồng Server tới hoàn tất kèm bằng chứng; đổi thứ tự hàng đợi có xem trước |
| Quản lý dự án | Tạo yêu cầu trong dự án mình; theo dõi tiến độ trên Home/danh sách dự án; không thấy dữ liệu dự án khác |
| Thành viên (Dev/GD) | Tạo yêu cầu; xem trạng thái của mình trên Home; xem lịch/phiên được cấp |
| Chỉ xem | Chỉ đọc: yêu cầu, lịch, bằng chứng tải xuống; mọi nút ghi vắng mặt hoặc bị API từ chối |
| Admin | Provision tài khoản; duyệt yêu cầu cấp tài khoản; xem nhật ký kiểm toán; khóa/mở tài khoản |

Mức độ lỗi: **P0** mất dữ liệu/sai quyền nghiêm trọng/chặn go-live; **P1** luồng chính hỏng; **P2** có đường vòng; **P3** polish. Mỗi kịch bản có người ký nhận (tên + ngày) trong checklist. Gate: không còn P0/P1 mở, hoặc có quyết định chấp nhận bằng văn bản của người chịu trách nhiệm nghiệp vụ ghi ngay tại mục đó.

### 3.8 Cutover và ngừng bản cũ (P6-08)

Runbook `docs/runbooks/cutover.md` là deliverable của 6H, trình tự đóng băng:

1. **Tiền điều kiện**: exit gate 6A–6H xanh ngoại trừ chính cutover; backup bản cũ (hệ cũ) và backup đích trống sẵn sàng; tài khoản Admin đầu tiên đã provision trên DB đích.
2. **Cấu hình production**: bảng biến môi trường đầy đủ từ `packages/config` (APP_ENV=production, PUBLIC_APP_URL HTTPS, DATABASE_URL, Google OIDC + redirect URI `<domain>/api/v1/auth/google/callback`, ALLOWED_ORIGINS, AUTH_COOKIE_SECURE=true, DEV_AUTH/DEBUG/OPENAPI=false, STORAGE_*), migrate DB đích, nhập dữ liệu tối thiểu (Admin, tài khoản theo danh sách, dự án, thành viên/PIC/QA, link) — **không** chạy seed dev, không chuyển dữ liệu nghiệp vụ cũ.
3. **Smoke sau cutover**: đăng nhập Google thật từng vai trò đại diện; tạo một yêu cầu QA và một yêu cầu Server trọn luồng trên môi trường thật (đánh dấu dữ liệu kiểm thử để xóa tay sau nếu cần); kiểm `/health/ready`, header bảo mật, debug trả 404.
4. **Thông báo**: URL mới gửi kênh nội bộ kèm thời điểm ngừng bản cũ (mẫu thông báo ngắn trong runbook).
5. **Bản cũ**: chuyển chỉ đọc/lưu trữ theo quyết định ghi trong runbook (ngày ngừng ghi, ai chịu trách nhiệm lưu trữ repo `QA_Web_archived`/bản FF).
6. **Rollback**: tiêu chí quay lại bản cũ (ví dụ: không đăng nhập được theo vai trò thật, mất dữ liệu ghi mới) và các bước (trỏ URL cũ lại, khôi phục backup đích nếu đã có dữ liệu mới cần giữ thì thông báo mất dữ liệu ghi sau cutover), kèm liên hệ sự cố (người + kênh) và nhịp kiểm tra health sau cutover (ngày đầu: kiểm thủ công mỗi buổi).

## 4. Interface freeze

### 4.1 Domain thuần — `packages/domain/src/home.ts`

- `HOME_QUEUES` (danh sách khóa queue + nhãn nghiệp vụ nội bộ), `HomeActor {isGlobalReader, isAdmin, userId, managedProjectIds}` và `getVisibleHomeQueues(actor): HomeQueueKey[]` quyết định chip nào tồn tại theo quyền (đúng bảng §3.1).
- `HomeRequestInput {kind, status, mine, createdAt, hasSessionToday, hasRunToday, runStatus?}` → `getNextAction(input): HomeNextAction` với mã đóng: `accept-request | schedule-session | wait-acceptance | monitor | start-run | resolve-blocked-run | upload-evidence | wait-run | none`. Quy tắc theo thứ tự ưu tiên: phiên/lượt bị chặn hôm nay → tới giờ bắt đầu → chờ tiếp nhận (khi là QA) → chưa xếp phiên/lượt → đang chạy chờ kết quả → còn lại `none`.
- `homeItemRank(input): number` cho sắp xếp queue `action` (thấp = xử lý trước): bị chặn/quá hạn hôm nay → tới giờ bắt đầu → chờ tiếp nhận → chưa có lịch → đang xử lý → còn lại.
- Không DB/HTTP/thời gian hệ thống: `now` và cờ “hôm nay” do API tiêm vào input.

### 4.2 Contracts + API Home — module `apps/api/src/modules/home/`

- `GET /api/v1/home?queue=<key>&projectId=<uuid>&limit=<1..50, mặc định 10>` (query qua schema `.strict()` mới `homeQuerySchema`), quyền: tài khoản đang hoạt động bất kỳ (`viewer` cũng gọi được — dữ liệu đã lọc theo phạm vi).
- Response `homeResponseSchema`:
  - `generatedAt` ISO (mốc tươi của dữ liệu, hiển thị “Cập nhật HH:mm” như tinh thần bản cũ nhưng không tự poll toàn trang — chuông thông báo của Phase 5 là đường tươi riêng).
  - `queues[]: {key, label, count, href}` — `label` là khóa dịch ở web? Không: nhãn tiếng Việt nằm trong contracts như các nhãn trạng thái khác là lựa chọn cũ của repo cho mã lỗi; với queue, server trả `key` và web map nhãn trong `labels.ts` (nhất quán với cách badge trạng thái đang làm ở web). `href` là đường dẫn danh sách đã lọc sẵn (chuỗi nội bộ) để chip “Mở tất cả” không phải tự dựng tham số ở client.
  - `items[]: homeItemSchema {requestId, kind, title, project{id,code,name}, status, priority, nextAction, createdAt, requester{displayName}, todaySlot: {kind:'qa-session'|'server-run', startsAt, endsAt, runStatus?} | null}` — tối đa `limit` mục, đã sắp theo `homeItemRank` rồi `updatedAt` giảm.
  - `today: {sessions: HomeTodaySession[], runs: HomeTodayRun[]}` rút gọn cho cột phụ (giờ, dự án, người phụ trách/tên yêu cầu) — run chỉ có `runId/requestId/title/mode/status/plannedStartAt` theo quyền `server_queue:read`, thành viên chỉ thấy khung giờ như lịch.
  - `projects[]: {id, code, name, role, title?, isPic, qaPosition?, openCount, submittedCount}` suy từ membership + đếm theo phạm vi (không N+1: một truy vấn GROUP BY).
  - `accessRequestsPending: number | null` (chỉ Admin có số, còn lại `null`).
- Truy vấn tính queue dùng đúng predicate quyền của module requests/sessions (`loadAccessibleProjects`, `can()`), scope áp trước khi đếm (luật cứng số 2). Không trả dữ liệu ngoài phạm vi kể cả qua `projectId` lạ (bỏ qua lọc hoặc 404 theo quy ước module liên quan — chốt: `projectId` ngoài phạm vi trả 404 như `/schedule`).

### 4.3 Debug reset endpoint

`POST /api/v1/debug/seed/reset` trong module debug hiện có, body `{confirm: "RESET-DEMO-DATA"}` (schema strict), cổng D6-04; trong transaction logic: `resetDatabase` → `migrateDatabase` → `seedDevDatabase` bằng các hàm sẵn có của `@aether/db`, rồi ghi audit `debug.seed_reset` với actor là người đăng nhập dev. Trả `{ok: true}`. Web: nút trong tab Tài khoản dev, hộp thoại xác nhận có ô nhập chuỗi, sau thành công invalidate toàn bộ query + về Tổng quan.

### 4.4 CLI provision-admin + seed guard

- `packages/db/src/cli-provision-admin.ts` + script `db:provision-admin` ở `packages/db/package.json` và passthrough ở root: đối số `--email` (bắt buộc, trim + lower-case, đúng miền `ALLOWED_EMAIL_DOMAIN` mặc định `garena.vn`), `--name` (bắt buộc 1–120 ký tự). Email đã tồn tại → thoát lỗi kèm thông điệp; thành công in id + email (không token nào được sinh). Không có cờ ép ghi đè.
- `cli-seed.ts` đã tự từ chối khi `APP_ENV=production` (hiện trạng, giữ nguyên và nhắc trong runbook).

### 4.5 Web Home — thay thế toàn bộ `features/home/home-page.tsx`

- Cấu trúc: PageHeader gọn (chào theo tên + ngày VN + CTA chính duy nhất “Tạo yêu cầu” khi người dùng tạo được yêu cầu ở ít nhất một dự án; bỏ nút Danh bạ khỏi header vì đã có trong sidebar) → dải chip sticky (mobile cuộn ngang) → lưới `lg:[2fr_1fr]`: cột chính “Việc cần xử lý” (nhóm theo hạng khi queue mặc định, `aria-live` cho số đếm), cột phụ Hôm nay / Dự án của bạn / Tín hiệu quản trị.
- Chip là `button` có `aria-pressed` + số đếm `tabular-nums`; chọn chip ghi `?queue=` trên URL (route `_app/index.tsx` validate bằng schema từ contracts như lịch). Item là link tới `/requests/$requestId` kèm `?from=home` để nút quay lại về Home.
- Xóa: lưới StatCard, lưới thẻ dự án, banner hướng dẫn cuối trang. Giữ: empty-state “chưa có dự án” (nội dung cũ viết lại theo vai trò).
- Không polling trang Home (chỉ chuông thông báo poll như Phase 5); nút “Làm mới” nhỏ ở đầu cột chính gọi `refetch` của query home — vay ý tưởng bóng đèn “cập nhật HH:mm” từ bản cũ ở dạng generatedAt + nút tay, không tự làm mới ngầm.

### 4.6 Tài liệu/thư mục mới của phase

- `docs/uat/accessibility-checklist.md` (6D), `docs/uat/security-review.md` (6E), `docs/uat/performance.md` (6F), `docs/uat/uat-checklist.md` (6H) — cùng thư mục `docs/uat/`.
- `docs/runbooks/backup-restore.md` (6G, kèm nhật ký diễn tập), `docs/runbooks/cutover.md` (6H).
- `scripts/perf-seed.ts`, `scripts/perf-smoke.mjs` (6F, chỉ chạy với DB dev/test — script tự kiểm tra tên DB chứa `test` hoặc `_perf` rồi mới dừng nếu không).

### 4.7 Ngoài phạm vi

Dashboard tùy biến/kéo-thả widget (đã loại ở domain-map), thông báo realtime qua websocket, hệ thống cảnh báo uptime tự động, đăng nhập bằng mật khẩu tự quản, SSO ngoài Google Workspace, chuyển dữ liệu nghiệp vụ từ bản cũ, Playwright/E2E browser, axe tự động. Mỗi mục muốn làm phải có đặc tả và phase riêng (roadmap §14).

## 5. Kế hoạch increment

Mỗi increment: test đỏ ở biên mới trước → implement → `pnpm check` + `pnpm build` xanh → ghi bằng chứng vào đúng tài liệu của increment. Increment chạm UI dừng cho người dùng xem.

### 6A — Home API nền (P6-01)

- Domain `home.ts` (queue theo actor, next-action, rank) + contracts `home.ts` + module `home` (`GET /home` tính queue/count/item/today/projects) + `accessRequestsPending` cho Admin.
- Integration: đếm đúng phạm vi theo từng vai trò (QA toàn cục, manager chỉ dự án mình, member chỉ của mình, viewer chỉ đọc), `projectId` ngoài phạm vi 404, next-action đúng bảng mã, sắp xếp theo hạng.

### 6B — Home web thay thế toàn bộ (P6-01)

- Viết lại `home-page.tsx` theo §4.5; route `/` đọc `queue` từ URL; xóa lưới thẻ cũ.
- Kiểm tay 360/768/1440 + bàn phím cho chip/dòng việc; chụp màn hình các vai trò seed (admin/qa/manager/member/viewer) như các đợt trước.

### 6C — Hoàn thiện Debug center (P6-02)

- Endpoint reset D6-04 + nút UI hai lớp xác nhận + audit; test phủ định từng cổng (production không tồn tại, thiếu cờ, chưa đăng nhập, sai chuỗi xác nhận).
- Rà UI Kit đủ trạng thái cho pattern hiện có; test production: API debug 404 + bundle không chứa chunk debug.

### 6D — Accessibility và responsive (P6-03)

- Tạo checklist §3.3, chạy toàn bộ luồng, sửa phát hiện (token contrast, focus, reduced-motion, vùng chạm, nhãn aria còn thiếu) trong cùng increment; ghi kết quả từng luồng vào checklist.

### 6E — Rà bảo mật (P6-04)

- Chạy checklist §3.4 thành `security-review.md`: ma trận IDOR, origin-guard mọi method ghi, kiểm header thật, rà log/bundle tìm secret, `pnpm audit` + rà gói chờ phê duyệt của pnpm; sửa P0/P1 phát hiện được, ghi P2/P3 còn lại có chủ đích.
- Bổ sung test hồi quy cho header bảo mật và origin-guard nếu còn thiếu.

### 6F — Hiệu năng và quan sát (P6-05)

- Seed khối lượng (`perf-seed` trên DB test/perf), `perf-smoke` đo các API chính theo ngân sách §3.5, ghi `performance.md` (số đo trước/sau, kích thước bundle, truy vấn đã sửa nếu phát hiện N+1).
- Sửa trong phạm vi phát hiện đo được: index thiếu cho truy vấn hot, truy vấn lặp theo dòng, chunk bundle đầu.

### 6G — Khởi tạo dữ liệu + backup/restore (P6-06)

- CLI `provision-admin` + script xuyên suốt; runbook backup/restore; diễn tập restore vào DB trống trên dữ liệu dev có đủ bằng chứng, ghi biên bản.
- Kiểm tra lại cổng production của seed/reset/debug bằng test (chung với 6C/6E nếu đã xong).

### 6H — UAT và cutover (P6-07, P6-08)

- Chốt `uat-checklist.md` theo vai trò §3.7, chạy với người thật trên môi trường nội bộ, đóng P0/P1 hoặc ghi quyết định chấp nhận; ký nhận từng vai trò.
- Viết `cutover.md` theo §3.8, diễn tập các bước không phá dữ liệu (migrate trên DB trống + provision admin thử + smoke), chuẩn bị thông báo URL mới và quyết định bản cũ.
- **Exit gate Phase 6:** đúng roadmap §9 — UAT ký đủ vai trò, không P0/P1 mở, backup/restore đã diễn tập, debug không tồn tại trên production, runbook + liên hệ sự cố sẵn sàng, dữ liệu cấu hình tối thiểu đã nhập trên đích thật khi cutover.

## 6. Ma trận kiểm thử và truy vết

| Kiểm thử | Loại | Ánh xạ |
|---|---|---|
| Queue/next-action/rank theo actor | Unit `packages/domain` | P6-01 |
| Home đúng phạm vi + đếm + today + redaction run | API integration MySQL | P6-01, S-01/S-02 |
| Debug reset 4 cổng + production 404 + bundle sạch | API integration + server test | P6-02 |
| Luồng chính bằng bàn phím, 360/768/1440, zoom 200%, reduced-motion | Checklist tay `docs/uat/accessibility-checklist.md` | P6-03 |
| IDOR/origin/header/log-audit/bundle-`pnpm audit` | Integration + rà soát có biên bản | P6-04 |
| Số đo API chính + bundle + rà N+1 | `perf-smoke` trên DB seed khối lượng | P6-05 |
| Provision admin + restore diễn tập | Chạy thật có biên bản | P6-06 |
| UAT 5 vai trò + smoke cutover | Người thật + checklist ký nhận | P6-07, P6-08 |

Không Playwright/E2E browser, không axe tự động — giữ chủ trương test nhẹ đã chốt; checklist tay là cổng của P6-03/P6-07.

## 7. Review Focus — rủi ro dễ bỏ sót nhất

1. **Home rò số ngoài phạm vi:** mọi count/item đều sau scope như facet của list; test bằng từ khóa/dự án lạ quyền ở 6A.
2. **Hai nguồn “việc” lệch nhau:** Home dùng predicate riêng có thể lệch với danh sách yêu cầu — dùng chung hàm lọc của module requests trong truy vấn thay vì viết lại điều kiện quyền.
3. **Debug reset phá nhầm DB:** bốn cổng D6-04 + kiểm tra tên DB không chứa `prod` ở tầng service là lớp cuối; test phủ định ở 6C.
4. **Contrast token sửa một chỗ vỡ chỗ khác:** nếu phải đổi `--color-muted`, rà lại mọi nền (surface/soft/brand-soft/nav) trong checklist 6D.
5. **Backup không khôi phục được bằng chứng:** diễn tập phải tải thử file sau restore, không chỉ đếm bảng.
6. **Cutover quên biến môi trường:** bảng §3.8 lấy từ schema thật của `packages/config` tại thời điểm 6H (đối chiếu lại, không chép từ tài liệu này mù quáng).
7. **UAT bằng tài khoản seed:** seed chỉ thay được kỹ thuật; ký nhận phải là người thật từng vai trò như §3.7.

## 8. Definition of Done

- Ma trận §6 có bằng chứng ghi trong `docs/uat/` và `docs/runbooks/`; `pnpm check` + `pnpm build` xanh trên mọi increment; OpenAPI không lệch.
- Exit gate roadmap §9 đạt có chữ ký; không còn P0/P1 mở (hoặc chấp nhận bằng văn bản).
- Không seam sống song song: Home cũ bị thay thế hoàn toàn ở 6B; tài liệu roadmap chỉ đánh dấu đạt ở 6H.
- Phần chưa kiểm chứng (nếu có) nêu rõ trong từng biên bản thay vì mặc định đạt.

## 9. Thứ tự thực hiện và phụ thuộc

6A → 6B mạch Home. 6C độc lập sau 6B (chỉ dùng chung dữ liệu seed). 6D phụ thuộc 6B + các màn hình của Phase 5. 6E độc lập về code nhưng nên chạy sau khi bề mặt API ổn định (sau 6C). 6F phụ thuộc 6A (đo cả endpoint home). 6G độc lập kỹ thuật, cần trước 6H. 6H cuối, phụ thuộc mọi cổng trước.

## 10. Tài liệu phải đồng bộ theo increment

- Ở 6B: `domain-map` §4.1 (Home thành inbox queue + endpoint `/home`), `ui-foundation` (pattern chip queue nếu thêm ở `components/patterns`), roadmap giữ nguyên vai trò widget đã mô tả.
- Ở 6C: `ui-foundation` mục Debug (nút reset fixture).
- Ở 6H: CHANGELOG mục Phase 6, trạng thái roadmap theo exit gate, hai runbook là tài liệu vận hành chính thức.

## 11. Ngoài phạm vi Phase 6

Xem §4.7. Riêng việc phát hành lên môi trường thật thuộc quyết định vận hành tại 6H: tài liệu này đóng băng *cách* cutover, không tự nó thực hiện cutover.
