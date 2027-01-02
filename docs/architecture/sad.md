# SAD — Kiến trúc giải pháp QA Web V2 (MVP)

- **Phiên bản:** 1.1
- **Trạng thái:** Chốt cho triển khai MVP; bản 1.1 (2027-01-02) đồng bộ Phase 2 đã triển khai
- **Ngày:** 2026-12-31
- **Tài liệu liên quan:** [Bản đồ sản phẩm](../product/domain-map.md), [Ma trận quyền](../product/access-matrix.md), [Yêu cầu & lịch QA](../specs/requests-and-qa-schedule.md), [Hàng đợi Server](../specs/server-queue.md), [Xác thực & phiên](../specs/auth-and-sessions.md), [Nền tảng giao diện](../specs/ui-foundation.md), [Kế hoạch kỹ thuật Phase 1](../specs/phase-1-technical-plan.md), [Roadmap](../roadmap.md)

## 1. Bối cảnh và mục tiêu

QA Web V2 là bản viết lại hoàn toàn của QA Web cũ. Không có migration dữ liệu nghiệp vụ, không có lớp tương thích API/route cũ. Hệ thống cũ chỉ là nguồn tham chiếu nghiệp vụ.

Mục tiêu MVP:

- Một nền tảng nội bộ cho QA, quản lý dự án, thành viên dự án và Admin.
- Phân quyền rõ theo vai trò hệ thống, vai trò dự án và phạm vi từng dự án.
- Quản lý yêu cầu QA, lịch QA và toàn bộ hàng đợi Server.
- Nền tảng đủ sạch để thêm module mới mà không sửa lõi.
- Hỗ trợ đội QA dùng AI để sửa/mở rộng code thông qua mẫu chuẩn, kiểm tra tự động và tài liệu ngắn gọn.

Tiêu chí thành công của MVP:

1. Một người dùng chỉ thấy đúng dữ liệu và hành động được phép, ở cả API và giao diện.
2. Toàn bộ luồng Server test và hàng đợi chạy đúng dưới thao tác đồng thời.
3. Thêm một module mới không phải sửa auth, app shell, API client hay CSS toàn cục.
4. Không có nợ tương thích từ bản cũ trong schema, route hay giao diện.

## 2. Phạm vi và ràng buộc

### Trong phạm vi

- Home theo quyền.
- Yêu cầu loại `qa` và `server`.
- Lịch QA: phiên QA, lịch tháng/tuần/ngày.
- Hàng đợi Server đầy đủ trong phạm vi chính sách v1.
- Dự án, link dự án, thành viên dự án.
- Thành viên, vai trò hệ thống, khóa/mở tài khoản.
- Quản trị, audit, cấu hình cơ bản.
- Yêu cầu cấp tài khoản tự phục vụ cho email `@garena.vn` chưa được provision (đưa vào Phase 2, Increment 2I).
- Debug ngoài production.
- Tải bằng chứng thủ công.

### Ngoài phạm vi

- Release, performance, test case/incident, tri thức, config, localization, social, cuộc họp, báo cáo nâng cao.
- Điều khiển GTOP/GMTool hoặc tự động chụp ảnh.
- Worker nền, thông báo email/SeaTalk, đa tenant.
- Cấu hình động cho chính sách hàng đợi và ma trận quyền.

### Ràng buộc

- Một workspace nội bộ duy nhất; không thêm `tenant_id` trong MVP.
- GTOP/GMTool/extension là black-box; QA Web không phụ thuộc chúng để hoạt động.
- Không lưu secret trong frontend hoặc database dạng rõ.
- Mọi thời gian lưu UTC; hiển thị theo `Asia/Ho_Chi_Minh`.

## 3. Quyết định kiến trúc

| ADR | Quyết định | Lý do |
|---|---|---|
| ADR-001 | Viết lại toàn bộ, schema mới, không tương thích cũ | Loại nợ adapter, route, CSS và dữ liệu tích luỹ |
| ADR-002 | Modular monolith: `apps/web` + `apps/api` | Một đội nhỏ, nghiệp vụ liên kết chặt; worker thêm khi cần |
| ADR-003 | Một workspace, không đa tenant | Là công cụ nội bộ; giảm phức tạp xuyên suốt |
| ADR-004 | Đăng nhập Google OIDC phía server, session cookie | Không để token trong trình duyệt; reload không mất phiên |
| ADR-005 | RBAC + phạm vi + capability trung tâm | Một nguồn quyền, không rải điều kiện theo vai trò |
| ADR-006 | Hàng đợi Server xếp tự động, có xem trước và điều chỉnh | Giảm lỗi thủ công, vẫn cho QA kiểm soát |
| ADR-007 | Dùng domain package thuần, không framework nghiệp vụ chung | Dễ test, dễ mở rộng, không over-engineer |
| ADR-008 | Không có `packages/shared`; package theo trách nhiệm | Tránh thùng đồ lặt vặt và phụ thuộc vòng |
| ADR-009 | `.env` chỉ cho cấu hình triển khai và secret | Cấu hình nghiệp vụ thuộc DB/code/admin |
| ADR-010 | Debug chỉ tồn tại ngoài production | Tránh thao tác dữ liệu thật bằng dữ liệu giả |
| ADR-011 | Chưa có capacity/giờ làm việc cho phiên QA trong MVP | Giữ phạm vi lịch QA đơn giản, bổ sung sau qua policy riêng |
| ADR-012 | API phục vụ luôn SPA đã build | Một đơn vị triển khai, cùng origin, cookie đơn giản |

## 4. Kiến trúc hệ thống

```mermaid
flowchart LR
  U[Trình duyệt] -->|HTTPS| W[apps/web\
React SPA]
  W -->|/api/v1 JSON| A[apps/api\
Fastify]
  A --> DB[(MySQL 8.4)]
  A --> FS[(Object storage)]
  A --> IDP[Google OIDC]
  A -. tương lai .-> EXT[Extension / thiết bị QA]
  EXT -. điều khiển .-> BB[GTOP / GMTool\
black-box]
  A --> OBS[Log / health]
```

MVP có một đơn vị triển khai logic: API phục vụ static assets của web tại `/` và API tại `/api/v1`. Khi cần worker, thêm `apps/worker` dùng chung `packages/*`, không đổi kiến trúc web/API.

## 5. Cấu trúc repo và phụ thuộc

```text
qa-web/
  apps/
    web/                 React SPA
    api/                 Fastify API
  packages/
    contracts/           Zod schema, DTO, mã lỗi, enum
    domain/              quy tắc thuần: request, qa-session, server-queue
    access/              capability, role bundle, policy, phạm vi
    db/                  Drizzle schema, migration, query helper
    config/              schema env, loader cấu hình
  tooling/               cấu hình dùng chung: tsconfig, eslint, prettier
  docs/                  tài liệu này
```

Quy tắc phụ thuộc:

- `apps/web` chỉ được import `contracts` và `domain` thuần (và client sinh từ OpenAPI trong chính app).
- `apps/api` import tất cả package.
- `domain`: không phụ thuộc DB, HTTP, React, Fastify, thời gian hệ thống. Hàm nhận `now` từ ngoài.
- `access`: thuần, không truy vấn DB; nhận actor và target đã chuẩn hóa.
- `db`: không chứa policy hoặc quyết định nghiệp vụ; chỉ schema, migration, helper giao dịch.
- `contracts`: không phụ thuộc package nội bộ nào.
- `config`: không phụ thuộc `db`, `domain`, `access`.
- Không có package `shared`, `utils`, `common`.

Kiểm tra bằng `scripts/check-boundaries.mjs` trong `pnpm boundaries` và CI. Cấm import file nội bộ của module/feature khác; chỉ import qua `index.ts` công khai.

## 6. Kiến trúc backend

### 6.1. Module

```text
apps/api/src/modules/
  identity/       phiên, đăng nhập, tài khoản hiện tại
  access/         quản trị vai trò, policy adapter, /me
  projects/       dự án, link, thành viên dự án, quyền bổ sung
  requests/       yêu cầu qa/server, trạng thái, lịch sử
  qa-schedule/    phiên QA, lịch, kiểm tra trùng
  server-queue/   lượt Server, scheduler, vòng đời, bằng chứng
  home/           read model tổng hợp
  admin/          quản trị người dùng, audit, cấu hình
  debug/          chỉ nạp ngoài production
```

Mỗi module sở hữu bảng của mình. Module khác không ghi trực tiếp bảng đó; đọc chéo qua service công khai hoặc read model. Với MVP, read model Home được phép đọc bảng của module khác qua hàm đọc đã lọc quyền, không chứa logic ghi.

Trong module, tổ chức theo trách nhiệm:

```text
modules/requests/
  routes.ts       khai báo HTTP, parse input, gọi service
  service.ts      điều phối nghiệp vụ, transaction, quyền
  queries.ts      truy vấn đọc có phạm vi
  index.ts        bề mặt công khai
```

Không bắt buộc mọi module phải có đủ các file trên. Chỉ tạo khi có trách nhiệm thật.

### 6.2. Luồng một request API

1. Fastify xác thực cookie phiên, gắn actor vào request.
2. Zod parse params/query/body.
3. Service tải dữ liệu cần thiết trong phạm vi người dùng.
4. Gọi policy `packages/access`.
5. Transaction + khóa dòng nếu cần.
6. Thực hiện nghiệp vụ/ghi dữ liệu/audit.
7. Map sang DTO trong `contracts`.
8. Middleware chuẩn hóa lỗi và request id.

### 6.3. API conventions

- Tiền tố `/api/v1`.
- REST + JSON. Không GraphQL, không tRPC.
- Hợp đồng Zod trong `packages/contracts`; Fastify dùng làm schema validate và sinh OpenAPI.
- Web dùng client TypeScript sinh từ OpenAPI (`openapi-typescript` + `openapi-fetch`), không tự viết kiểu response.
- Lỗi:

```json
{
  "error": {
    "code": "REQUEST_REVISION_CONFLICT",
    "message": "Yêu cầu đã được cập nhật bởi người khác.",
    "requestId": "…",
    "details": {}
  }
}
```

- `code` ổn định cho client/test; `message` tiếng Việt dành cho người dùng; không trả stack trace hay lỗi DB.
- Danh sách: `page` từ 1, `pageSize` mặc định 20, tối đa 100; trả `items`, `page`, `pageSize`, `total`.
- Mutation ghi dữ liệu dùng `expectedRevision` khi áp dụng cho một bản ghi; hàng đợi dùng `version`.
- Các endpoint tạo có thể nhận khóa idempotency theo hợp đồng riêng.
- OpenAPI docs chỉ bật ngoài production.
- Mọi response có `requestId` trong header để đối chiếu log.

## 7. Kiến trúc frontend

### 7.1. Stack

- React + Vite + TypeScript strict.
- TanStack Router (file-based routing chính thức qua `@tanstack/router-plugin`): route có kiểu, search params có kiểu.
- TanStack Query: server state, cache, invalidation.
- React Hook Form + Zod: form.
- Tailwind CSS v4 + shadcn/ui (Radix) + Lucide; chữ system UI/Segoe UI. Motion chỉ dùng khi thật sự cần, tôn trọng reduced-motion.
- Zustand chỉ khi thật sự cần state UI toàn cục; không mặc định thêm.
- Vitest + Testing Library; không dùng Playwright/E2E browser tự động trong MVP.
- `@tanstack/react-table` chỉ thêm khi pattern `DataTable` có màn hình nghiệp vụ dùng thật (Phase 2/3); chi tiết ở [nền tảng giao diện](../specs/ui-foundation.md).

### 7.2. Cấu trúc

```text
apps/web/src/
  routes/           file-based routes, vỏ mỏng + metadata + guard
    __root.tsx      root layout, pending/error/notFound
    login.tsx       /login
    _app.tsx        layout yêu cầu đăng nhập; beforeLoad + AppShell
    _app/index.tsx  /
    _app/forbidden.tsx
    _app/debug.tsx
    _app/debug/index.tsx
    _app/debug/ui-kit.tsx
  app/
    providers.tsx
    query-client.ts dùng chung router + app
  components/
    ui/             shadcn/Radix primitives đang thực sự dùng
    layout/         AppShell, AppSidebar, AppHeader, AppFooter, AuthLayout, BrandLockup
    patterns/       pattern đang thực sự dùng (Phase 1: FormField, PageHeader, EmptyState, ErrorState)
  features/
    home/
    auth/
    forbidden/
    debug/          chỉ build/nạp khi bật cờ
  lib/
    api/            client sinh từ OpenAPI + wrapper
    auth/           session hook, permission hook
  styles/           theme.css (token), base.css (@layer base), index.css
  main.tsx
```

Mỗi feature có thể có `api/`, `components/`, `index.ts`; chỉ export qua `index.ts`. Route file trong `routes/` là vỏ mỏng import trang từ feature. Phase 2+ thêm folder module (`_app/projects/index.tsx`, `_app/projects/$projectId.tsx`, …).

### 7.3. Phân loại state

- **Server state:** TanStack Query. Không copy dữ liệu server vào store toàn cục.
- **URL state:** bộ lọc, tab, ngày, tìm kiếm, phân trang — search params.
- **Form state:** React Hook Form; dữ liệu nháp cục bộ trong form.
- **UI state:** mở/đóng dialog, sidebar — state cục bộ hoặc store nhỏ.
- **Quyền:** lấy từ `/me`; không tự suy diễn từ tên vai trò.

### 7.4. Route, menu và quyền

Mỗi route file khai báo metadata `staticData` và vỏ mỏng; ví dụ phase sau:

```ts
// apps/web/src/routes/_app/projects/$projectId.tsx
export const Route = createFileRoute('/_app/projects/$projectId')({
  staticData: {
    title: 'Dự án',
    icon: FolderKanban,
    capability: { anyOf: ['project:read'] },
    navGroup: 'Tổ chức',
  },
  component: ProjectDetailRoute,
})
```

- Layout `_app.tsx` kiểm tra phiên/quyền ở `beforeLoad`: `queryClient.ensureQueryData(sessionQueryOptions)` → `throw redirect(...)` khi chưa đăng nhập; thiếu capability theo `staticData` → `/forbidden`. Không dùng `useEffect`/`<Navigate>` trong component guard; API vẫn kiểm tra lại.
- Menu chính sinh từ route tree/staticData và quyền hiệu lực; không viết mảng menu tay riêng.
- Trang không tự biết “tôi là trang của QA hay PM”; component nhận dữ liệu đã được lọc theo quyền.
- Route debug khai báo `beforeLoad` chặn ngoài production + lazy component; production trả 404, không nạp chunk debug.

### 7.5. Design system

- Hướng **Aether Heritage** (AetherMark, lockup, phong cảnh login, teal/navy, chữ system UI); chi tiết ở [nền tảng giao diện](../specs/ui-foundation.md).
- Chỉ giữ primitive/pattern có màn hình thật dùng; không thêm component cho đủ danh sách hoặc chuẩn bị trước phase.
- Mọi control click được có `cursor-pointer`, hover, active, `focus-visible`, disabled rõ ràng.
- Token màu, typography, spacing, radius, shadow trong CSS variables/Tailwind theme.
- Component nền tảng chỉ nằm ở `components/ui`; pattern nghiệp vụ ở `components/patterns`; feature không copy component dùng chung.
- Mỗi màn hình hình thành từ `PageHeader`, `FilterBar`, nội dung, trạng thái rỗng/lỗi/loading.
- Bảng dữ liệu hỗ trợ sắp xếp, phân trang, trạng thái rỗng, loading và lỗi.
- Mobile: điều hướng drawer; bảng có chế độ cuộn ngang hoặc card; hàng đợi có chế độ danh sách.
- Mọi animation tôn trọng `prefers-reduced-motion`.

### 7.6. Home

Home ghép các widget tĩnh theo quyền. Mỗi widget có:

- component độc lập;
- hook query riêng;
- điều kiện hiển thị;
- trạng thái loading/empty/error riêng.

Thêm widget mới không sửa widget khác. Không có hệ thống plugin động.

### 7.7. Debug

Hai lớp bảo vệ:

- **Web:** build production đặt `VITE_ENABLE_DEBUG=false`; route `/debug` không được đăng ký. Các file debug có thể bị tree-shake hoặc là chunk riêng không nạp.
- **API:** chỉ đăng ký module debug khi `APP_ENV !== "production"` và `DEBUG_TOOLS_ENABLED=true`. Production trả `404`.

Debug dùng dữ liệu mẫu riêng trong DB dev/test, không chuyển persona trên dữ liệu thật.

## 8. Dữ liệu

### 8.1. Nguyên tắc

- MySQL 8.4, InnoDB, `utf8mb4`.
- Drizzle ORM cho schema và truy vấn thông thường; SQL trực tiếp cho khóa dòng, báo cáo, truy vấn phức tạp.
- Không sửa migration đã áp dụng. Mọi thay đổi là migration mới.
- Không xóa cứng dữ liệu nghiệp vụ. Dùng trạng thái `archived`, `cancelled`, `inactive`.
- Khóa ngoại thật giữa bảng cùng module; tham chiếu khác module giữ ID và kiểm tra ở service.
- Thời gian dùng UTC (`DATETIME(3)` hoặc `TIMESTAMP(3)` thống nhất toàn schema); chuyển đổi ở biên.
- ID: UUID v4 do ứng dụng sinh; không phụ thuộc auto-increment để lộ thứ tự.
- Audit dùng bảng chỉ ghi thêm; tài khoản DB production của API không có quyền `UPDATE`/`DELETE` trên bảng audit nếu hạ tầng cho phép.

### 8.2. Sở hữu dữ liệu

| Module | Bảng chính |
|---|---|
| Identity & Access | `users`, `user_identities`, `sessions`, `project_members`, `project_member_grants` |
| Projects | `projects`, `project_links` |
| Requests | `requests`, `request_qa_details`, `request_server_details`, `request_events` |
| QA Schedule | `qa_sessions`, `qa_session_events` |
| Server Queue | `server_runs`, `server_queue_state`, `server_run_events`, `evidence_files` |
| Audit | `audit_events` |

`request_events`, `qa_session_events`, `server_run_events` phục vụ lịch sử người dùng thấy; `audit_events` phục vụ truy vết hệ thống, có thể ghi nhiều sự kiện hơn.

### 8.3. Transaction và khóa

- Tạo/đổi phiên QA: khóa dòng người được phân bổ trước khi kiểm tra trùng lịch.
- Nghiệp vụ hàng đợi Server: khóa dòng `server_queue_state` trước mọi thay đổi; chi tiết ở [đặc tả hàng đợi](../specs/server-queue.md).
- Cập nhật bản ghi có revision: kiểm tra revision trong transaction, không dựa vào kiểm tra ở client.
- Không gọi dịch vụ ngoài trong transaction.

### 8.4. Lưu trữ tệp

Interface `FileStorage`:

- `put(key, stream, contentType)`;
- `get(key)`;
- `delete(key)` chỉ dùng nội bộ/nghiệp vụ dọn dữ liệu sau này.

Cài đặt:

- local: thư mục `.local/storage` bị git bỏ qua;
- production: S3-compatible hoặc dịch vụ lưu trữ tương đương do hạ tầng cung cấp.

Nếu hạ tầng chưa có object storage, go-live cần một volume lưu trữ bền vững; không lưu tệp lớn trong MySQL.

## 9. Xác thực và phiên

- Google OIDC Authorization Code + PKCE. API là bên duy nhất giữ client secret.
- Route khởi đầu và callback; state + nonce lưu một lần, hết hạn ngắn; PKCE S256 và cookie state buộc transaction với đúng trình duyệt.
- Sau callback, tạo session ngẫu nhiên; DB lưu hash SHA-256 của token; trình duyệt nhận cookie `qa_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` khi cấu hình bật; production bắt buộc bật).
- Session có thời hạn tuyệt đối cấu hình (mặc định 7 ngày); không xoay token trong MVP; đăng xuất thu hồi ngay.
- Kiểm tra `Origin` với request ghi; cookie `SameSite=Lax`; không có CSRF token cho API JSON nếu kiểm tra Origin đầy đủ.
- Chi tiết endpoint, bảng dữ liệu, mã lỗi và bootstrap Admin: [xác thực & phiên](../specs/auth-and-sessions.md).
- Mỗi request xác thực đọc lại trạng thái tài khoản; khóa tài khoản có hiệu lực ngay.
- Không lưu access token, refresh token hay Google ID token trong trình duyệt hoặc DB.
- Admin tạo tài khoản trước theo email công ty và vai trò hệ thống. Lần đăng nhập Google đầu tiên bind `issuer + subject` với email đã provision nếu email khớp và đã xác minh.
- Tài khoản không có trong danh sách provision không vào được. Luồng “yêu cầu truy cập” tự phục vụ nằm ngoài MVP.
- Test dùng `IdentityProvider` giả lập chỉ bật trong môi trường test; production dùng Google.

## 10. Phân quyền

Chi tiết ở [ma trận quyền](../product/access-matrix.md).

- `packages/access` chứa danh sách capability, role bundle, quyền mặc định và hàm thuần `can`.
- `apps/api` xây actor từ session, vai trò hệ thống và membership.
- Danh sách phải áp phạm vi trong SQL trước khi đếm/phân trang.
- `/me` trả quyền hiệu lực cho UI.
- Không có role builder, không cấu hình quyền động trong MVP.

## 11. Hàng đợi Server và black-box

- Chính sách, thuật toán, trạng thái và API: [đặc tả hàng đợi Server](../specs/server-queue.md).
- Scheduler là hàm thuần trong `packages/domain/server-queue`; không gọi DB, không đọc thời gian hệ thống.
- `apps/api` chịu trách nhiệm khóa, lưu, version, audit.
- Extension/GTOP không nằm trong core. Adapter sau MVP chỉ tương tác qua API tích hợp và không được import vào module `server-queue`.

## 12. Cấu hình

| Loại | Nơi lưu | Ví dụ |
|---|---|---|
| Secret triển khai | env/secret manager | `DATABASE_URL`, `GOOGLE_CLIENT_SECRET`, khóa storage |
| Cấu hình triển khai | env | `APP_ENV`, `PORT`, `PUBLIC_APP_URL`, `SESSION_TTL_HOURS`, `STORAGE_*` |
| Cờ build công khai | env của web | `VITE_ENABLE_DEBUG` (chỉ dev/test) |
| Nghiệp vụ | Database + UI quản trị | dự án, link, thành viên, phân quyền, cấu hình cơ bản |
| Hằng số sản phẩm | Code có test | chính sách hàng đợi v1, thứ tự menu mặc định, giới hạn tệp |

Quy tắc:

- `.env.example` liệt kê mọi biến bắt buộc; `.env` thật bị git bỏ qua.
- Mỗi app validate cấu hình bằng Zod ngay khi khởi động; thiếu/sai thì dừng.
- Không có secret trong biến `VITE_*`.
- Không dùng `NODE_ENV` làm cờ tính năng nghiệp vụ.
- Feature flag tương lai nằm ở DB/UI quản trị, không phải `.env`.

## 13. Triển khai và vận hành

- Local: Docker Compose chạy MySQL; API và web chạy bằng pnpm; Vite proxy `/api`.
- Production:
  - một container app chạy API và phục vụ `apps/web/dist`;
  - MySQL được quản lý hoặc container riêng có backup;
  - object storage cho bằng chứng;
  - HTTPS bắt buộc; reverse proxy/TLS do hạ tầng cung cấp.
- Health:
  - `GET /health/live`: tiến trình còn sống;
  - `GET /health/ready`: kiểm tra DB và cấu hình storage.
- Log JSON có `requestId`, `userId` (nếu có), route, status, thời lượng; không log cookie, token, body mô tả hoặc nội dung tệp.
- CI nhẹ:
  - format/lint và kiểm tra boundary import;
  - typecheck;
  - unit test config/domain/access/contracts;
  - integration test API với MySQL thật (một job/service duy nhất, bắt đầu từ Phase 1B);
  - build web + API;
  - kiểm tra OpenAPI client không lệch (từ Phase 1C);
  - kiểm tra migration chạy từ DB trống;
  - không chạy Playwright/E2E browser; giao diện kiểm tra thủ công theo checklist từng phase.
- Backup/restore MySQL và object storage phải được thử trước go-live.
- Chưa cần worker, message queue hay Redis trong MVP.

## 14. Bảo mật

- Cookie phiên `HttpOnly`, `Secure`, `SameSite=Lax`; session token hash trong DB.
- Kiểm tra quyền ở mọi API; không tin ID gửi lên.
- Kiểm tra `Origin` cho POST/PATCH/PUT/DELETE.
- Rate limit cho đăng nhập, upload và endpoint nhạy cảm.
- Kiểm tra tệp bằng magic bytes, giới hạn kích thước/số lượng; không thực thi nội dung tải lên.
- URL dự án chỉ nhận `http`/`https`; không tự mở link khi render.
- Escape nội dung người dùng mặc định của React; không dùng `dangerouslySetInnerHTML`.
- Header bảo mật qua `@fastify/helmet`; CSP phù hợp cho SPA và ảnh cùng origin.
- Không trả lỗi nội bộ, stack trace, tên bảng hoặc lỗi DB cho client.
- Quyền DB tối thiểu: API không có DDL; migration dùng tài khoản riêng nếu hạ tầng cho phép.

## 15. Chiến lược kiểm thử

| Tầng | Công cụ | Nội dung |
|---|---|---|
| Domain thuần | Vitest | Scheduler, policy, kiểm tra thời gian, state machine |
| Access | Vitest | Ma trận vai trò × capability × phạm vi |
| Contracts | Vitest | Schema biên, parse dữ liệu |
| API integration | Vitest + MySQL thật | Transaction, khóa, 403/404, revision, đồng thời |
| Web component | Vitest + Testing Library | Pattern, form, trạng thái lỗi/rỗng có logic |
| Giao diện | Kiểm tra thủ công theo checklist | Luồng theo vai trò, responsive 360/768/1440, bàn phím, debug ẩn ở production build |
| Accessibility | Kiểm tra thủ công | Bàn phím, focus, nhãn, zoom 200%, reduced motion; không yêu cầu axe tự động |

Bắt buộc có test cho:

- toàn bộ tình huống S-01..S-18 trong ma trận quyền;
- toàn bộ bất biến hàng đợi I1..I12;
- thao tác đồng thời trên hàng đợi và phiên QA;
- sự khác biệt giữa người có `schedule:read` và QA/Admin;
- debug trả 404 trên cấu hình production.

## 16. Cách mở rộng một module mới

Ví dụ thêm module Release sau MVP:

1. Thêm contract `release` vào `packages/contracts`.
2. Thêm capability `release:read`, `release:approve` vào `packages/access`; cập nhật ma trận và test quyền.
3. Thêm bảng trong `packages/db` và migration mới.
4. Thêm `apps/api/src/modules/releases` với route/service/query và đăng ký vào server.
5. Thêm `apps/web/src/features/releases` và khai báo route metadata kèm capability.
6. Thêm widget Home nếu cần; không sửa widget cũ.
7. Thêm test domain/API, cập nhật checklist giao diện thủ công, tài liệu và changelog.
8. Không sửa `packages/domain/server-queue`, auth, layout hay API client ngoài việc sinh lại client từ OpenAPI.

Nếu một module mới buộc phải sửa nhiều file lõi, xem lại ranh giới trước khi tiếp tục.

## 17. Rủi ro và điểm cần theo dõi

| Rủi ro | Giảm thiểu |
|---|---|
| Chính sách hàng đợi v1 chưa phản ánh đủ nghiệp vụ thực tế | Đã xác nhận 2026-12-31; thay đổi sau này qua policy + test + ADR |
| Xung đột thao tác đồng thời | Khóa `server_queue_state`, revision, test đồng thời |
| Người dùng không quen bỏ menu toàn cục của Dev/PIC | Hướng dẫn theo vai trò, Home và tab dự án rõ ràng; UAT |
| Hạ tầng chưa có object storage | Chọn nhà cung cấp/volume trước Phase 5; interface `FileStorage` |
| AI tạo code lệch chuẩn | AGENTS.md, playbook, lint boundary, test bắt buộc |
| Ôm thêm module ngoài MVP | Feature map + phase gate; mọi bổ sung phải qua thay đổi phạm vi |
| Black-box thay đổi hành vi | Không phụ thuộc vào nó trong core; adapter sau MVP |

## 18. Điều kiện chấp nhận kiến trúc

- [ ] Auth, phân quyền và app shell chạy local (hoặc môi trường nội bộ) với dữ liệu thật.
- [ ] Thêm một route/module mới không phải sửa `App.tsx`, layout, auth hay CSS toàn cục.
- [ ] Mọi danh sách được lọc phạm vi trước khi phân trang.
- [ ] Build production không có route/API debug.
- [ ] Hàng đợi Server vượt qua toàn bộ test bất biến và test đồng thời.
- [ ] Không có secret trong bundle web hoặc log.
- [ ] CI xanh với migration từ DB trống và test API; checklist giao diện thủ công đã cập nhật.
