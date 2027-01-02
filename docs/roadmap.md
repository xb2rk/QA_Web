# Roadmap & Story — MVP QA Web V2

- **Phiên bản:** 1.2
- **Trạng thái:** Chốt phạm vi MVP; Phase 0 đạt 2026-12-31, Phase 1 đạt 2026-12-31, Phase 2 đạt thực tế qua Increment 2A–2K (2027-01-02), Phase 3 đạt thực tế qua Increment 3A–3G (2027-01-02), Phase 4 đạt thực tế qua Increment 4A–4D (2027-01-02); Home-lite theo vai trò (một phần P6-01) đã vào cùng đợt, Phase 5 đạt thực tế qua Increment 5A–5G (2027-01-02, xem §8), Phase 6 là phase kế tiếp
- **Liên quan:** [SAD](architecture/sad.md), [Bản đồ sản phẩm](product/domain-map.md), [Ma trận quyền](product/access-matrix.md), [Hàng đợi Server](specs/server-queue.md), [Xác thực & phiên](specs/auth-and-sessions.md), [Nền tảng giao diện](specs/ui-foundation.md), [Kế hoạch kỹ thuật Phase 1](specs/phase-1-technical-plan.md)

## 1. Cách đọc roadmap

- Mỗi phase kết thúc bằng một **exit gate**. Không bắt đầu phase sau khi gate trước chưa đạt, trừ story chuẩn bị tài liệu không phụ thuộc code.
- Mã story ổn định (`P1-04`, `P5-05`…). PR, test, ghi chú UAT tham chiếu mã này.
- Mỗi story khi bắt đầu phải được tách thành phiếu chi tiết hơn nếu cần, nhưng không thay đổi mã hoặc mục tiêu.
- Kích thước tương đối: **S** (≤ 0,5 ngày), **M** (0,5–1,5 ngày), **L** (1,5–3 ngày), **XL** (cần tách nhỏ trước khi làm).
- MVP là big-bang phát hành một lần. Các phase là thứ tự xây dựng và kiểm chứng, không phải các bản phát hành riêng cho người dùng.

## 2. Tổng quan phase

| Phase | Tên | Kết quả chính | Gate |
|---|---|---|---|
| 0 | Chốt thiết kế | SAD, feature map, access matrix, đặc tả request/lịch/hàng đợi | Tài liệu được review; không còn quyết định P0 |
| 1 | Nền tảng | Repo, CI, DB, auth, access, API, web shell, design system, debug, chạy local | Skeleton build được, đăng nhập và phân quyền chạy thật |
| 2 | Dự án, thành viên, quản trị | Tài khoản, dự án, link, membership, audit | Toàn bộ kịch bản quyền dự án đạt |
| 3 | Yêu cầu QA | Tạo/đọc/sửa/hủy/tiếp nhận yêu cầu, danh sách theo phạm vi | QA thấy toàn bộ; dự án chỉ thấy dự án mình |
| 4 | Lịch QA | Phiên QA, lịch tháng/tuần/ngày, trùng lịch, quyền xem lịch | Đồng thời không trùng lịch; redaction đúng |
| 5 | Hàng đợi Server | Yêu cầu Server, scheduler, bảng hàng đợi, vòng đời, bằng chứng | Bất biến hàng đợi và test đồng thời đạt |
| 6 | Hoàn thiện & go-live | Home, Debug đầy đủ, accessibility, bảo mật, UAT, cutover | UAT đạt; không còn P0/P1; runbook sẵn sàng |

Sau MVP: adapter extension, thông báo ngoài, các module Release/Performance/Test/Knowledge/Localization/Collaboration/Social.

---

## 3. Phase 0 — Chốt thiết kế

| ID | Story | Tiêu chí chấp nhận |
|---|---|---|
| P0-01 | Chốt phạm vi MVP và danh sách ngoài phạm vi | Mỗi mục trong MVP ánh xạ tới route/feature; danh sách ngoài phạm vi rõ ràng; không có hạng mục “để sau” lẫn vào phase 1–6 |
| P0-02 | Chốt ma trận quyền v1 | Mọi capability có phạm vi, vai trò và tình huống S-01..S-18; QA/Admin/quản lý dự án xác nhận |
| P0-03 | Chốt mô hình dữ liệu MVP | Có sơ đồ quan hệ cho user, project, link, membership, request, qa_session, server_run, evidence, audit; mọi quan hệ nhiều-nhiều rõ ràng |
| P0-04 | Chốt chính sách hàng đợi Server v1 | QA xác nhận các tham số 09:00–24:00, 2 làn, 15 phút, D+0..D+2, Test 360, Draft 30–360; các ví dụ biên được thông qua. **Đã xác nhận ngày 2026-12-31** |
| P0-05 | Chốt SAD và ADR | ADR-001..ADR-012 được review; rủi ro và giả định triển khai được ghi nhận; bổ sung đặc tả auth/UI/kỹ thuật Phase 1 ngày 2026-12-31 |

**Exit gate Phase 0:** Đạt ngày 2026-12-31. Các quyết định bổ sung đã chốt: thương hiệu **Aether**; local trước, staging không bắt buộc; bỏ Playwright/E2E browser, kiểm tra giao diện thủ công; PM/Dev tạo yêu cầu QA cho dự án được giao, không tự tạo dự án; không có ProjectSwitcher toàn cục.

---

## 4. Phase 1 — Nền tảng

Batch triển khai: **1A** repo/tooling/CI + tài liệu nền → **1B** DB/auth/session → **1C** access/`/me`/contract/client → **1D** design system Aether Heritage/AppShell/login/file-based routes/guard `beforeLoad` + Debug hub/UI Kit (đã xong Batch 0–3, chờ commit/nghiệm thu) → **1E** Docker local/log/CI hoàn chỉnh. Chi tiết ở [kế hoạch kỹ thuật Phase 1](specs/phase-1-technical-plan.md).

| ID | Size | Story | Tiêu chí chấp nhận |
|---|---|---|---|
| P1-01 | M | Dựng monorepo và chuẩn code | Clone sạch → cài phụ thuộc → chạy dev được; Node/pnpm được ghim; lint, format, typecheck chạy; có rule cấm import xuyên feature/module và import file nội bộ |
| P1-02 | S | Cấu hình môi trường và `.env.example` | Ứng dụng dừng ngay nếu thiếu biến bắt buộc; không có secret trong mã web; `.env*` thật bị bỏ qua; tài liệu cách chạy local |
| P1-03 | M | Nền tảng database và migration | MySQL 8.4 chạy local; migration tạo schema từ DB trống; lệnh reset/seed dev; test DB cho CI; không sửa migration đã áp dụng |
| P1-04 | L | Đăng nhập Google OIDC và session cookie | Người được provision đăng nhập được; reload giữ phiên; cookie HttpOnly/Secure/SameSite; logout thu hồi session; tài khoản bị khóa mất quyền ngay; test dùng IdP giả lập được |
| P1-05 | L | Access engine và `/me` | Danh sách capability được sinh từ registry; `can()` kiểm tra đúng vai trò + phạm vi; `/me` trả quyền hiệu lực; test ma trận tối thiểu cho vai trò và quyền bổ sung |
| P1-06 | M | Quy ước API và client sinh tự động | Mọi lỗi theo envelope chuẩn; OpenAPI được sinh; client web sinh lại được; CI phát hiện client lệch contract; request id có trong log/response |
| P1-07 | L | App shell, router và menu theo quyền | Route file-based dưới `src/routes` có metadata `staticData` title/icon/capability/navGroup; menu sinh theo quyền; guard đăng nhập/quyền ở `beforeLoad` (không redirect kiểu render/useEffect); deep link hoạt động; trang 403/404/không có quyền rõ ràng; không có file `App.tsx` chứa nghiệp vụ |
| P1-08 | M | Design system và pattern nền | Có token màu/typography/spacing và trạng thái tương tác (cursor-pointer, hover, active, focus-visible, disabled); có pattern được màn hình Phase 1 dùng thật (PageHeader, FormField, EmptyState, ErrorState); pattern bảng/lọc/confirm/drawer/status chuyển sang phase dùng đầu tiên; không viết component chỉ để đủ danh sách |
| P1-09 | M | Debug nền tảng ngoài production | Route/API debug chỉ bật trong dev/test; production trả 404 cho `/debug`, `/debug/ui-kit` và `/api/v1/debug/*`; `/debug` xem phiên/quyền thật, health và đổi tài khoản dev khi được phép (không preview role giả); UI Kit chỉ trưng thành phần thật dùng ở Phase 1; có test/kiểm tra production không lộ |
| P1-10 | M | Local, health, log và CI | Pipeline chạy lint/format/typecheck/unit/integration (khi có DB)/build; chạy local một lệnh; `/health/live`, `/health/ready` hoạt động; log JSON có request id và không chứa secret; Docker build phục vụ SPA + API cùng origin; staging không bắt buộc |

**Exit gate Phase 1:**

- Một người dùng mẫu đăng nhập ở local (hoặc môi trường nội bộ), thấy shell và trang rỗng theo quyền.
- Production build không có debug route/API.
- `pnpm check`, `pnpm build` và CI xanh.
- Checklist giao diện thủ công Phase 1 đạt ở 360/768/1440 px.
- Không còn TODO dạng “làm sau cho chắc” trong mã nền tảng.
- **Đạt (2026-12-31)** — `pnpm check`/`pnpm build`/CI xanh; chi tiết ở CHANGELOG các mục Phase 1A–1E.

---

## 5. Phase 2 — Dự án, thành viên, quản trị

| ID | Size | Story | Tiêu chí chấp nhận |
|---|---|---|---|
| P2-01 | M | Admin provision tài khoản trước theo email | Admin tạo được tài khoản chưa đăng nhập với email công ty và vai trò hệ thống; email trùng bị từ chối; lần đăng nhập Google đầu tiên bind đúng tài khoản; email lạ không tạo tài khoản |
| P2-02 | M | Vai trò hệ thống, khóa/mở, thu hồi phiên | Admin đổi `qa`/`member`; không thể tự hạ quyền nếu là Admin cuối cùng; khóa tài khoản thu hồi phiên ngay; mở khóa hoạt động; mọi thay đổi ghi audit |
| P2-03 | M | Vòng đời dự án | Admin tạo, sửa, lưu trữ, khôi phục dự án; mã dự án duy nhất; dự án lưu trữ chỉ đọc, ẩn khỏi danh sách mặc định; không xóa cứng |
| P2-04 | M | Link và thông tin dự án | Người có quyền đọc thấy thông tin dự án và danh sách link; quản lý dự án/Admin thêm, sửa, xóa mềm hoặc sắp xếp link; chỉ nhận URL http/https; dữ liệu không nhận HTML |
| P2-05 | L | Thành viên dự án và vai trò dự án | Quản lý dự án thêm tài khoản đang hoạt động với vai trò manager/member/viewer; đổi vai trò; không thao tác được ngoài dự án mình; không xóa quản lý cuối cùng; Admin làm được mọi dự án |
| P2-06 | M | Cấp quyền xem lịch theo dự án | Cấp/thu hồi `schedule:read` cho thành viên dự án; quyền có hiệu lực ở request kế tiếp; không cấp được ngoài dự án; audit đầy đủ |
| P2-07 | M | Audit log và màn hình quản trị | Mọi thao tác ghi ở phase này tạo audit; Admin lọc theo người/hành động/đối tượng/thời gian; phân trang; không hiển thị dữ liệu nhạy cảm |
| P2-08 | S | Danh sách dự án và điều hướng nền | `/projects` chỉ trả dự án được phép; dự án có tab Tổng quan/Yêu cầu/Thành viên; tab Lịch chỉ hiện khi đủ quyền; người chưa thuộc dự án thấy trạng thái hướng dẫn |

**Exit gate Phase 2:**

- Toàn bộ S-01..S-03, S-06..S-10, S-15..S-17 (phần áp dụng cho dự án/người dùng) đạt ở API.
- Có test API tích hợp: Admin tạo tài khoản → tạo dự án → thêm quản lý dự án → quản lý dự án thêm thành viên và cấp quyền xem lịch → người được thêm thấy dự án; checklist UI thủ công cho luồng chính.
- Loại bỏ thành viên/quyền có hiệu lực ngay ở request kế tiếp.
- **Đạt thực tế (2027-01-02)** qua Increment 2A–2K với integration test MySQL thật và chụp kiểm chứng UI từng đợt (CHANGELOG); xác nhận nghiệm thu Phase 2 của người chịu trách nhiệm nghiệp vụ ghi ở mục 13.

---

## 6. Phase 3 — Yêu cầu QA

| ID | Size | Story | Tiêu chí chấp nhận |
|---|---|---|---|
| P3-01 | M | Mô hình yêu cầu và lịch sử | Tạo schema request + chi tiết theo loại + sự kiện; trạng thái chỉ đổi qua state machine; mọi thay đổi có revision; migration chạy sạch |
| P3-02 | M | Tạo yêu cầu QA và Server | Người có quyền tạo được từ trang toàn cục hoặc tab dự án; validate trường chung và trường riêng; loại server validate mode/duration; không nhận trường lạ; audit + sự kiện |
| P3-03 | L | Danh sách yêu cầu theo phạm vi | `/requests` chỉ cho quyền global; `/projects/:id/requests` theo dự án; lọc, tìm kiếm, sắp xếp, phân trang; phạm vi áp trước khi đếm; không lộ dự án ngoài quyền |
| P3-04 | L | Chi tiết, sửa, hủy yêu cầu | Chi tiết hiển thị theo loại và trạng thái; sửa đúng quyền/điều kiện; hủy có lý do; `expectedRevision` cũ trả 409; yêu cầu kết thúc không sửa được; audit |
| P3-05 | M | Tiếp nhận và hoàn tất yêu cầu QA | QA/Admin tiếp nhận yêu cầu `submitted`; hoàn tất yêu cầu `qa` khi có phiên hoàn tất và không còn phiên đang xếp; revision conflict không ghi đè; audit |
| P3-06 | M | Tab Yêu cầu trong dự án | Tab hiển thị đúng danh sách; nút tạo/sửa/hủy theo quyền; quản lý dự án không thấy menu yêu cầu toàn cục; sâu link tới chi tiết hoạt động |
| P3-07 | M | Lịch sử yêu cầu và giao diện trạng thái | Người đọc được xem lịch sử; giao diện phân biệt loading/rỗng/lỗi/không có quyền/đã kết thúc; thao tác lỗi hiển thị thông điệp theo mã lỗi |
| P3-08 | M | Test phân quyền yêu cầu và checklist UI | Các kịch bản S-01, S-02, S-11, S-12 và tạo/hủy/tiếp nhận chạy ở API integration; API có test phủ định và IDOR; checklist UI thủ công cho danh sách/tạo/sửa/hủy/tiếp nhận; dữ liệu seed tạo được nhiều dự án/trạng thái |

**Exit gate Phase 3:**

- QA tạo, thấy, sửa, tiếp nhận và hoàn tất yêu cầu QA qua API integration và checklist UI thủ công.
- Quản lý dự án chỉ thao tác được yêu cầu trong dự án mình.
- Không có đường nào sửa `status` trực tiếp hoặc vượt revision.
- Loại yêu cầu Server mới chỉ dừng ở `submitted`/hủy; tiếp nhận Server được bàn giao cho P5-03.

**Đạt thực tế (2027-01-02)** qua Increment 3A–3G: migration 0006 + contracts/domain (3A), API đọc/tạo/sửa/tiếp nhận/hoàn tất/hủy với revision và cổng phiên tối thiểu (3B–3C), web danh sách dùng chung + form tạo/sửa + chi tiết/lịch sử/hành động (3D–3F), seed mẫu và test phân quyền (3G). Kiểm chứng tự động bằng integration test trên MySQL thật; checklist UI thủ công 360/768/1440 còn để nghiệm thu của người chịu trách nhiệm nghiệp vụ (xem CHANGELOG). Quyết định triển khai hoàn thiện ở `docs/specs/phase-3-technical-plan.md` mục 11.

---

## 7. Phase 4 — Lịch QA

| ID | Size | Story | Tiêu chí chấp nhận |
|---|---|---|---|
| P4-01 | M | Mô hình phiên QA và quy tắc thời gian | Schema phiên + sự kiện; validate bước 15 phút, 15 phút–8 giờ, không vượt ngày địa phương, không ở quá khứ; người nhận phải là QA/Admin đang hoạt động |
| P4-02 | L | Tạo, đổi lịch, hủy, hoàn tất phiên QA | Chỉ tạo cho yêu cầu `qa` đã tiếp nhận; kiểm tra trùng lịch toàn workspace cho cùng người; khóa người nhận trong transaction; revision conflict trả 409; lịch sử + audit |
| P4-03 | L | API lịch và view tháng/tuần/ngày | Truy vấn tối đa 93 ngày; dữ liệu UTC, hiển thị giờ Việt Nam; view tháng/tuần/ngày chuyển đổi giữ nguyên bộ lọc/ngày trên URL; trạng thái rỗng/lỗi/loading đầy đủ |
| P4-04 | M | Quyền xem lịch theo dự án | Người có `schedule:read` chỉ thấy dự án được cấp; lọc `projectId` ngoài phạm vi trả 404; không thấy dữ liệu hàng đợi bị cấm; nút quản lý ẩn; API vẫn từ chối |
| P4-05 | M | Test đồng thời cho phiên QA | Hai request tạo phiên trùng giờ cho cùng QA: một thành công, một nhận 409; đổi người đồng thời không tạo trùng lịch; idempotency key chống tạo đôi |
| P4-06 | M | Test API và checklist UI lịch QA | QA tạo yêu cầu → tiếp nhận → xếp phiên → đổi lịch → hoàn tất phiên → hoàn tất yêu cầu đạt ở API integration; checklist UI thủ công xác nhận thành viên có quyền xem lịch thấy phiên, thành viên không có quyền không thấy lịch |

**Exit gate Phase 4:**

- Các kịch bản S-04, S-05 đạt.
- Không có trùng lịch phiên QA khi chạy đồng thời.
- Lịch hiển thị đúng trên view tháng, tuần, ngày và mobile.
- Tổng thời lượng các phiên được hiển thị cạnh ước lượng nếu có.

**Đạt thực tế (2027-01-02)** qua Increment 4A–4D: domain thời gian phiên + migration 0007 (sự kiện phiên, idempotency) (4A), API sessions/schedule với khóa chống trùng lịch, idempotency và cascade hủy phiên (4B), quản lý phiên trên chi tiết yêu cầu (4C), trang Lịch tháng/tuần/ngày theo giờ Việt Nam với quyền xem theo dự án (4D). Annex triển khai ở `docs/specs/requests-and-qa-schedule.md` mục 5; checklist UI thủ công còn để nghiệm thu như Phase 3.

---

## 8. Phase 5 — Yêu cầu Server và hàng đợi đầy đủ

Kế hoạch kỹ thuật và interface freeze của phase: [Đặc tả và kế hoạch kỹ thuật Phase 5](specs/phase-5-technical-plan.md) — triển khai incremental 5A–5G trên một nhánh, không rewrite hệ thống Phase 3–4.

| ID | Size | Story | Tiêu chí chấp nhận |
|---|---|---|---|
| P5-01 | S | Hoàn thiện validate yêu cầu Server | Chỉ nhận `mode`/`duration` hợp lệ; trường cố định sau khi tiếp nhận; tạo yêu cầu Server hiển thị ở chi tiết với mode/duration; chưa tạo lượt khi còn `submitted` |
| P5-02 | L | Scheduler thuần trong `packages/domain` | Nhận policy, `now`, pending, active; trả placement; phủ toàn bộ 24 tình huống bắt buộc trong đặc tả; có property-based test kiểm tra bất biến I1–I4, I6–I8; không import DB/HTTP |
| P5-03 | L | Tiếp nhận Server, lưu hàng đợi và version | Tiếp nhận tạo `server_run`, thêm cuối thứ tự, chạy scheduler, lưu làn/giờ; khóa `server_queue_state`; `queueVersion` tăng; nhiều yêu cầu đồng thời không trùng giờ; không có chỗ thì `queued` |
| P5-04 | L | Bảng hàng đợi Server | Hiển thị theo ngày, 2 làn, trục 09:00–24:00; thẻ lượt đủ thông tin; vạch hiện tại; lượt quá giờ/đang chạy/sắp tới; danh sách chưa xếp; hành động đúng trạng thái; mobile dùng danh sách |
| P5-05 | L | Đổi thứ tự có xem trước | Nút lên/xuống bằng chuột, cảm ứng và bàn phím (không kéo-thả/chuyển làn trực tiếp theo D5-08); gọi preview; hộp thoại hiển thị thay đổi trong ngày và ngày sau, lượt bị đẩy, lượt không còn chỗ; xác nhận có lý do; 409 thì tải lại, không tự áp dụng; version không đổi khi preview |
| P5-06 | L | Vòng đời lượt chạy | Bắt đầu đúng điều kiện; từ chối chưa đến giờ/không phải đầu làn/làn bận; tạm dừng có lý do giải phóng làn; đưa lại hàng đợi vào cuối; hoàn tất sớm tính lại lịch; hủy đúng trạng thái; mọi thao tác có revision + audit |
| P5-07 | M | Bằng chứng thủ công | Tải PNG/JPEG/WebP/PDF ≤ 15 MiB, tối đa 20 tệp/lượt; kiểm magic bytes; lưu object storage; tải qua API có xác thực; không lộ storage key; metadata + audit; lỗi lưu trữ không tạo bản ghi treo |
| P5-08 | M | Lịch tích hợp Server và redaction | Lịch hiển thị khung Server và dải theo dõi Server trong ngày như bản gốc; QA/Admin thấy đủ ở trang Hàng đợi; người chỉ có `schedule:read` chỉ thấy thời gian/mode/tên, không thấy làn/queue; API lịch tuân thủ redaction; bộ lọc dự án đúng |
| P5-09 | L | Test đồng thời và checklist UI hàng đợi | Toàn bộ kịch bản mục 12.2–12.3 của đặc tả hàng đợi đạt ở API integration và checklist giao diện thủ công; test hai người đổi thứ tự đồng thời; test bắt đầu muộn; test hoàn tất sớm; test tải bằng chứng và quyền xem |
| P5-10 | M | Lịch sử lượt và chuông thông báo trong ứng dụng | Chi tiết lượt hiển thị sự kiện theo thời gian; bảng thông báo ghi trong cùng transaction với các thao tác (yêu cầu/phiên/lượt đổi lịch, yêu cầu cấp tài khoản chờ) và chuông ở topbar có badge chưa đọc + đánh dấu đã đọc, đồng bộ bằng polling 30s riêng cho thông báo; không gửi cho chính người thao tác; không websocket/SSE, không gửi email/SeaTalk |

**Cách chia increment (chi tiết + interface freeze ở [kế hoạch kỹ thuật Phase 5](specs/phase-5-technical-plan.md) §5):** story ở bảng trên là mã truy vết ổn định; increment là lát cắt giao hàng đi ngang các story. Mỗi increment có deliverable chạy được, test ở biên mới và chỉ chuyển tiếp khi `pnpm check`/`pnpm build`/integration MySQL thật xanh ở biên đó. Làm việc trên một nhánh `feat/phase-5-…`, merge về `main` một lần khi 5G đạt exit gate.

| Increment | Story | Deliverable chạy được | Cổng kiểm chứng |
|---|---|---|---|
| 5A — Nền | P5-02 (nền), P5-01 (nền) | Scheduler thuần trong domain + contracts hàng đợi/thông báo/lịch union + migration `0008` | Unit + property test bất biến I1–I4/I6–I8 với 24 tình huống; chưa có API/UI |
| 5B — API lõi hàng đợi | P5-01, P5-03, P5-06 (API) | Module `server-queue`: accept nối requests trong cùng transaction, `GET /server-queue`, reorder preview/confirm, vòng đời lượt; trạng thái yêu cầu liên thông | Integration đồng thời: 20 accept không trùng làn, đua version reorder, chặn bắt đầu/hủy sai điều kiện |
| 5C — Web hàng đợi | P5-04, P5-05, P5-06 (UI), P5-08 (UI) | Trang Hàng đợi + khối lượt trong chi tiết yêu cầu + khung Server trên Lịch + widget Home lượt hôm nay | Kiểm tay 360/768/1440px và bàn phím cho đổi thứ tự/vận hành lượt |
| 5D — Bằng chứng | P5-07 | `FileStorage` + upload/list/download qua API xác thực; UI trong khối lượt | Integration magic bytes, giới hạn size/số tệp, IDOR, không lộ `storageKey` |
| 5E — Chuông thông báo | P5-10 | Bảng `notifications` + API đã đọc/chưa đọc + chuông topbar polling 30s (sự kiện lượt ghi từ 5B, bổ sung phiên/yêu cầu/cấp tài khoản) | Integration đúng người nhận + kiểm tay hai tài khoản dev |
| 5F — Redaction và seed | P5-08 (chốt), một phần P5-09 | Phủ định chéo `/schedule` ↔ `/server-queue` ↔ chi tiết lượt; seed lượt mẫu các trạng thái | Test redaction cả hai DTO; member không thấy làn/version ở bất kỳ response nào |
| 5G — Nghiệm thu | P5-09 | Chạy trọn ma trận §12.2–12.3 đặc tả hàng đợi, đóng tài liệu/CHANGELOG, đánh dấu gate | **Exit gate Phase 5** đạt → merge nhánh về `main` |

Thứ tự phụ thuộc: 5A → 5B → 5C; 5D và 5E chạy song song được kể từ sau 5B (độc lập với 5C và lẫn nhau); 5F sau 5B+5C; 5G cuối cùng. Chuông thông báo (5E) cố ý tách khỏi lõi hàng đợi để lỗi thông báo không bao giờ chặn được thao tác hàng đợi — thông báo luôn là dữ liệu phụ ghi trong cùng transaction, không phải điều kiện của nghiệp vụ.

**Exit gate Phase 5:**

- Toàn bộ bất biến I1–I12 được chứng minh bằng test tự động.
- Có test API tích hợp đi trọn luồng: tiếp nhận Server → xếp lịch → đổi thứ tự xem trước → xác nhận → bắt đầu → tạm dừng → đưa lại → hoàn tất → tải bằng chứng; checklist UI thủ công xác nhận thao tác trên màn hình.
- Không có thao tác nào cho phép hủy hoặc di chuyển lượt đang chạy.
- Scheduler không phụ thuộc đồng hồ hệ thống hoặc DB.
- Người chỉ có `schedule:read` không nhận được trường hàng đợi nhạy cảm trong bất kỳ response nào.

**Đạt thực tế (2027-01-02)** qua Increment 5A–5G: scheduler thuần + migration `0008` (5A), API lõi với khóa `server_queue_state` và hook nối requests (5B), trang Hàng đợi + khối lượt + khung Server trên Lịch (5C), bằng chứng qua `FileStorage` (5D), chuông thông báo (5E), chốt redaction chéo gồm lịch sử lượt và seed đủ sáu trạng thái (5F), nghiệm thu với test đua đồng thời thật, gửi lại requeue, cổng bằng chứng khi đã hủy và checklist UI Edge headless 360/768/1440px không tràn ngang (5G). Kiểm chứng tự động bằng unit/property test scheduler (24 tình huống + bất biến) và integration trên MySQL thật; kiểm tra bằng bàn phím sâu và nghiệm thu của người chịu trách nhiệm nghiệp vụ vẫn còn để đóng gate chính thức ở Phase 6 (UAT). Chi tiết kết quả ở `docs/specs/phase-5-technical-plan.md` §12.

---

## 9. Phase 6 — Home, hoàn thiện và go-live

Kế hoạch kỹ thuật của phase: [Đặc tả và kế hoạch kỹ thuật Phase 6](specs/phase-6-technical-plan.md) — Home làm lại hoàn toàn dạng inbox queue với endpoint tổng quan phía server; các mảng còn lại rà soát theo checklist đóng băng và diễn tập backup/restore trước UAT/cutover.

| ID | Size | Story | Tiêu chí chấp nhận |
|---|---|---|---|
| P6-01 | L | Home theo quyền | Đủ widget trong bản đồ sản phẩm; mỗi widget ẩn/hiện theo quyền và dữ liệu; QA/Quản lý dự án/Thành viên/Admin/Chỉ xem thấy nội dung khác nhau đúng ma trận; loading/empty/error độc lập. Archetype dự kiến: QA thấy yêu cầu chờ tiếp nhận/lượt Server hôm nay, Quản lý dự án thấy yêu cầu thuộc dự án mình, Thành viên (Dev/GD) thấy yêu cầu của tôi, Chỉ xem chỉ thấy tổng quan đọc, Admin thêm thống kê quản trị và nhật ký gần đây; làm sau khi Phase 3–5 có dữ liệu thật |
| P6-02 | M | Hoàn thiện Debug center | Fixtures reset được; persona chuyển được; xem quyền hiệu lực; UI kit đủ trạng thái; API debug không tồn tại ngoài môi trường cho phép; dữ liệu mẫu không lẫn dữ liệu thật |
| P6-03 | L | Accessibility và responsive | Checklist thủ công: các luồng chính dùng được bằng bàn phím; focus rõ ràng; zoom 200% không vỡ; mobile 360px không cắt nội dung; tôn trọng reduced motion; không yêu cầu axe tự động |
| P6-04 | L | Rà bảo mật | Không có IDOR trong toàn bộ endpoint; CSRF/Origin check; session/cookie; upload; rate limit; header bảo mật; không lộ secret trong bundle/log; dependency audit |
| P6-05 | M | Hiệu năng và quan sát | Có chỉ số thời gian phản hồi các API chính; danh sách có phân trang; không N+1 rõ rệt; log đủ chẩn đoán; cảnh báo health thất bại |
| P6-06 | M | Dữ liệu khởi tạo, backup và restore | Có quy trình provision Admin đầu tiên, tạo dữ liệu cấu hình ban đầu; backup/restore MySQL + bằng chứng được thử và ghi biên bản |
| P6-07 | L | UAT theo vai trò | Bộ kịch bản UAT cho QA, Quản lý dự án, Thành viên, Chỉ xem, Admin; người thật thực hiện trên local hoặc môi trường nội bộ; mọi lỗi P0/P1 đóng hoặc có quyết định chấp nhận |
| P6-08 | M | Cutover và ngừng bản cũ | Có runbook go-live, kiểm tra sau triển khai, cách xử lý sự cố; thông báo URL mới; bản cũ chuyển chỉ đọc/lưu trữ theo quyết định; không migrate dữ liệu nghiệp vụ |

**Exit gate Phase 6 / go-live:**

- [ ] UAT có chữ ký cho từng vai trò.
- [ ] Không còn lỗi P0/P1.
- [ ] Backup/restore đã thử.
- [ ] Debug không tồn tại trên production.
- [ ] Runbook và liên hệ sự cố sẵn sàng.
- [ ] Dữ liệu cấu hình tối thiểu đã nhập: Admin, tài khoản, dự án, thành viên, link.

---

## 10. Luồng kiểm thử xuyên suốt bắt buộc

Các luồng dưới đây được kiểm chứng bằng API integration và checklist giao diện thủ công; không yêu cầu Playwright/E2E browser.

1. **Chuẩn bị:** Admin tạo tài khoản QA, quản lý dự án, thành viên, người chỉ xem; tạo dự án; thêm vai trò dự án; cấp `schedule:read` cho một thành viên.
2. **Yêu cầu QA:** Quản lý dự án tạo yêu cầu `qa`; QA thấy trong danh sách toàn cục; QA tiếp nhận; QA xếp phiên; đổi lịch; hoàn tất phiên; hoàn tất yêu cầu.
3. **Yêu cầu Server:** Thành viên dự án tạo yêu cầu `server`; QA thấy, tiếp nhận; lượt tự vào hàng đợi; QA đổi thứ tự có xem trước; xác nhận; bắt đầu; tạm dừng; đưa lại; hoàn tất sớm; tải bằng chứng.
4. **Phân quyền đọc:** Quản lý dự án khác không thấy dữ liệu; thành viên có quyền xem lịch thấy khung Server nhưng không thấy làn/queue; thành viên không có quyền không thấy lịch.
5. **Quản trị:** Admin khóa một tài khoản; tài khoản đó mất quyền ngay; Admin xem được audit của chuỗi thao tác trên.
6. **Debug:** Trên bản production, `/debug` và `/api/v1/debug/*` trả 404.

---

## 11. Definition of Ready

Một story chỉ bắt đầu khi:

- [ ] Có ID story và mục tiêu người dùng rõ ràng.
- [ ] Xác định được capability, phạm vi dữ liệu và điều kiện hiển thị.
- [ ] Có route, API hoặc thay đổi schema dự kiến (nếu có).
- [ ] Có tiêu chí chấp nhận tích cực, tiêu cực và đồng thời nếu liên quan.
- [ ] Có danh sách điều không làm trong story.
- [ ] Phụ thuộc đã xong hoặc đã có thỏa thuận giả lập.
- [ ] Nếu đổi quyền: đã xác định cập nhật ma trận quyền và test nào.

## 12. Definition of Done

Một story chỉ được coi là xong khi:

- [ ] Code đúng kiến trúc, không thêm `any`, không bỏ qua kiểm tra kiểu.
- [ ] Có test unit cho logic thuần và test integration cho API liên quan.
- [ ] Có test phủ định và test phân quyền khi story chạm dữ liệu.
- [ ] Có test API integration cho luồng chính; checklist giao diện thủ công được cập nhật nếu story tạo ra luồng UI mới.
- [ ] Migration chạy được từ DB trống và không sửa migration cũ.
- [ ] Trạng thái loading/empty/error/forbidden/disabled được xử lý ở UI.
- [ ] Audit được ghi cho mọi thao tác ghi theo đặc tả.
- [ ] Không log dữ liệu nhạy cảm; không trả lỗi nội bộ.
- [ ] Cập nhật tài liệu liên quan, kể cả `CHANGELOG.md` khi có thay đổi người dùng thấy.
- [ ] `pnpm check` và CI xanh.
- [ ] Demo ở local hoặc môi trường nội bộ và người nhận nghiệp vụ xác nhận (với story UI/nghiệp vụ).

## 13. Checklist thoát phase

- [ ] Tất cả story trong phase đạt Definition of Done.
- [ ] Toàn bộ tiêu chí chấp nhận của phase đạt.
- [ ] Các tình huống phân quyền thuộc phase đạt ở API và checklist giao diện thủ công.
- [ ] Không còn lỗi P0/P1; lỗi P2/P3 được ghi nhận có chủ đích.
- [ ] Đã kiểm tra dữ liệu biên và đồng thời của phase.
- [ ] Không có TODO tạm thời trong mã nguồn liên quan.
- [ ] Tài liệu, ADR, ma trận quyền, changelog đã cập nhật.
- [ ] Người chịu trách nhiệm nghiệp vụ của phase xác nhận.

## 14. Sau MVP

Các hạng mục sau không nằm trong cam kết go-live và chỉ bắt đầu sau khi nền tảng ổn định:

| Nhóm | Hạng mục |
|---|---|
| Tích hợp | Adapter extension, token thiết bị, sự kiện lượt chạy, upload tự động |
| Thông báo | Email/SeaTalk, nhắc lịch, bản tin thay đổi hàng đợi |
| Vận hành nâng cao | Cấu hình chính sách hàng đợi, cấu hình feature theo dự án, lưu trữ/retention |
| Module nghiệp vụ | Release, Performance, Test management, Knowledge, Localization, Collaboration, Social |
| Tài khoản | Đồng bộ danh bạ, SSO nâng cao (yêu cầu truy cập tự phục vụ đã được đưa vào Phase 2 ở increment 2I) |

Mỗi hạng mục sau MVP phải có feature ID, ma trận quyền bổ sung (nếu có), đặc tả và được xếp vào phase riêng trước khi code.
