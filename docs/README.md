# Tài liệu QA Web V2

Bộ tài liệu này là nguồn tham chiếu cho MVP của QA Web V2 và cho các giai đoạn mở rộng sau này.

## Thứ tự đọc

| Tài liệu | Nội dung |
|---|---|
| [SAD](architecture/sad.md) | Kiến trúc giải pháp, module, dữ liệu, bảo mật, vận hành và cách mở rộng |
| [Bản đồ sản phẩm](product/domain-map.md) | Phạm vi MVP, route, màn hình, điều hướng và điểm mở rộng |
| [Ma trận quyền](product/access-matrix.md) | Vai trò, capability, phạm vi dữ liệu và các tình huống bắt buộc |
| [Đặc tả yêu cầu & lịch QA](specs/requests-and-qa-schedule.md) | Yêu cầu QA, phiên QA, trạng thái, lịch và quy tắc đồng thời |
| [Đặc tả hàng đợi Server](specs/server-queue.md) | Chính sách, thuật toán xếp lịch, trạng thái, API và tiêu chí kiểm thử |
| [Đặc tả xác thực & phiên](specs/auth-and-sessions.md) | Google OIDC, cookie phiên, dữ liệu auth, dev login, bootstrap Admin |
| [Đặc tả nền tảng giao diện](specs/ui-foundation.md) | Token Aether, layout, shadcn/Radix, component nền, responsive và accessibility |
| [Kế hoạch kỹ thuật Phase 1](specs/phase-1-technical-plan.md) | Batch 1A–1E, cấu trúc repo, lệnh, DB/API/web, test nhẹ và CI |
| [Kế hoạch kỹ thuật Phase 2](specs/phase-2-technical-plan.md) | Increment 0 + 2A–2E, schema dự án/thành viên, API quản trị, web theo dự án, ma trận kiểm thử Phase 2 |
| [Đặc tả & kế hoạch kỹ thuật Phase 3](specs/phase-3-technical-plan.md) | Đặc tả black-box yêu cầu QA, interface freeze (contracts/domain/API/web), increment 3A–3G, ma trận kiểm thử Phase 3 |
| [Thiết kế Phase 2](superpowers/specs/2027-01-01-phase-2-design.md) | Cách tiếp cận đã chọn, so sánh routing theo tính năng, quyết định D1–D8 |
| [Roadmap & story](roadmap.md) | Phase, story, tiêu chí chấp nhận, Definition of Ready/Done và phase gate |
| [ADR](adr/README.md) | Các quyết định kiến trúc đã chốt và hệ quả |

## Nguyên tắc cập nhật

- Tài liệu trong `docs/` là đặc tả đã chốt. Thay đổi hành vi, quyền, route hoặc dữ liệu phải cập nhật tài liệu tương ứng trong cùng thay đổi.
- Quyết định kiến trúc quan trọng được ghi thành ADR trong `docs/adr/` và liên kết từ SAD.
- Mỗi story trong [roadmap](roadmap.md) có mã ổn định. Pull request, test và ghi chú UAT nên tham chiếu mã story.
- Khi tài liệu và mã nguồn lệch nhau, dừng lại để cập nhật một trong hai; không mặc định bên nào đúng.

## Quy ước thuật ngữ

| Thuật ngữ | Ý nghĩa |
|---|---|
| Workspace | Một không gian làm việc nội bộ duy nhất của MVP |
| Yêu cầu QA | Một yêu cầu kiểm thử, có loại `qa` hoặc `server` |
| Phiên QA | Một khoảng thời gian QA được phân bổ để thực hiện một yêu cầu loại `qa` |
| Lượt Server | Phần thực thi của một yêu cầu loại `server` trong hàng đợi |
| Làn | Một trong hai kênh chạy Server song song |
| Bằng chứng | Tệp do QA tải lên để ghi lại kết quả một lượt Server |
| Black-box | GTOP/GMTool và các công cụ đo bên ngoài; QA Web không điều khiển trực tiếp |
