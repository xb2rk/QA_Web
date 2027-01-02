# Changelog

Mọi thay đổi đáng chú ý được ghi ở đây. Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/); phiên bản theo SemVer khi bắt đầu phát hành.

## [Unreleased]

### Added — Phase 5 increment 5G: nghiệm thu và đóng gate (2027-01-02)

- **Test bổ sung cho cổng §12.2**: hai xác nhận đổi thứ tự đồng thời cùng phiên bản (đúng một thành công, một `409`, thứ tự cuối là của người thắng); gửi lại `requeue` cùng revision trả 409 không tạo vị trí trùng; tải bằng chứng khi lượt `cancelled` bị từ chối `SERVER_RUN_STATE_CONFLICT`.
- **Checklist UI**: Edge headless qua CDP với phiên đăng nhập dev ở 360/768/1440px cho trang Hàng đợi, Lịch QA, Home và chi tiết yêu cầu Server — không tràn ngang, không lỗi console, control đều có tên truy cập được; sửa lỗi badge trạng thái bị cắt trong khối trục làn và gắn nhãn cho ô chọn tệp bằng chứng phát hiện qua ảnh chụp.
- **Tài liệu đóng gate**: sửa mẫu §10.2 đặc tả Hàng đợi theo D5-08 (bỏ kéo-thả/chuyển làn), đồng bộ `domain-map` (route `/server-queue` + dải theo dõi trên Lịch) và `ui-foundation` (pattern Phase 5); roadmap đánh dấu Phase 5 đạt thực tế qua 5A–5G; kế hoạch kỹ thuật Phase 5 thêm mục kết quả triển khai §12.

### Added — Phase 5 increment 5F: chốt redaction chéo và seed lượt mẫu (2027-01-02)

- **Lỗ rò đã vá**: lịch sử lượt (`GET /server-runs/:id/history`) trước đây trả nguyên snapshot chứa làn/vị trí cho cả người chỉ có `request:read`. Nay snapshot bị lược đệ quy mọi khóa hàng đợi (`lane`/`plannedLane`/`queuePosition`) khi người xem không có `server_queue:read`.
- **Phủ định chéo**: member bị `403` ở `GET /server-queue` và cả hai endpoint đổi thứ tự; body `/schedule` của cả member lẫn QA đều không chứa `plannedLane`/`queuePosition`/`queueVersion` (lane chỉ qua bảng Hàng đợi); lịch sử lượt của member không chứa snapshot hàng đợi trong khi QA vẫn thấy; người ngoài phạm vi nhận `404` ở chi tiết, lịch sử và khối lượt theo yêu cầu.
- **Seed 5F**: thêm sáu lượt mẫu đủ trạng thái (`scheduled` vị trí 1, `queued` vị trí 2, `in_progress`, `blocked`, `completed`, `cancelled`) kèm yêu cầu/sự kiện tương ứng trên DEMO và dòng singleton `server_queue_state`, idempotent theo tiêu đề (chạy lại không nhân đôi, kể cả trên DB đã seed từ Phase 3).
- **Kiểm chứng**: integration test phủ định chéo mới và khẳng định seed trong test DB (đủ sáu trạng thái, vị trí chờ `[1,2]`, một dòng queue state).

### Added — Phase 5 increment 5E: chuông thông báo trong ứng dụng + audit/refactor 5A–5D (2027-01-02)

- **API thông báo**: module `notifications` mới (`GET /notifications` với `unreadCount`, `POST /notifications/:id/read`, `POST /notifications/read-all`); chỉ dữ liệu của chính người dùng, đánh dấu của người khác trả 404.
- **Điểm ghi thông báo** (trong cùng transaction của nghiệp vụ, không tự báo cho người thao tác): yêu cầu mới → QA/Admin có quyền tiếp nhận; tiếp nhận/hoàn tất/hủy yêu cầu → người tạo; phiên được giao/đổi lịch/đổi người/hủy (kể cả hủy dây chuyền khi hủy yêu cầu) → người phụ trách; yêu cầu cấp tài khoản chờ duyệt → Admin; các sự kiện lượt Server đã ghi từ 5B. Thông báo phiên trỏ về yêu cầu chứa phiên để điều hướng được tới đúng nơi xem.
- **Web**: chuông ở topbar với badge chưa đọc (99+), mở panel là đánh dấu đã đọc toàn bộ, bấm mục điều hướng tới yêu cầu/lượt Server/trang Quản trị yêu cầu truy cập; đồng bộ bằng polling 30s riêng cho query thông báo (không websocket/SSE, không động vào chính sách refetch toàn cục).
- **Audit/refactor trên phần 5A–5D** (không tách package mới — ranh giới domain/contracts/api/web hiện tại vẫn đúng): scheduler tôn trọng `policy.timeZone` bằng Intl thay vì khóa cứng UTC+7 (thêm test múi giờ New York; sửa lỗi formatter lẫn giờ làm hỏng khóa ngày khi lần đầu chuyển đổi); bỏ hook chết `getRunForRequest` và cờ `wasTruncated` thừa sau khi tầng đếm kích thước chặn được file quá cỡ; gom khối ghi chuyển đổi trạng thái yêu cầu ở complete/cancel lượt thành một helper `recordRequestTransition`.
- **Kiểm chứng**: integration thông báo (đúng người nhận cho yêu cầu/phiên, cách ly đánh dấu đã đọc, 401 khi chưa đăng nhập) và toàn bộ test cũ xanh trên MySQL thật. Chưa kiểm chứng chuông bằng mắt trên trình duyệt thật — để ở checklist 5G.

### Added — Phase 5 increment 5D: bằng chứng lượt Server (2027-01-02)

- **Lưu trữ**: interface `FileStorage` trong `apps/api/src/lib/storage.ts` với driver local (thư mục git-ignore từ `STORAGE_LOCAL_DIR`); composition root tiêm driver, service không biết đường dẫn đĩa. Thêm `@fastify/multipart`.
- **API**: upload multipart (`POST /server-runs/:id/evidence`, chỉ người có `server_queue:manage`, khi lượt `in_progress`/`blocked`/`completed`), danh sách và tải xuống qua API xác thực đều theo quyền đọc yêu cầu. Kiểm tra magic bytes PNG/JPEG/WebP/PDF, tối đa 15 MiB/tệp và 20 tệp/lượt; ghi file trước rồi insert metadata trong transaction (lỗi thì xóa file, không tạo bản ghi treo); audit `evidence.uploaded`; `storageKey` không xuất hiện trong response.
- **Web**: mục Bằng chứng trong khối Lượt Server — danh sách (tên, dung lượng, người tải, thời điểm), tải xuống qua blob có xác thực, tải lên bằng nút chọn tệp với kiểm tra nhanh dung lượng/số lượng phía client (máy chủ là nơi quyết định).
- **Kiểm chứng**: integration MySQL thật cho upload hợp lệ + tải lại byte-identical, sai magic bytes, vượt 15 MiB (bắt cả trường hợp plugin cắt âm thầm tại giới hạn), tệp thứ 21, quyền tải lên và IDOR tải xuống.

### Added — Phase 5 increment 5C: web hàng đợi, khối lượt và lịch tích hợp Server (2027-01-02)

- **Trang Hàng đợi Server** (`/server-queue`, theo quyền `server_queue:read`): trục hai làn 09:00–24:00 giờ Việt Nam theo ngày với vạch hiện tại, khu đang chạy/tạm dừng/đang chờ/đã kết thúc; mobile hiện danh sách thay trục ngang. Đổi thứ tự bằng nút lên/xuống tạo thứ tự nháp, xem trước thay đổi (được xếp chỗ/đổi giờ/mất chỗ) rồi xác nhận kèm lý do; xung đột phiên bản thì bỏ nháp và tải lại. Lý do chặn Bắt đầu (chưa đến giờ/làn bận/chưa đầu làn) suy từ dữ liệu hàng đợi và hiện cạnh nút.
- **Khối Lượt Server trong chi tiết yêu cầu**: trạng thái, làn/vị trí (chỉ khi có `server_queue:read`), giờ dự kiến/thực tế kèm ghi chú mốc xác nhận trên web, hành động vòng đời dùng chung với bảng hàng đợi, lịch sử lượt thu gọn sau nút bật. Nút Tiếp nhận của yêu cầu `server` mở khóa; sửa yêu cầu bị khóa khi lượt đang chạy.
- **Lịch QA tích hợp Server**: khung Server trên lưới tháng (chip có chữ “Server”), panel ngày và view tuần gộp theo giờ bắt đầu; dải “Server trong ngày” đầu trang Lịch theo mẫu ServerMonitor của bản gốc (đang chạy/sắp chạy/chưa có chỗ/đã xong) với nút mở bảng Hàng đợi cho người có quyền. API `/schedule` trả khung Server đã redaction (không làn/vị trí với mọi người xem lịch).
- **Home**: widget “Lượt Server hôm nay” cho người có `server_queue:read`; widget phiên QA hôm nay chỉ đếm lượt QA.
- **Kiểm chứng**: unit test model hàng đợi (thứ tự nháp, cổng bắt đầu, gom nhóm theo dõi) và cập nhật test hành động yêu cầu; integration bổ sung cho khung Server trên lịch và lấy lượt theo yêu cầu theo quyền. Chưa kiểm chứng bằng mắt trên trình duyệt thật ở lượt này — checklist 360/768/1440 cho bảng Hàng đợi để ở 5G.

### Added — Phase 5 increment 5B: API lõi hàng đợi Server (2027-01-02)

- **Module `server-queue`** (`apps/api/src/modules/server-queue/`): mọi thao tác ghi khóa dòng `server_queue_state` trước rồi chạy scheduler thuần trong cùng transaction; ghi event + audit nguyên tử, lượt bị dời gián tiếp không tăng revision.
- **Tiếp nhận/hủy yêu cầu `server`**: `canTransitionRequest` mở accept cho cả hai loại; requests service gọi hook của server-queue trong cùng transaction (tạo lượt ở cuối hàng, hủy lượt + nén vị trí, chặn hủy khi đang chạy). Sửa yêu cầu bị chặn khi lượt `in_progress`.
- **API**: `GET /server-queue` (kế hoạch tươi theo `now` nhưng không ghi), reorder preview/confirm với `queueVersion`, các hành động lượt start/block/requeue/complete/cancel đúng điều kiện đặc tả §4.4, chi tiết lượt hai bản DTO theo quyền và lịch sử sự kiện phân trang. Hoàn tất/hủy lượt tự hoàn tất/hủy yêu cầu kèm sự kiện ở module requests.
- **Thông báo ghi sẵn cho lượt**: xếp chỗ/đổi lịch/mất chỗ/bắt đầu/tạm dừng/hoàn tất/hủy báo người tạo yêu cầu trong cùng transaction (chuông hiển thị ở 5E).
- **Kiểm chứng**: integration MySQL thật cho 20 accept đồng thời không trùng làn, đua version reorder, cổng DUE/BUSY/HEAD khi bắt đầu, vòng đời trọn vẹn, hủy hai chiều, redaction và chặn sửa khi đang chạy.

### Added — Phase 5 increment 5A: nền hàng đợi Server (2027-01-02)

- **Scheduler thuần** (`packages/domain/src/server-queue.ts`): chính sách v1 đóng băng, `scheduleServerQueue` đúng thuật toán đặc tả Hàng đợi §5.3 (không chen lên khi lượt đầu không có chỗ, neo lượt đang chạy, hòa chọn làn 1), máy trạng thái lượt và điều kiện bắt đầu có lý do chặn cụ thể. 24 tình huống bắt buộc + bất biến I1–I4/I6/I8 có unit/property test với `now` cố định.
- **Contracts**: DTO hàng đợi/loại bỏ đỏ (bản đầy đủ và bản lược bỏ trường hàng đợi), reorder preview/confirm, bằng chứng, thông báo trong ứng dụng, mã lỗi `SERVER_*`/`QUEUE_ORDER_INVALID`/`EVIDENCE_*` và audit action `server_run.*`; item lịch thành union phân biệt theo `kind` — nhánh Server không chứa làn/vị trí (I11).
- **Migration `0008_phase5_server_queue`**: `server_runs`, `server_queue_state`, `server_run_events`, `evidence_files`, `notifications` kèm CHECK/index theo đặc tả. Lịch web thu hẹp về item QA ở các bề mặt phiên hiện có cho tới 5C.
- **Kiểm chứng**: unit/property test scheduler và contracts xanh; migration chạy từ DB trống qua integration test DB. Chưa có API/UI hàng đợi (5B–5G); `canTransitionRequest` cho accept `server` mở ở 5B cùng lúc với hook nối requests để nhánh luôn mạch lạc.

### Added — Đặc tả và kế hoạch kỹ thuật Phase 6 (2027-01-02)

- Thêm `docs/specs/phase-6-technical-plan.md`: Home làm lại hoàn toàn dạng inbox queue (chip hàng đợi theo vai trò + dòng “việc tiếp theo”, endpoint `GET /home` tính phía server, xóa lưới thẻ số B3) và các cổng hoàn thiện go-live — Debug center có reset fixture bốn cổng, checklist accessibility, rà bảo mật, đo hiệu năng, provision Admin đầu tiên bằng CLI, diễn tập backup/restore, UAT theo vai trò và runbook cutover.

### Added — Đặc tả và kế hoạch kỹ thuật Phase 5 (2027-01-02)

- Thêm `docs/specs/phase-5-technical-plan.md`: freeze interface cho hàng đợi Server (scheduler thuần trong domain, migration `0008`, module `server-queue` nối requests bằng hook trong cùng transaction, redaction ở lịch, bằng chứng qua `FileStorage`) và kế hoạch incremental 5A–5G — không big-bang rewrite, merge khi đạt exit gate.
- Roadmap: mở rộng P5-10 thành chuông thông báo trong ứng dụng (polling 30s, không websocket/email) và liên kết tới kế hoạch Phase 5.

### Changed — Polish mật độ trang Yêu cầu/Lịch QA: ẩn nội dung phụ sau nút bật, panel ngày dạng sheet trên mobile (2027-01-02)

- **Lịch QA**: phiên đã hủy ẩn mặc định (toggle “Hiện phiên đã hủy” trên URL); thêm bộ lọc người phụ trách suy từ dữ liệu đã tải; màn nhỏ mở liên kết trần mặc định view tuần thay vì lưới tháng bị bóp; dưới `lg`, chọn ngày ở lưới tháng mở panel ngày dạng bottom-sheet (`Sheet` thêm mặt `bottom`) thay vì cột panel nằm dưới lưới; ô ngày không còn phần tử click lồng liên kết (nút chọn ngày + chip phiên tách riêng, “+N phiên nữa” bấm được); header ngày ở view tuần bấm sang view ngày và ngày hôm nay có viền nhấn.
- **Chi tiết yêu cầu**: lịch sử thay đổi thu gọn sau nút “Hiện lịch sử” (chỉ tải khi mở) thay vì luôn trải dài cuối trang; bỏ đoạn chú thích hệ thống dưới khối hành động.
- **Danh sách phiên QA**: phiên đã hủy ẩn sau nút “Hiện N phiên đã hủy”; tổng thời lượng tách đã hoàn tất/đang xếp cạnh ước lượng yêu cầu.
- **Form xếp phiên**: giờ nhập hiểu theo `Asia/Ho_Chi_Minh` thay vì múi giờ máy (khớp quy tắc nửa đêm phía API ở mọi máy); lỗi API theo trường (`details.fieldErrors`) hiện cạnh trường thay vì banner chung.
- **Kiểm chứng**: unit test mới cho model lịch (mặc định view tuần ở màn nhỏ, lọc phiên/người phụ trách, chuyển đổi giờ Việt Nam hai chiều); `pnpm check`/`pnpm build` xanh. Ý tưởng bottom-sheet, tự động tuần ở màn nhỏ và ẩn phiên đã hủy tham khảo tinh thần bản archived, không chép mã.

### Added — Home-lite theo vai trò và badge chờ tiếp nhận trên menu (B3, một phần P6-01) (2027-01-02)

- **Widget Home theo vai trò**: QA/Admin thấy số yêu cầu chờ tiếp nhận, đang xử lý và của mình đang mở (từ facet danh sách thật, kèm link lọc sẵn); quản lý dự án thấy số chờ tiếp nhận cộng dồn ở các dự án phụ trách; thành viên thấy yêu cầu của mình đang mở cộng dồn theo dự án tham gia; mọi người có quyền xem lịch thấy số phiên QA hôm nay. Widget lỗi tải thì ẩn thay vì hiện số liệu giả.
- **Badge menu**: mục Yêu cầu QA hiện số đang chờ tiếp nhận toàn workspace cho QA/Admin (chấm tròn khi sidebar thu gọn), cùng query key với danh sách/Home nên tự cập nhật sau mọi thao tác.
- **Phạm vi**: đây là bản lite của P6-01 — widget hàng đợi Server, thống kê quản trị nâng cao và nhật ký gần đây chờ Phase 5/6 như đặc tả gốc.

### Added — Phase 4: Lịch QA (phiên QA, chống trùng lịch, lịch tháng/tuần/ngày) (2027-01-02)

- **Nền (4A)**: domain thuần validate khung giờ phiên (tương lai, 15 phút–8 giờ theo bước 15 phút, không vượt nửa đêm `Asia/Ho_Chi_Minh` kể cả biên kết thúc đúng nửa đêm, chồng lịch nửa khoảng mở); migration `0007` thêm `qa_session_events`, cột `idempotency_key`/`payload_hash` và unique theo người tạo; contracts cho phiên/lịch (khoảng tối đa 93 ngày), bảy mã lỗi `QA_SESSION_*`/`REQUEST_NOT_ACCEPTED`/`IDEMPOTENCY_KEY_REUSED` và audit `qa_session.*`.
- **API (4B)**: module `sessions` — tạo phiên (chỉ yêu cầu `qa` đã tiếp nhận, khóa dòng người phụ trách + người tạo theo thứ tự id để chống trùng lịch đồng thời, replay idempotency cùng payload trả phiên cũ, khác payload trả 409), đổi lịch/đổi người/ghi chú theo revision, hoàn tất/hủy có lý do, danh sách người phụ trách QA/Admin đang hoạt động; `GET /schedule` phạm vi theo `schedule:read` (dự án ngoài phạm vi trả 404, archived ẩn với người thường). Hủy yêu cầu `qa` đã tiếp nhận hủy mọi phiên `scheduled` trong cùng transaction kèm sự kiện và audit từng phiên.
- **Web (4C–4D)**: mục Phiên QA trên chi tiết yêu cầu (tổng thời lượng cạnh ước lượng, dialog xếp/đổi phiên với lỗi theo đặc tả, hoàn tất/hủy có lý do) và trang `/calendar` tháng/tuần/ngày (lưới tháng tuần bắt đầu thứ Hai, chip phiên theo ngày Việt Nam, panel ngày, chuyển view giữ nguyên dự án + ngày neo trên URL, menu theo `schedule:read`). Ngày lễ chưa vào MVP theo annex đặc tả.
- **Kiểm chứng**: integration test trên MySQL thật cho đủ luồng gồm hai request đồng thời tạo phiên trùng giờ (đúng một thành công, một 409), idempotency replay/xung đột, cascade hủy và phạm vi lịch; UI đã chụp kiểm chứng bằng Edge headless ở 360/768/1440px cùng đợt polish với Phase 3 (chip lịch mobile chuyển sang chấm chỉ số, lưới widget Home cân đối).

### Changed — Hardening nền sau Phase 3: gom predicate quyền toàn cục, chuẩn hoá queries provisioning (2027-01-02)

- **`packages/access`**: thêm `hasGlobalScope` (Admin/QA toàn workspace), `isSystemAdmin` và `canReadArchivedProject` kèm unit test; service requests và member-service chuyển sang dùng predicate thay vì tự so `systemRole` rải rác (kèm gỡ tham số thừa trong helper nội bộ).
- **Web**: `hasGlobalRole(me)` là điểm gom duy nhất phía giao diện, dùng trong `permissions.ts` và `route-meta.ts` thay cho hai bản hardcode trùng nhau.
- **Identity**: `createProvisionedUser` ghi user qua `insertUser` trong `queries.ts` đúng khuôn module, bỏ insert trực tiếp khỏi `provisioning.ts`.
- **README**: ghi rõ cách dựng `TEST_DATABASE_URL` cho MySQL native local (script `setup-local-mysql.ps1` tạo `aether_test`) và cảnh báo không trỏ test DB vào database dev.

### Added — Phase 3: Yêu cầu QA (tạo/lọc/chi tiết/sửa/hủy/tiếp nhận/hoàn tất + lịch sử) (2027-01-02)

- **Dữ liệu + hợp đồng (3A)**: migration `0006` tạo bảng `requests` (một bảng cho cả hai loại, `CHECK` theo loại và trạng thái kết thúc), `request_events` và `qa_sessions` tối thiểu làm cổng hoàn tất cho Phase 4; contracts discriminated union theo `kind`, danh sách có facet/sort/`mine`/`openOnly`, lịch sử phân trang; bốn mã lỗi `REQUEST_*` 409 và năm audit action `request.*`. Domain thuần chứa máy trạng thái, quy tắc duration Server và chuẩn hoá tìm kiếm tiếng Việt.
- **API (3B–3C)**: module `requests` đủ tạo, danh sách toàn cục + theo dự án (phạm vi áp trước khi đếm/facet), chi tiết, lịch sử, sửa, tiếp nhận (chỉ `qa`, đúng quyết định D3-01), hoàn tất qua cổng phiên và hủy có lý do — mọi thao tác ghi khóa dòng + `expectedRevision`, ghi sự kiện và audit nguyên tử; dự án archived ẩn với người thường (404) và chặn cả Admin ghi.
- **Web (3D–3F)**: một list dùng chung cho toàn cục và tab dự án (URL state, tab QA/Server theo facet, bộ lọc đếm chip, thẻ mobile); form tạo/sửa dùng chung với chọn loại bằng thẻ, trường theo loại, xem trước dính, lỗi theo trường từ `details.fieldErrors` và banner xung đột revision giữ nguyên dữ liệu đang nhập; trang chi tiết canonical có khối “việc tiếp theo” (hành động luôn kèm lý do khi bị khóa), dialog hủy có lý do, timeline lịch sử phân trang, sao chép liên kết và quay lại đúng ngữ cảnh. Nút tạo chỉ hiện theo quyền trong phạm vi đang xem.
- **Nền lỗi web (A1)**: `ApiRequestError` chuyển về `lib/api/client.ts`, mang thêm `details`; một helper `throwOnApiError` dùng chung thay 4 bản copy trong các feature, `session.ts` re-export giữ tương thích import cũ.
- **Seed + kiểm chứng (3G)**: `seedDevDatabase` thêm 7 yêu cầu mẫu trên DEMO (đủ loại/trạng thái, kèm phiên đã hoàn tất và đang xếp) và dự án DEMO2 có một yêu cầu, seed idempotent; integration test ghim collation `utf8mb4_0900_ai_ci` cho tìm kiếm không dấu (D3-08). `pnpm check` với MySQL local thật xanh toàn bộ (213 test, gồm cả test collation/seed mới), `pnpm build` xanh và OpenAPI sinh lại ổn định; dev server HMR biên dịch sạch khi thêm route; chụp màn hình bằng Edge headless qua CDP ở 360/768/1440px cho Home/Danh sách/Form/Chi tiết/Lịch — không overflow ngang, các lỗi layout phát hiện qua ảnh (badge menu lệch khóa route, chip lịch mobile, nút hành động bị kéo giãn) đã sửa trong đợt polish kèm theo. Kiểm tra bằng mắt bằng bàn phím và nghiệm thu của người chịu trách nhiệm nghiệp vụ vẫn còn để đóng gate chính thức (roadmap §6 ghi “đạt thực tế” qua kiểm chứng tự động + ảnh chụp).

### Changed — Gỡ/hạ/khóa thành viên tự để trống slot PIC/QA + một dialog chỉnh sửa thành viên duy nhất + lịch cho mọi thành viên dự án (2027-01-02)

- **Bỏ chốt khoá phân công**: gỡ thành viên, hạ vai trò xuống Chỉ xem, hoặc khóa tài khoản khi người đó đang giữ PIC/QA không còn bị chặn `409 PROJECT_ASSIGNMENT_LOCKED` (đã gỡ khỏi contracts). Hệ thống thực hiện ngay và tự để trống các vị trí liên quan trong cùng transaction, ghi audit kèm danh sách vị trí đã trống (`clearedAssignments`) — không cần tìm người thay thế cùng lúc, quản lý dự án gán lại sau. Giữ nguyên các chốt khác (không gỡ quản lý cuối cùng nếu người thao tác không phải Admin).
- **Lịch QA cho mọi thành viên dự án**: `schedule:read` nằm sẵn trong cả ba gói vai trò dự án (`manager`/`member`/`viewer`); cơ chế grant thủ công theo thành viên giữ tương thích ở API nhưng không còn trên giao diện (bỏ cột “Xem lịch”, bỏ mục cấp quyền trong menu). Cập nhật ma trận quyền tương ứng; redaction hàng đợi Server giữ nguyên.
- **Một dialog “Chỉnh sửa thành viên”**: gộp đổi vai trò + chức danh + phân công PIC/QA (switch bật/tắt từng vị trí, cảnh báo khi chuyển vị trí đang có người giữ và khi hạ xuống Chỉ xem) và nút gỡ vào cùng một dialog; bỏ dialog Phân công riêng và nút “Phân công PIC/QA” trên toolbar. Cột Vai trò gộp thêm badge PIC/QA chính/QA phụ ngay dưới; bỏ cột Phân công riêng.
- **Toolbar tab Thành viên**: dưới `sm`, ô tìm kiếm chiếm trọn hàng đầu, nút Thêm thành viên xuống hàng dưới căn phải — hết cảnh tìm kiếm bị bóp hẹp ở bề rộng vừa (434px).
- **Kiểm chứng**: integration test trên MySQL thật cho cả ba đường gỡ/hạ/khóa (slot tự trống) 19/19 xanh; lưu thật qua dialog hợp nhất bằng trình duyệt (đổi chức danh, chuyển QA chính→QA phụ) rồi hoàn nguyên dữ liệu mẫu; chụp 360/434/1440 cho toolbar, thẻ thành viên và dialog.

### Changed — Dọn dẹp sau audit toàn repo: tách module API, đồng bộ tài liệu, chuẩn hoá UI/viewport (2027-01-02)

- **Module `projects` (API)**: tách `service.ts` (987 dòng) và `queries.ts` (830 dòng) thành `service-context` (kiểm quyền/DTO dùng chung) + 4 service con (`project`/`link`/`member`/`assignment`) và 4 file queries tương ứng theo thực thể. `ProjectsService` thành façade ủy quyền, giữ nguyên chữ ký công khai — routes và composition root không đổi; parity bằng integration test hiện có.
- **Module `identity`/`admin`**: chuyển `UserAdminService` và route quản trị người dùng từ `identity` sang module `admin` (đúng layout `{routes, service, queries}` của repo); `identity/repository.ts` đổi tên `queries.ts`, truy vấn quản trị tài khoản tách sang `admin/queries.ts`, identity xuất các truy vấn dùng chung qua `index.ts`. Gom helper trùng: `apiError` vào `lib/errors.ts` (xóa 2 bản copy ở projects/identity) và `toAccessActor`/`toGlobalActor` vào `lib/actor.ts` (xóa 5 chỗ tự dựng `AccessActor`).
- **Fixed — `resetDatabase` thiếu bảng Phase 2**: danh sách drop chỉ có 6 bảng Phase 1, từ file test thứ hai migrate lại đụng `Table already exists` (đây là lý do integration suite thực tế chưa từng xanh trọn vẹn). Bổ sung đủ bảng theo schema hiện tại; `seedDevDatabase` thêm tùy chọn `demoProject: false` để test không bị dự án DEMO làm nhiễu phạm vi; sửa 3 test đã lệch hành vi chốt ở 2A (cookie xóa ở path cũ), 2I (`ACCESS_REQUEST_PENDING` thay `AUTH_ACCOUNT_NOT_PROVISIONED` cho email `@garena.vn`), 2G (viewer không đủ điều kiện làm PIC/QA).
- **UI/viewport**: breakpoint chuẩn hoá bằng token `--breakpoint-sm: 48rem` trong `theme.css` (mọi `sm:`/`max-sm:` = 768px; sidebar từ `lg` 1024px) thay vì mỗi pattern tự chọn mốc; cỡ chữ metadata qua token `text-meta` (13px), bỏ toàn bộ `text-[…px]` cho chữ thường và mọi chữ dưới 12px; `Dialog` có `max-h` theo `dvh` + cuộn dọc để không tràn màn hình thấp; vùng chạm 44px dưới 768px cho nút phụ (gỡ chip lọc, xóa tìm kiếm, `Button` cỡ `sm` gồm cả Pagination); input mobile 16px chống zoom mặc định của iOS; bỏ `<button>` thô ở trang Danh bạ/`FilterBar`/`SearchInput` (dùng `Button`), command palette chuyển sang `div role="option"` đúng semantics combobox/listbox; `PageHeader` thêm `eyebrow`, layout Quản trị/Debug dùng chung thay vì tự viết `h1`; `DataTable` thêm meta `hideOnTablet` cho cột phụ để bảng vừa 768px.
- **Tài liệu**: đồng bộ README (trạng thái tới Phase 2, bỏ câu `/me` “rỗng tới Phase 2”, seed gồm `viewer@`), `ui-foundation` 1.2 (bỏ trạng thái “chưa nghiệm thu”, gộp mâu thuẫn §6.2/§6.3, thêm pattern Phase 2 + hệ breakpoint), SAD 1.1 (web được import `domain`, yêu cầu truy cập tự phục vụ vào phạm vi, kiểm boundary bằng script), kế hoạch Phase 2 lên 1.1, roadmap đánh dấu exit gate Phase 1/2, ADR-008 ghi đúng công cụ kiểm tra.
- **Kiểm chứng**: `pnpm check` với MySQL local thật xanh toàn bộ — 28 test files / 147 tests passed (trước đợt này khi thiếu DB là 104 passed + 43 skipped); `pnpm build` xanh, CSS production chứa media `48rem`/`64rem` đúng thiết kế; đo tràn ngang bằng CDP/Edge ở 360/768/1440px cho login, dự án, thành viên, quản trị (tài khoản/nhật ký/yêu cầu truy cập), tab Thành viên và Home — không tràn ngang trang, bảng Danh bạ + Tài khoản hết cuộn ngang ở 768px.

### Fixed — Race khởi động MySQL làm migrate trong Docker nhận ECONNREFUSED (2027-01-01)

- **Compose/migrate**: healthcheck MySQL chuyển từ socket (`-h localhost`) sang TCP (`-h 127.0.0.1 -P 3306`) kèm `start_period: 30s` — trước đây healthcheck xanh giả nhờ trả lời được từ temporary server lúc init trong khi server thật chưa listen ở 3306, khiến service `migrate` chết `ECONNREFUSED` dù đã qua lỗi `caching_sha2_password`. `migrateDatabase` nay retry tối đa 30 lần (giãn 2 giây) chỉ với lỗi kết nối tạm thời (`ECONNREFUSED`/`ENOTFOUND`/`ETIMEDOUT`/… kể cả khi nằm trong `cause` của Drizzle), lỗi auth/SQL vẫn throw ngay; kèm unit test cho classifier trong `packages/db/src/migrate.test.ts`. Đã kiểm chứng end-to-end: tắt mysqld local, chạy `packages/db/dist/cli-migrate.js` tự retry tới khi DB lên và hoàn tất migration.

### Changed — Bộ lọc dạng Popover neo nút + chuẩn hoá căn lề hàng thành viên (2027-01-02)

- **FilterBar kiểu Popover**: thay panel full-width bằng Popover nhỏ neo ngay dưới nút “Bộ lọc” ở mọi màn hình — control xếp dọc gọn trong popover, footer “Xóa bộ lọc / Đóng” đặt sát ngay dưới control nên chuột đi ngắn; hết khoảng trắng lưới thừa ở Audit Log/Dự án. Chip lọc đang áp dụng vẫn hiện dưới toolbar khi popover đóng. Đã kiểm chứng select lồng trong popover mở/chọn bình thường bằng trình duyệt thật.
- **Căn lề hàng thành viên**: ô bảng mặc định `text-left`; các hàng ở Danh bạ, tab Thành viên và Quản trị > Tài khoản thống nhất một khuôn flex avatar + tên/email bắt đầu từ lề trái (`w-full justify-start`), hết tình trạng tên bị căn giữa ở một số hàng.
- **Scripts**: bổ sung alias `format:write` (= `format`), `lint:check` (= `lint`) và `lint:write` (`eslint . --fix`) bên cạnh các lệnh cũ; đã chạy thử cả bốn lệnh đều hoạt động.

### Changed — Increment 2K: bộ lọc panel thống nhất + card dự án bấm cả card + header gọn (2027-01-02)

- **Bộ lọc một khuôn mọi màn hình**: `FilterBar` nay luôn hiện Search + nút “Bộ lọc” (badge đếm, chevron); bấm mở panel ngay bên dưới chứa các select dạng lưới (mobile 1 cột, desktop 2–3 cột) kèm Xóa bộ lọc/Đóng, đẩy nội dung xuống thay cho dialog. Khi panel đóng và có lọc đang áp dụng, hiện chip từng điều kiện có nút gỡ riêng. Áp dụng cho Dự án, Danh bạ, Tài khoản và Audit Log.
- **Card dự án**: toàn bộ card bấm được (stretched-link, menu 3 chấm bấm riêng), chân card hiện “Bắt đầu dd/mm/yyyy” thay cho thời gian cập nhật khó hiểu.
- **Header chi tiết dự án**: bỏ pill PIC/QA và badge “Đang hoạt động” khỏi header (chỉ hiện khi Đã lưu trữ); phân công xem đầy đủ ở tab Tổng quan/thành viên.
- **Tab Tổng quan**: bỏ khối Mã/Số thành viên, chỉ còn Mô tả + dòng meta (Ngày tạo · Cập nhật lần cuối · Số thành viên); card Phân công là bản tóm tắt chỉ-đọc dẫn sang tab Thành viên.
- **Hồ sơ**: bỏ dòng mô tả “thông tin trong phạm vi…” ở dialog hồ sơ thành viên (giữ mô tả ẩn cho accessibility) và các ghi chú thừa ở trang Hồ sơ cá nhân.
- **Session freshness**: bỏ override stale 5s/refetch-on-focus của session query (về mặc định 30s toàn cục) để alt-tab không còn cảm giác tải lại trang; mutation của chính người dùng vẫn làm tươi quyền ngay.
- **Kiểm chứng**: chụp Edge thật ở 1440px (lưới card dự án, header/Tổng quan dự án) và 360px (toolbar Bộ lọc ở Audit); `pnpm check` + `pnpm build` xanh.

### Changed — Increment 2J: header dự án gọn + tab Liên kết + filter mobile dialog (2027-01-02)

- **Header chi tiết dự án**: thêm tab Liên kết (tổng 4 tab, xuống hàng thay vì cuộn ngang), mobile hiện phân công dạng một dòng chữ thay pill, nút Lưu trữ/Khôi phục chuyển lên header (chỉ Admin); bỏ badge trạng thái trùng và khối Quản lý dự án ở tab Tổng quan, card Phân công ở Tổng quan thành bản tóm tắt chỉ-đọc dẫn sang tab Thành viên (nơi thao tác duy nhất).
- **Liên kết theo loại**: migration `0005` thêm `project_links.kind` (`repo`/`spreadsheet`/`wiki`/`other`); tab Liên kết riêng với lọc theo loại, icon + nhãn từng loại, thêm/sửa/xóa ngay tại tab.
- **Chức danh trong phân công**: summary PIC/QA ở header, card dự án và `/me` kèm `title` của người được phân công trong dự án đó, hiển thị cạnh tên (ví dụ PIC: A · GD).
- **Filter mobile kiểu dialog**: pattern `FilterBar` dùng chung — desktop search + select cùng hàng, mobile chỉ còn search + nút “Bộ lọc” (badge đếm số bộ lọc đang áp dụng) mở dialog xếp dọc các control kèm Xóa bộ lọc/Áp dụng; áp dụng cho Dự án, Tài khoản, Audit Log và Danh bạ (thêm lọc theo vai trò hệ thống cho `GET /members`).
- **Tab Hệ thống trong Quản trị**: trang chỉ-đọc gồm kiểm tra `/health/live` + `/health/ready` kèm thời gian phản hồi, phiên bản/môi trường build và số lượng tài khoản, dự án, bản ghi nhật ký (bản production-sạch của tab Hệ thống trong Debug).
- **Kiểm chứng**: chụp kiểm tra 360/1440 cho dialog Bộ lọc Audit, toolbar Danh bạ và card dự án bằng Edge thật; `pnpm check` + `pnpm build` xanh.

### Added — Increment 2I: yêu cầu cấp tài khoản tự phục vụ (2027-01-02)

- **Luồng đăng nhập**: email Google thuộc miền Garena đã xác minh nhưng chưa được provision nay tự tạo/cập nhật yêu cầu truy cập `pending` (migration `0004_access_requests`, mỗi email một hàng, đếm số lần gửi) và quay về trang đăng nhập với card thông báo “Đã gửi yêu cầu… chờ Quản trị viên duyệt” thay vì lỗi từ chối thẳng; yêu cầu bị từ chối chờ 7 ngày mới gửi lại được (`ACCESS_REQUEST_REJECTED`). Người ngoài miền Garena vẫn bị từ chối ngay.
- **Quản trị**: tab mới “Yêu cầu truy cập” trong khu Quản trị (badge số yêu cầu đang chờ): Admin lọc theo trạng thái, Duyệt kèm chọn vai trò hệ thống để cấp tài khoản trong transaction kèm audit, Từ chối kèm lý do tùy chọn; chỉ Admin (`user:manage`), xử lý trùng trả 409 `ACCESS_REQUEST_NOT_PENDING`.
- **Audit**: thêm action `user.access_requested`/`user.access_request_approved`/`user.access_request_rejected`.
- **Đặc tả**: cập nhật ma trận quyền, bản đồ sản phẩm, đặc tả auth và roadmap §14 theo quyết định đưa self-service vào Phase 2.
- **Kiểm chứng**: integration test cho luồng callback tạo pending → duyệt (đăng nhập được với vai trò đã chọn), từ chối + chặn gửi lại, phân quyền Admin; chụp kiểm tra trang duyệt bằng Edge thật (badge đếm, hàng chờ duyệt); `pnpm check` + `pnpm build` xanh.

### Changed — Increment 2H: điều hướng gọn + card dự án + hồ sơ sửa tên (2027-01-01)

- **Điều hướng dự án**: bỏ nút chuyển dự án trong header, thay bằng link “Tất cả dự án” quay về danh sách; menu 3 chấm của hàng/card dự án có icon cho Mở dự án. Trên mobile header dự án chỉ hiện PIC + QA chính (QA phụ xem ở card Phân công tab Tổng quan).
- **Danh sách dự án dạng lưới card**: mỗi dự án một card thoáng (mã + trạng thái, tên lớn, khối phân công PIC/QA chính/QA phụ, chân card gồm số thành viên và ngày cập nhật); toggle “Kèm đã lưu trữ” mở cho cả thành viên thường để xem lịch sử dự án của chính mình (Admin/QA xem toàn bộ bản lưu trữ).
- **Chức danh theo dự án**: migration `0003` thêm `project_members.title` (nhãn tự do tối đa 60 ký tự như Dev/PM/GD, không cấp quyền); gán khi thêm thành viên và sửa cùng dialog đổi vai trò; hiển thị ở tab Thành viên, dialog hồ sơ thành viên và trang Hồ sơ.
- **Quản trị**: tab “Người dùng” đổi tên thành “Tài khoản” cho rõ khác biệt với Danh bạ (trang Thành viên); các trang con bỏ tiêu đề trùng với header Quản trị, thêm cột Ngày tạo; Nhật ký lọc thêm theo Loại đối tượng và có hàng card trên mobile.
- **Bảng mobile**: `DataTable` hỗ trợ render hàng dạng card riêng cho mobile (đầy đủ thông tin, không cuộn ngang) áp dụng cho tab Thành viên, Danh bạ, Tài khoản và Nhật ký; desktop giữ nguyên bảng đầy đủ thông tin.
- **Hồ sơ cá nhân**: cho tự sửa tên hiển thị qua `PATCH /me/profile` (chỉ tên; email/vai trò/trạng thái vẫn do Admin quản lý, có ghi audit `user.profile_updated`); Quyền hiệu lực mặc định thu gọn với nút Xem chi tiết và nhãn quyền bằng tiếng Việt; khuôn avatar + tên/email cùng hàng cho cả dialog hồ sơ thành viên lẫn trang Hồ sơ để không bị truncated trên điện thoại.
- **Roadmap**: bổ sung ghi chú archetype widget cho P6-01 (Home theo vai trò sau khi có dữ liệu Phase 3–5).
- **Kiểm chứng**: integration test cho sửa tên của chính mình + toggle lưu trữ theo phạm vi + chức danh; chụp kiểm tra Edge thật ở 360/1440 (card dự án, Quản trị > Tài khoản, Hồ sơ); kiểm chứng sống endpoint sửa tên trên API dev.

### Changed — Increment 2G: siết phân công + mobile bảng (2027-01-01)

- **Phân công đủ điều kiện**: PIC/QA chính/phụ chỉ gán cho thành viên `manager`/`member` đang hoạt động (viewer bị từ chối 409 `PROJECT_ASSIGNEE_NOT_ELIGIBLE`); hạ vai trò người đang giữ phân công xuống viewer bị chặn 409 `PROJECT_ASSIGNMENT_LOCKED`; thêm thành viên bằng email chưa có tài khoản trả 404 `MEMBER_USER_NOT_FOUND` với hướng dẫn nhờ Admin cấp tài khoản.
- **Guard web theo membership thật**: route/guards và helper quyền chỉ tin quyền của chính dự án khi người dùng thuộc dự án đó; người không thuộc dự án chỉ dùng fallback toàn cục khi là Admin/QA hệ thống (chặn rò quyền qua tập quyền hợp nhất của `/me`).
- **Mobile cho bảng**: `DataTable` hỗ trợ cột `hideOnMobile` (Ngày tham gia, Phân công, Xem lịch ở tab Thành viên; Ngày tạo + Đăng nhập gần nhất ở Người dùng; Đối tượng ở Nhật ký) và padding bảng thu gọn trên mobile; hàng dự án đưa trạng thái xuống dòng phụ trên mobile để tên không bị cắt.
- **Tinh chỉnh trang**: card Phân công ở tab Tổng quan dự án; bấm tên ở Danh bạ mở Xem hồ sơ; thêm bộ lọc Loại đối tượng cho Nhật ký và cột Ngày tạo cho Người dùng; Home có lối tắt theo quyền (Tạo dự án mở sẵn dialog qua `?create=1`, Danh bạ).
- **Kiểm chứng**: integration test cho eligibility/hạ viewer/email lạ (MySQL thật ở CI), unit test helper quyền theo membership; chụp kiểm tra 360/768/1440 bằng Edge thật.

### Fixed — Test trên điện thoại qua LAN bị chặn bởi Origin guard (2027-01-01)

- **Origin guard**: khi chạy Vite với `--host` và mở từ điện thoại trong cùng mạng LAN, `Origin` là IP riêng (ví dụ `http://192.168.x.x:3000`) khác `PUBLIC_APP_URL=http://localhost:3000` nên mọi request ghi trả `403 AUTH_ORIGIN_INVALID` (“Yêu cầu không đến từ ứng dụng hợp lệ”). Nay ở `development`/`test`, origin thuộc loopback/mạng riêng (gồm `100.64/10` cho Tailscale) có cùng giao thức và cổng với `PUBLIC_APP_URL` được chấp nhận; origin công khai, sai cổng/giao thức vẫn bị chặn, và production giữ nguyên một origin cấu hình. Bổ sung biến tùy chọn `ALLOWED_ORIGINS` (phân cách dấu phẩy, production bắt buộc HTTPS) cho các origin tường minh ngoài `PUBLIC_APP_URL`. Đăng nhập Google trên điện thoại vẫn quay về `PUBLIC_APP_URL` nên luồng test qua LAN dùng dev login như trước.

### Changed — Increment 2F: tinh gọn điều hướng, danh sách và hồ sơ (2027-01-01)

- **Điều hướng**: sidebar tách nhóm `QUẢN TRỊ` riêng (chỉ Admin thấy); layout Quản trị chuyển sang tab kiểu Debug hub (tiêu đề nhỏ + pill tabs Người dùng/Nhật ký kiểm toán) thay sub-navigation dọc.
- **Danh sách dự án**: gộp mã + tên thành một cột hai hàng; hiện chip PIC và QA chính (avatar + tên) thay cho việc chỉ giấu số lượng; bỏ nút mũi tên thừa; menu 3 chấm (chỉ Admin) gồm Mở dự án và Lưu trữ/Khôi phục.
- **Trang Thành viên**: menu 3 chấm từng hàng (Xem hồ sơ, Thêm vào dự án… khi có quyền quản lý thành viên ở dự án nào đó, Mở trong Quản trị với Admin); nút **Cấp tài khoản** ở header cho Admin mở sẵn dialog cấp ở trang Quản trị (`?create=1`); endpoint mới `GET /members/:userId` trả chi tiết theo phạm vi người xem.
- **Hồ sơ cá nhân**: thay dialog bằng trang `/profile` riêng (tài khoản, quyền hiệu lực theo nhóm, dự án kèm vai trò/chip PIC-QA/quyền xem lịch); `/me` trả thêm cờ `isPic`/`qaPosition` cho từng dự án.
- **API**: `ProjectSummary` thêm `qaPrimary` (tải theo lô); sửa vòng lặp re-render trong dialog thêm-vào-dự-án (đã có test route Thành viên hồi quy).
- **Kiểm chứng**: chụp kiểm tra trực quan bằng Edge thật ở 1440px (danh sách dự án, Quản trị, Thành viên, Hồ sơ) và 360px (danh sách dự án không tràn ngang).

### Added — Increment 2E: giao diện web Phase 2 (2027-01-01)

- **Patterns dùng thật đầu tiên**: `DataTable` (TanStack Table, skeleton/empty/error), `FilterBar` + `SearchInput` debounce, `Pagination`, `StatusBadge` (trạng thái dự án/tài khoản), `ConfirmDialog`, `ProjectHeader` (mã + trạng thái + dải phân công PIC/QA chính/phụ + tab + chuyển dự án giữ tab), thêm primitive `Table` và export `DialogFooter`.
- **Routes**: `/projects` (danh sách dạng hàng trong panel, tìm kiếm + lọc archived cho Admin/QA toàn cục, tạo dự án với mã tự điền từ thuật toán domain), `/projects/$projectId` layout + tab Tổng quan (thông tin, link CRUD, archive/restore)/Yêu cầu (khung chờ Phase 3)/Thành viên (bảng thành viên, thêm/đổi vai trò/cấp quyền xem lịch/gỡ, dialog phân công PIC/QA), `/members` danh bạ tối giản, `/admin` layout sub-navigation dọc (Người dùng: cấp/sửa/khóa-mở tài khoản; Nhật ký kiểm toán: lọc actor/hành động/thời gian + xem chi tiết JSON).
- **Guard theo dự án**: metadata route thêm `projectParam`, guard `beforeLoad` kiểm quyền trong đúng dự án từ `/me` (Admin/QA toàn cục được qua); menu không bao giờ sinh link chứa `$param`. Mọi bộ lọc/phân trang nằm trên URL search params đã kiểu hoá; mutation thành viên/quyền invalidate query danh sách, chi tiết và `/me`.
- **Seed dev**: thêm `viewer@garena.vn` và dự án mẫu `DEMO` (member@ là Quản lý+PIC, qa@ là QA chính, viewer@ chỉ xem) để kiểm tra đủ nhóm người dùng bằng phiên thật; Debug hub liệt kê thêm tài khoản viewer.
- **Dọn dẹp & hiệu năng**: xoá primitive chỉ trưng trong UI Kit mà chưa có màn hình nghiệp vụ dùng (`slider`, `toggle`, `progress`, `radio-group` kèm demo và dependency); bật code-splitting theo route — chunk JS chính giảm 710.772 B → 584.333 B, chunk debug tách riêng 58.819 B.
- **Tests**: router test guard theo dự án (đúng/thiếu membership), component test cho Pagination/SearchInput/ConfirmDialog/DataTable/StatusBadge. Kiểm tra trực quan bằng trình duyệt thật (Edge headless) ở 1440/768/360px cho danh sách dự án, tổng quan, thành viên, quản trị và nhật ký.

### Added — Increment 2D: phân công dự án + quản trị tài khoản/audit (2027-01-01)

- **Phân công theo dự án** (tách khỏi quyền truy cập): migration `0002` thêm `projects.pic_user_id` và bảng `project_qa_positions` (QA chính/phụ, unique theo dự án). API `PUT /projects/:id/pic` và `PUT /projects/:id/qa-positions` (người được gán phải là thành viên đang hoạt động); DTO dự án trả thêm `pic`/`qaPositions`, DTO thành viên trả `isPic`/`qaPosition`. Gỡ thành viên đang giữ phân công trả 409 `PROJECT_ASSIGNMENT_LOCKED`.
- **Quản trị tài khoản** (`identity/users.ts` + routes): Admin provision tài khoản theo email (tái dùng `createProvisionedUser` trong transaction), đổi tên/vai trò hệ thống, khóa tài khoản kèm thu hồi mọi phiên và mở khóa; hạ quyền/khóa Admin đang hoạt động cuối cùng bị chặn trong transaction khóa tập hợp Admin, khóa người đang giữ PIC/QA vị trí bị chặn. Danh bạ `GET /members` chỉ gồm tài khoản đang hoạt động.
- **Audit**: `GET /admin/audit` lọc theo actor/action/loại+id đối tượng/khoảng thời gian, phân trang, kèm tóm tắt actor; chỉ Admin.
- **Tests**: integration cho phân công + chốt gỡ người giữ vị trí, provision/role/khóa/thu hồi phiên, Admin-cuối kể cả hai Admin tự hạ quyền lẫn nhau đồng thời, danh bạ và lọc audit (MySQL thật ở CI); đã smoke trực tiếp trên API dev gồm chặn khóa PIC (409) rồi khóa/mở khóa sau khi tháo phân công.

### Added — Increment 2C: API dự án/thành viên (2027-01-01)

- **Module projects** (`routes/service/queries`): vòng đời dự án (tạo kèm mã tự sinh khi bỏ trống, sửa kèm `expectedRevision`, lưu trữ/khôi phục), link dự án (chỉ http/https, xóa mềm, sắp xếp), thành viên (thêm bằng email, đổi vai trò, gỡ mềm kèm thu hồi grant, kích hoạt lại không hồi sinh grant) và cấp/thu hồi `schedule:read` qua `PUT .../grants`.
- **Phân quyền đúng thứ tự đặc tả**: endpoint toàn cục kiểm `can()` trước khi tải bản ghi (403); endpoint theo dự án tải dự án + kiểm `project:read` trước (404 ngoài phạm vi) rồi capability riêng (403); ghi vào dự án đã lưu trữ trả 409 `PROJECT_ARCHIVED`.
- **Đồng thời**: transaction khóa dòng project serialize mọi thay đổi membership; chặn gỡ/hạ quản lý dự án cuối cùng (Admin hệ thống được miễn theo ma trận); sửa dự án kiểm revision nguyên tử. Mọi mutation ghi audit trong cùng transaction.
- **OpenAPI**: sinh lại client gồm 9 path `/projects*`; `@aether/api` khai báo thêm dependency workspace `@aether/domain`.
- **Tests**: integration cho CRUD/phạm vi/revision/archive/link/thành viên/grant, chặn quản lý cuối kể cả hai quản lý gỡ nhau đồng thời, và kiểm tra audit (chạy MySQL thật ở CI). Đã smoke trực tiếp trên API dev: tạo dự án, thêm manager, tạo link, chặn URL xấu, cấp grant, sửa theo revision, archive.

### Added — Increment 2B: dữ liệu dự án/thành viên + `/me` thật (2027-01-01)

- **Database**: migration `0001_certain_zarek` tạo `projects`, `project_links`, `project_members`, `project_member_grants` (unique mã dự án/cặp thành viên/grant, khóa ngoại trong cùng module, `user_id` tham chiếu mềm sang module identity). Đã áp vào DB dev local bằng `pnpm db:migrate`.
- **Contracts**: thêm `projects.ts` (DTO + request schema cho dự án/link/thành viên/grant; mã dự án chuẩn hoá 2–16 ký tự, URL link chỉ http/https) và `users.ts` (admin user/provision/cập nhật/danh bạ); `/me` thêm `code` + `status` cho từng dự án.
- **Domain**: `generateProjectCode`/`resolveUniqueProjectCode` thuần trong `@aether/domain` kèm unit test (bỏ dấu, chữ đầu các từ, hậu tố số khi trùng).
- **API**: module `projects/queries.ts` tải memberships thật cho `/me` qua composition root; `AccessService` bỏ loader rỗng mặc định (bắt buộc truyền loader). `/me` trả dự án kèm mã/trạng thái/grant và quyền theo dự án, gồm cả dự án đã lưu trữ để hiển thị chỉ-đọc.
- **Tests**: unit test sinh mã + contracts (mã dự án, URL, phân trang); integration test `/me` với membership + grant và ràng buộc unique ở DB (chạy trên MySQL thật ở CI).

### Changed — Increment 2A: nền cho Phase 2 (2027-01-01)

- **Contracts**: thêm `common.ts` (pagination dùng chung `page`/`pageSize`/`search` và hàm sinh list response `{items,page,pageSize,total}`), `audit.ts` (registry 17 audit action của Phase 2) và 9 mã lỗi mới (`FORBIDDEN`, `PROJECT_CODE_EXISTS`, `PROJECT_ARCHIVED`, `PROJECT_NOT_ARCHIVED`, `PROJECT_REVISION_CONFLICT`, `LAST_MANAGER_REQUIRED`, `LAST_ADMIN_REQUIRED`, `MEMBER_ALREADY_EXISTS`, `USER_NOT_ACTIVE`) kèm thông điệp tiếng Việt; OpenAPI/client sinh lại chỉ khác ở enum mã lỗi mở rộng.
- **Database executor**: `@aether/db` xuất type `DatabaseExecutor` (`Database | DatabaseTransaction`); repository/provisioning/`writeAuditEvent` nhận executor để chạy trong transaction. Thêm integration test rollback/commit trên MySQL thật (chạy ở CI).
- **Auth đa-cookie**: endpoint `/me` thử mọi giá trị `qa_session` trong header Cookie thay vì chỉ giá trị đầu tiên parser giữ lại, và logout thu hồi mọi phiên được gửi lên — phiên V2 đã cấp trước Increment 0 vẫn dùng được ngay cả khi cookie cũ của QA_Web chưa bị xóa. Test support `getCookieValue` bỏ qua các header xóa-cookie rỗng.
- **Web session freshness**: session query dùng `staleTime` 5 giây + `refetchOnWindowFocus` riêng (mặc định toàn cục giữ nguyên), để thay đổi quyền phản ánh lên UI ở lần điều hướng/quay lại cửa sổ kế tiếp.
- **Test equivalence**: bổ sung đối chiếu enum vai trò hệ thống/dự án giữa `packages/access`, `packages/contracts` và `packages/db` (đối chiếu capability đã có từ trước, đều chạy không cần DB).
- **Dev/docs**: `.env.example` ghi chú `TEST_DATABASE_URL` cho integration test ở local. Baseline bundle trước đợt code-splitting 2E (đo bằng `pnpm build`): JS chính 710.772 B, chunk debug 113.968 B, CSS 41.193 B.

### Fixed — Vòng lặp đăng nhập do cookie cũ của QA_Web che phiên mới (2027-01-01)

- **Auth cookie**: bản QA_Web gốc từng đặt cookie `qa_session` ở path `/api` và `/v1` trên cùng host localhost. Trình duyệt gửi cookie path dài hơn trước và parser của Fastify giữ giá trị đầu tiên, nên token cũ che token V2 (path `/`) khiến đăng nhập lặp vô hạn (đã tái hiện: cookie cũ đứng trước → `/me` 401, cookie mới đứng trước → 200). Từ nay `setSessionCookie`/`clearSessionCookie` xóa luôn các cookie ở path `/api`, `/v1`, `/api/v1` mỗi lần phát hành/thu hồi phiên; đăng nhập lại một lần sẽ tự dọn cookie cũ, không cần xóa tay.

### Changed — Increment 0 Phase 2: hardening nền trước nghiệp vụ (2027-01-01)

- **API composition**: tách `apps/api/src/server.ts` thành `app/openapi.ts` (đăng ký Swagger/OpenAPI), `app/modules.ts` (khởi tạo service + đăng ký module identity/access/debug) và `app/spa.ts` (static SPA + not-found). `buildServer`/`createBaseServer` giữ nguyên chữ ký; OpenAPI sinh lại không khác bản đã commit.
- **Bảo mật**: thêm `@fastify/helmet` — mọi response có `x-content-type-options: nosniff`, `X-Frame-Options: DENY`, CSP `default-src 'self'` (nới `style-src 'unsafe-inline'`, ảnh/font `data:`/`blob:`), `Referrer-Policy: same-origin`.
- **Sửa lỗi tiềm ẩn từ Phase 1E**: not-found handler trước đây được đặt hai lần (ở `createBaseServer` và ở fallback SPA) khiến API không khởi động được khi cấu hình `WEB_DIST_DIR` — nay đặt đúng một lần trong `app/spa.ts`, kèm regression test phục vụ SPA và envelope 404 cho API.
- **Web/boundary**: các feature `auth`, `home`, `forbidden`, `not-found`, `debug` có `index.ts` export page mức route; route import qua index thay vì đường dẫn sâu. `scripts/check-boundaries.mjs` nhận diện alias `@/`, thực thi allowlist package cho web (chỉ `@aether/contracts`, `@aether/domain`) và cấm import sâu vào feature/module khác kể cả từ route file.
- **Trang đăng nhập**: khôi phục tranh phong cảnh canvas của bản QA_Web gốc trong component `CoverLandscape` mới (8 lớp đồi lượn sóng, rừng thông dày dần, đàn chim, grain) thay cho SVG zigzag phẳng trước đây; màu qua token `--color-cover-*`, vẽ lại có rAF-throttle khi resize, grain dạng tile thay vì duyệt từng pixel, thêm quầng sáng mặt trời; lockup ở 28% (desktop) / 32% (mobile) như bản gốc.

### Fixed — MySQL 8.4 caching_sha2_password làm migrate trong Docker exit 1 (2027-01-01)

- **DB client**: thêm `allowPublicKeyRetrieval: true` vào cấu hình mysql2 pool (`packages/db/src/client.ts`). Trên MySQL 8.4 Docker mới khởi tạo, cache `caching_sha2_password` trống nên lần đăng nhập đầu của user `aether` cần RSA public key; mysql2 mặc định từ chối lấy key qua kết nối không TLS khiến service `migrate` (và API) chết ở query đầu tiên — đây là lỗi CI job docker gặp phải, còn local native thì không vì MySQL CLI đã đăng nhập trước làm nóng cache. Đã tái hiện bằng user/database mới trên MySQL native (cùng thông điệp lỗi) và kiểm chứng `packages/db/dist/cli-migrate.js` chạy thành công sau khi sửa. Chỉ bật trên mạng tin cậy (loopback/Docker network); production qua mạng không tin cậy phải dùng TLS.

### Added — Script setup MySQL native cho Windows (2027-01-01)

- Thêm `scripts/setup-local-mysql.ps1`: cài Oracle.MySQL 8.4 qua winget nếu chưa có (UAC do người dùng duyệt), khởi tạo data dir trong `.local/mysql` (đã gitignore) bằng `--initialize-insecure`, chạy mysqld nền bind `127.0.0.1:3306`, tạo database `aether`/`aether_test` và user `aether/aether` khớp `.env.example`. Script idempotent (chạy lại không init lại data dir cũ), dừng mysqld bằng `-Stop` theo pid file, và không tự tạo `.env`. Đã kiểm chứng end-to-end trên máy dev: cài 8.4.9 qua winget, chạy script, `pnpm db:migrate` + `pnpm db:seed` thành công (bảng `users` có 3 tài khoản seed).

### Fixed — Dockerfile runtime, compose tự migrate, CI thêm smoke test Docker (2027-01-01)

- **Dockerfile**: bỏ hai dòng copy `tooling/tsconfig/package.json` không tồn tại (gây lỗi `failed to calculate checksum ... not found`). Thêm stage `prod-deps` cài `pnpm install --prod --frozen-lockfile --filter @aether/api...` để image runtime chỉ chứa dependency production của API và các package nó phụ thuộc (trước đây runtime thiếu `node_modules` theo từng package nên container sẽ crash `ERR_MODULE_NOT_FOUND`, đồng thời kéo cả devDependencies vào image). Runtime chuyển sang image node trơn (không corepack), chạy `USER node` với thư mục storage thuộc user `node`, thêm `HEALTHCHECK` `/health/live`.
- **Compose**: thêm service `migrate` chạy `packages/db/dist/cli-migrate.js` một lần bằng cùng image `aether:local`; app phụ thuộc `service_completed_successfully` nên `docker compose up` chạy được ngay sau khi pull mà không cần migrate tay. Healthcheck của app chuyển sang `/health/ready`.
- **CI**: job `docker` đổi tên thành "Docker build + smoke test" — build bằng Buildx (`load: true`, tag `aether:local`, cache GHA), rồi `docker compose up` đúng stack của người dùng và kiểm tra `/health/ready`, `/health/live`, trang web `/`; in log compose khi fail và teardown bằng `down -v`.

### Added — Phase 1E: Docker, log JSON, CI chuyên nghiệp (2026-12-31)

- **Docker**: thêm `Dockerfile` multi-stage (build packages + web + API), `.dockerignore`, và `infra/compose.yaml` có service `app` + `mysql` (healthcheck). API phục vụ SPA từ `WEB_DIST_DIR` cùng origin, có fallback `index.html` cho route SPA (không nuốt `/api/*`, `/health/*`).
- **Config/API**: thêm `WEB_DIST_DIR` (optional) vào `@aether/config`; Fastify bật log JSON/Pino (redact header cookie/authorization và body nhạy cảm), tắt logger trong test.
- **CI**: viết lại `.github/workflows/ci.yml` theo hướng rõ ràng — trigger `push` (`master/main`), `pull_request`, `workflow_dispatch`; `permissions: contents: read`; `concurrency` cancel-in-progress; không `continue-on-error`. Job `check` (MySQL 8.4 service) chạy format/lint/boundaries/typecheck/test/build + OpenAPI drift; job `docker` build image bằng Buildx.
- **Script/Docs**: `db:up` chỉ bật MySQL; thêm `docker:up`/`docker:down`; cập nhật `.env.example`, README, plan Phase 1.

### Changed — UI Kit gallery đầy đủ (2026-12-31)

- Mở rộng `/debug/ui-kit` thành gallery debug-only theo yêu cầu chủ sở hữu: thêm demo cho Input/Search/Textarea, Select, Dropdown, Checkbox, RadioGroup, Switch, Slider, Progress, Toggle, Dialog/Sheet/AlertDialog, Popover, Tooltip, Button/Badge, Toast/Empty/Error/Skeleton, Avatar/Breadcrumb/Pagination, Table mẫu và token thương hiệu.
- Thêm primitive Radix/shadcn thật trong `apps/web/src/components/ui`: `textarea`, `select`, `checkbox`, `radio-group`, `switch`, `slider`, `progress`, `toggle`, `popover`, `alert-dialog` (đồng bộ token Aether, cursor/focus/disabled/aria-invalid).
- Cập nhật `docs/specs/ui-foundation.md` để ghi rõ ngoại lệ gallery debug-only được phê duyệt; pattern nghiệp vụ nặng (DataTable/FilterBar/DetailDrawer/ProjectHeader) vẫn defer tới phase có màn hình thật.
- Ghi chú package: repo dùng pnpm catalog (`pnpm-workspace.yaml` + `catalog:` trong `package.json`), nên version được khai báo ở catalog; đã kiểm tra phiên bản mới nhất bằng `pnpm view`/`npm view` và cài bằng `pnpm install` (lockfile đã pin). Cách gọn hơn: `pnpm --filter @aether/web add <pkg>@latest --save-catalog`.

### Changed — Tối ưu meta, prefetch và cấu trúc CSS (2026-12-31)

- **Meta/title**: bổ sung `description`, `theme-color`, `color-scheme`, `robots noindex,nofollow` trong `index.html`; `RootLayout` đặt `<title>` theo `staticData.title` của route (`Tổng quan · Aether`, `Đăng nhập · Aether`, `Không tìm thấy trang · Aether`, …).
- **CSS**: tách `styles/tokens.css` thành `styles/theme.css` (token ngữ nghĩa + `@theme` animation/keyframes), `styles/base.css` (`@layer base`: reset, typography, focus-visible, antialiased, `::selection`, smooth scroll + `scroll-padding-top: 72px`, reduced-motion) và `styles/index.css` chỉ import; bỏ token không dùng (`--text-13`, `--app-version`); animation dùng utility `animate-fade-in/page-in/login-fade-up/slide-in-*`; `:focus-visible` vào layer base để `focus-visible:outline-mint` trên sidebar không bị ghi đè.
- **Prefetch**: router đặt rõ `defaultPreload: 'intent'`, `defaultPreloadStaleTime: 30_000`, `defaultPreloadDelay: 50`, pending 150ms; test thêm assertion `<title>` theo route.
- Ghi chú còn lại: bundle chính ~702 kB (React/Router/Radix) vẫn cảnh báo >500 kB của Vite; debug chunk đã tách riêng. Có thể tách vendor chunk khi có nhiều route nghiệp vụ.

### Changed — Phase 1D làm lại: Batch 3 Debug hub, header search, hồ sơ & dọn cuối (2026-12-31)

- **Debug hub**: `/debug` dùng toolbar gọn (`<h1>Debug</h1>` nhỏ + thanh tab nâu Tổng quan / Hệ thống / Tài khoản dev / UI Kit, bỏ PageHeader mô tả dài, tab wrap trên mobile); Tổng quan hiển thị tài khoản, quyền theo nhóm, dự án, cờ auth; Hệ thống gọi `/health/live`, `/health/ready` qua Vite proxy kèm HTTP status + thời gian phản hồi, gộp OpenAPI vào card Thông tin build; Tài khoản dev đổi nhanh giữa 3 tài khoản seed qua `/api/v1/debug/auth/login` (cập nhật lại phiên thật) và nút đăng xuất; UI Kit bỏ PageHeader trùng, thêm Dialog. Route vẫn gate `beforeLoad` + lazy chunk; test debug tắt trả 404 cho cả `/debug` và `/debug/ui-kit`.
- **Sidebar**: Debug ghim cuối sidebar (trên dòng workspace), accent nâu `--color-debug-*` (icon, active, hover); khi thu gọn 72px mọi mục trên rail (brand mark, Tổng quan, Debug, workspace, nút mở rộng) đều là ô `44×44px`.
- **Header**: bỏ fallback “Nền tảng QA nội bộ”; thêm ô tìm kiếm (desktop) / nút icon (mobile) mở Command palette, phím tắt `Ctrl/Cmd+K`, tìm không dấu trên trang/công cụ thật đang được phép; menu tài khoản bỏ “Tổng quan”, thêm **Hồ sơ của bạn** (dialog tài khoản/quyền/dự án từ `/me`, ghi chú chuyển về Thành viên/Nguồn lực sau) và giữ Đăng xuất.
- **Dọn cuối**: gỡ dependency `motion` (animation dùng CSS thuần, tôn trọng reduced-motion) khỏi web/catalog/lockfile; xoá `lib/dates` chưa dùng; thêm `Dialog` + `CommandPalette`/`ProfileDialog` vào allowlist; cập nhật đặc tả, plan, README/roadmap/CHANGELOG.
- Kiểm chứng: `pnpm check` (18 file/84 test), `pnpm build`, `pnpm openapi:generate`; Chrome headless 1440/360 xác nhận header search, profile dialog, debug tabs/health proxy, rail thu gọn 44×44, không tràn ngang.

### Changed — Phase 1D làm lại: Batch 2 Login, AppShell, Home/403/404 (2026-12-31)

- **Login/AuthLayout**: dựng lại bố cục 2 cột desktop (phong cảnh SVG nhiều lớp đồi/rừng thông, trời cover-*, mặt trời, đàn chim, lockup Aether ở ~26% chiều cao) và cover band mobile `clamp(190px,31svh,290px)`; form nền trắng tối giản rộng tối đa 360px, `h1` “Đăng nhập”, mô tả “Dùng tài khoản Google **@garena.vn**.”; giữ nút Google disable kèm giải thích khi server tắt, ghi chú Admin cấp tài khoản, lỗi `?error=CODE` và khối Công cụ phát triển sau separator dashed.
- **AppShell**: sidebar navy 260px/72px có brand lockup + AetherMark, caption nhóm, icon mint, active state nền `nav-active` + vạch mint, lưu trạng thái thu gọn vào localStorage, drawer mobile `Sheet`; topbar sticky 60px, nút menu mobile, nhãn vị trí gọn không lặp `<h1>` (tổ tiên route, fallback “Nền tảng QA nội bộ”), badge DEV ngoài production, user menu; footer 3 phần (`AetherMark + Aether · v0.1.0`, ghi chú quyền, môi trường + Google Workspace `@garena.vn`) wrap cột trên mobile.
- **Home/403/404**: Home dùng dữ liệu phiên thật từ `/me` (tài khoản, vai trò, số quyền, danh sách dự án hoặc trạng thái hướng dẫn khi chưa có dự án); trang 403 và 404 dùng chung pattern `PageHeader`/`EmptyState`, thương hiệu `BrandLockup`; 404 có link về Tổng quan.
- **Typography/animation**: gốc nội dung 15px/1.5, metadata 12–13px, body dùng Segoe UI/system UI; thêm page-in 250ms và login fade 250ms, tôn trọng `prefers-reduced-motion`; input mobile cao 44px.
- Cập nhật test login theo `h1` mới; kiểm tra thủ công Chrome headless ở 360/768/1440px + 720×450 (~zoom 200%), bàn phím, hover/cursor, Sheet mobile.

### Changed — Phase 1D làm lại: Batch 1 nền tảng, route & guard (2026-12-31)

- `apps/web`: chuyển sang **file-based routing** TanStack Router (`@tanstack/router-plugin`), thêm `src/routes/{__root,login,_app,_app/index,_app/forbidden,_app/debug,_app/debug/index,_app/debug/ui-kit}.tsx` và `routeTree.gen.ts` sinh tự động (ignore Prettier/ESLint); `src/routes/_app.tsx` dùng layout `AppShell`.
- Guard đăng nhập + capability chuyển sang `beforeLoad` (`guardProtectedRoute` + `queryClient.ensureQueryData(sessionQueryOptions)` + `redirect`), bỏ hoàn toàn `guards.tsx`/`router.tsx`/`routes-meta.ts` và cơ chế `useEffect`/`<Navigate>`; `login.tsx` cũng chuyển hướng người đã đăng nhập bằng `beforeLoad`; root có pending skeleton, error có nút thử lại, 404 theo thương hiệu; menu sinh từ `route.options.staticData` + quyền `/me`.
- Test router thật với memory history + fetch mock: chưa đăng nhập `/` → `/login?redirect=%2F` một lần không loop; đã đăng nhập vào `/` và `/login` về `/`; thiếu capability → `/forbidden`; debug tắt → 404; debug bật render Debug hub + menu.
- Nhận diện **Aether Heritage**: khôi phục `AetherMark` ba nét + `BrandLockup` (tone sáng/tối) dùng ở sidebar, auth layout, 404, UI Kit; favicon mới theo mark; bỏ `@fontsource-variable/inter`, token chữ chuyển sang system UI/Segoe UI.
- Primitive giữ lại có trạng thái tương tác rõ: `cursor-pointer`, hover/active, `focus-visible`, disabled `cursor-not-allowed`, input hover/focus border, dropdown highlighted, Sheet overlay + nút đóng 44px mobile.
- Cắt component/pattern/dependency chưa dùng khỏi Phase 1D: gỡ `Select`, `Dialog`, `Textarea`, `Checkbox`, `RadioGroup`, `Switch`, `Popover`, `AlertDialog`, `Breadcrumb`, `Pagination`, `Table`, `DataTable` (+ `@tanstack/react-table`), `FilterBar`, `SearchInput`, `StatusBadge`, `ConfirmDialog`, `DetailDrawer`, `ProjectHeader` và các package Radix/font tương ứng; thêm route `/debug` tối thiểu dùng dữ liệu `/me` + `/auth/config`, UI Kit rút gọn theo allowlist.
- Vite dev proxy thêm `/health`; API/contracts/OpenAPI giữ nguyên, sinh lại client không lệch.

### Changed — Audit & chốt lại Phase 1D (Batch 0, 2026-12-31)

- Ghi nhận bản nháp 1D đầu tiên **chưa đạt nghiệm thu**: mất `AetherMark`/phong cảnh/lockup, dùng Inter thay system UI, gần như không có `cursor-pointer`/hover, guard component dùng `useEffect` gây loop, router gom một file, `/debug/ui-kit` 417 dòng là nơi dùng chính của phần lớn component, checklist 1D bị tick sớm.
- Chốt hướng **Aether Heritage** trong `docs/specs/ui-foundation.md` v1.1: khôi phục AetherMark 3 nét + lockup + phong cảnh login; chữ system UI/Segoe UI; token teal/navy; trạng thái tương tác bắt buộc; login/AppShell/Home/403/404 theo bản cũ có kiểm chứng.
- Chốt **file-based routes** chính thức của TanStack Router (`@tanstack/router-plugin`) dưới `apps/web/src/routes/`; guard đăng nhập/quyền chuyển sang `beforeLoad` + `queryClient.ensureQueryData` + `redirect`, bỏ cơ chế redirect trong component.
- Chốt phạm vi component Phase 1: chỉ giữ primitive/pattern có màn hình dùng thật; defer `DataTable`/`FilterBar`/`SearchInput`/`ConfirmDialog`/`DetailDrawer`/`StatusBadge`/`ProjectHeader` và các primitive chưa dùng tới phase dùng đầu tiên; gỡ dependency thừa khi làm lại.
- Chốt Debug hub `/debug` (phiên/quyền thật, health, tài khoản dev, UI Kit gọn), `/debug/ui-kit` là tab con; production trả 404 cho `/debug*`.
- Cập nhật `docs/specs/ui-foundation.md`, `docs/specs/phase-1-technical-plan.md`, `docs/architecture/sad.md`, `docs/product/domain-map.md`, `docs/roadmap.md`, `README.md`; tạo plan audit/làm lại `docs/superpowers/plans/2026-12-31-phase-1d-ui-foundation-rebuild.md`. Code 1D sẽ được sửa ở các batch tiếp theo.

### Added — Phase 1D (bản nháp đang làm lại sau audit, 2026-12-31)

- `apps/web` (WIP): token/Tailwind v4, shadcn/Radix, login page + khối dev tools theo cờ build và `auth/config`, AppShell, router/menu theo metadata và `/me`, `/forbidden`, 404, `/debug/ui-kit`; test component login/SearchInput/menu/guard. Phần lớn UI sẽ bị thay/thu gọn theo Batch 0.
- API/contracts: thêm endpoint công khai `GET /api/v1/auth/config` trả `googleLoginEnabled`/`devLoginEnabled`; sinh lại OpenAPI + client web; test auth config.

### Added — Phase 1C (2026-12-31)

- `packages/access`: registry capability, role bundle hệ thống (`admin`, `qa`, `member`), vai trò dự án (`manager`, `member`, `viewer`), grant `schedule:read`, hàm thuần `can(actor, capability, target)` theo phạm vi global/project/record và quyền sửa/hủy yêu cầu của thành viên; helper quyền hiệu lực cho `/me`.
- `packages/contracts`: Zod schema dùng chung cho user, `/me`, dự án theo quyền, dev login, query auth, health, error envelope và bảng mã lỗi/thông điệp tiếng Việt.
- `apps/api`: module `access` với `/api/v1/me` trả `permissions` hiệu lực và `projects`; chuyển toàn bộ route sang contract Zod + `fastify-type-provider-zod`, chuẩn hoá lỗi validation trong envelope; OpenAPI 3.0 tại `GET /api/v1/openapi.json` (chỉ ngoài production khi bật cờ), `openapi:export` CLI.
- `apps/web`: client sinh tự động `apps/web/src/lib/api/generated.ts` từ `openapi.json` bằng `openapi-typescript`, wrapper `openapi-fetch` với `VITE_API_BASE_URL`; script root `pnpm openapi:generate`.
- CI: kiểm tra OpenAPI/client không lệch contract (`pnpm openapi:generate && git diff --exit-code`); test access matrix, contracts, OpenAPI và `/me` integration.

### Added — Phase 1B (2026-12-31)

- `packages/db`: Drizzle schema + migration `0000_identity_foundation.sql` cho `users`, `user_identities`, `sessions`, `auth_transactions`, `audit_events`; client MySQL, migrate/reset/seed an toàn (chặn production ở reset/seed), CLI `db:migrate`, `db:reset`, `db:seed`.
- `apps/api`: module `identity` với Google OIDC Authorization Code + PKCE (server-side, `openid-client`), đăng nhập chỉ cho tài khoản đã provision, session cookie `qa_session` (`HttpOnly; SameSite=Lax; Path=/`, TTL tuyệt đối, không xoay token), `/api/v1/me`, logout thu hồi phiên, audit `auth.login_succeeded`/`auth.login_failed`/`auth.logout`, rate limit 30 request/5 phút/IP, kiểm tra `Origin` cho request ghi, envelope lỗi + `x-request-id`, `/health/ready`.
- Module `debug`: dev login ngoài production khi bật `DEV_AUTH_ENABLED` + `DEBUG_TOOLS_ENABLED`; trả 404 ngoài điều kiện cho phép.
- CLI `pnpm --filter @aether/api admin:create -- --email ... --name ... --role ...` (mặc định `admin`, chuẩn hoá email, chống trùng); `packages/config` nạp `.env` root và cho phép để trống credential Google ở local.
- Test: unit cho config/validation/auth-crypto/provisioning; integration với MySQL 8.4 thật + fake IdP cho toàn bộ luồng auth/session; `infra/compose.yaml` MySQL 8.4; CI có service MySQL và `TEST_DATABASE_URL`.

### Added — Phase 1A (2026-12-31)

- Dựng monorepo pnpm cho Aether: `apps/web`, `apps/api`, `packages/{config,contracts,domain,access,db}`.
- Tooling: TypeScript strict, ESLint flat + Prettier, Vitest, script kiểm tra boundary import, CI nhẹ (`pnpm check`, `pnpm build`).
- Khung web React + Vite và API Fastify với `GET /health/live`; loader cấu hình Zod trong `packages/config`.
- Tài liệu nền: đặc tả xác thực & phiên, nền tảng giao diện, kế hoạch kỹ thuật Phase 1; cập nhật SAD/roadmap/access matrix/domain map bỏ Playwright/E2E browser, chốt P0-04 và hướng thương hiệu Aether.
- Repo bootstrap: `.gitignore`, `.gitattributes`, `.editorconfig`, `.nvmrc`, `.env.example`, `README.md`, `AGENTS.md`, `CHANGELOG.md`.

### Changed

- Chính sách hàng đợi Server v1 được xác nhận: `Asia/Ho_Chi_Minh`, 09:00–24:00, 2 làn, nghỉ 15 phút, D+0..D+2, Test 360 phút, Draft 30–360 phút bước 30.
- Không còn ProjectSwitcher toàn cục; dự án nằm trên URL hoặc trường/bộ lọc tường minh.
