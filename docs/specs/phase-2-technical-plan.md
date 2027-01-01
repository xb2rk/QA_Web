# Kế hoạch kỹ thuật Phase 2 — Dự án, thành viên, quản trị

- **Phiên bản:** 1.0
- **Trạng thái:** Bản thảo chờ duyệt, 2027-01-01 — Increment 0, 2A, 2B đã triển khai cùng ngày (hardening server/header/boundary; contracts nền + `DatabaseExecutor` kèm test rollback; auth thử mọi `qa_session` trong header Cookie; session stale 5s + refetch-on-focus; baseline bundle JS chính 710.772 B; migration `0001`, contracts dự án/user, sinh mã trong domain, `/me` dùng loader membership thật; 2C đã triển khai API dự án/link/thành viên/grant + test đồng thời quản lý cuối; 2D đã triển khai phân công PIC/QA + quản trị tài khoản + audit; 2E đã triển khai giao diện web đầy đủ; 2F tinh gọn điều hướng/danh sách và thêm trang `/profile`)
- **Liên quan:** [Thiết kế Phase 2](../superpowers/specs/2027-01-01-phase-2-design.md), [Roadmap Phase 2](../roadmap.md), [Ma trận quyền](../product/access-matrix.md), [Bản đồ sản phẩm](../product/domain-map.md), [SAD](../architecture/sad.md), [Kế hoạch kỹ thuật Phase 1](phase-1-technical-plan.md), [Nền tảng giao diện](ui-foundation.md), [Xác thực & phiên](auth-and-sessions.md)

## 1. Mục tiêu và cách chia increment

Phase 2 làm nghiệp vụ đầu tiên được phân quyền theo dự án: vòng đời dự án, link, thành viên và quyền bổ sung, quản trị tài khoản, audit. Làm từng increment, dừng để người dùng xem trước khi sang increment sau như tiền lệ Phase 1. Mỗi increment kết thúc bằng: test ở biên mới (fail trước khi thay), `pnpm check`, `pnpm build`, sinh lại OpenAPI không lệch, và với increment chạm API thì integration test trên MySQL thật ở CI (local chỉ được khẳng định khi có `TEST_DATABASE_URL`).

| Increment | Nội dung | Story |
|---|---|---|
| 0 | Hardening trước Phase 2: tách `server.ts`, thêm `@fastify/helmet`, chốt khuôn feature web + sửa boundary script | P1-09, P1-10 (nợ nền) |
| 2A | Nền Phase 2: executor/transaction, error codes, list contract, audit action registry, equivalence test, chính sách stale của `/me`, ghi baseline bundle | — |
| 2B | Dữ liệu + `/me` thật: migration `0001`, contracts dự án/user/audit, loader membership bắt buộc, sinh mã dự án trong `packages/domain` | P2-08 (một phần) |
| 2C | API dự án: vòng đời, link, thành viên, grant `schedule:read` | P2-03, P2-04, P2-05, P2-06 |
| 2D | API quản trị: provision/role/khóa tài khoản, danh bạ, đọc audit | P2-01, P2-02, P2-07 |
| 2E | Web: patterns dùng thật, routes dự án/thành viên/quản trị, guard theo dự án, seed mẫu, checklist thủ công | P2-08 |

Không làm trước nghiệp vụ của Phase 3 trở đi. Tab Yêu cầu trong dự án chỉ có khung + trạng thái rỗng ở 2E (dữ liệu thật ở Phase 3); tab Lịch không đăng ký route ở Phase 2 (dữ liệu grant `schedule:read` có từ 2C, màn hình lịch ở Phase 4).

## 2. Increment 0 — Hardening trước Phase 2

### 2.1 Tách `apps/api/src/server.ts`

Hành vi giữ nguyên từng dòng quan sát được; chỉ tách trách nhiệm:

- `server.ts`: `createBaseServer` (logger redact, error handler, `x-request-id`, `/health/live`) và `buildServer` chỉ điều phối thứ tự đăng ký. Giữ nguyên chữ ký `buildServer(deps)`/`createBaseServer` để toàn bộ test và CLI hiện có chạy không đổi.
- `apps/api/src/app/openapi.ts`: đăng ký `@fastify/swagger` + endpoint `/api/v1/openapi.json` (logic chuyển từ `server.ts`; file `src/openapi.ts` cũ phục vụ CLI export giữ nguyên vai trò tạo document qua `buildServer`).
- `apps/api/src/app/modules.ts`: khởi tạo `IdentityService`/`AccessService`/rate limiter và đăng ký các module theo thứ tự; nhận `loadProjects` từ deps như hiện tại.
- `apps/api/src/app/spa.ts`: đăng ký `@fastify/static` + not-found fallback cho SPA (logic `isApiOrHealth`/asset/accept giữ nguyên verbatim).

Cổng parity: `pnpm openapi:generate` cho ra `openapi.json`/`generated.ts` không khác bản đã commit; `server.test.ts` và toàn bộ integration test cũ xanh không sửa test.

### 2.2 Security headers bằng `@fastify/helmet`

- Thêm `@fastify/helmet` vào catalog `@aether/api` (bản tương thích Fastify 5), đăng ký sớm trong `buildServer` trước các route.
- Mặc định bật các header an toàn của helmet; cấu hình CSP cho trường hợp API phục vụ SPA cùng origin ở production:

```text
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self';
object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
```

- Test bổ sung trong `server.test.ts`: response API và trang SPA (khi có `WEB_DIST_DIR`) chứa các header tối thiểu (`x-content-type-options: nosniff`, `content-security-policy`, `x-frame-options`/`frame-ancestors`). Kiểm tra thủ công bản production do API phục vụ tại 360/768/1440 như các đợt trước.

### 2.3 Khuôn feature web và boundary script

- Mọi feature mới có `index.ts` export các page ở mức route; trang nội bộ (tab con, dialog) nằm trong thư mục feature và không export ra ngoài. Route file import page qua `@/features/<name>` (index), xóa các import sâu `@/features/<name>/some-page` hiện có bằng cách thêm `index.ts` cho `auth`, `home`, `forbidden`, `not-found`, `debug`.
- `scripts/check-boundaries.mjs`: resolve thêm tiền tố `@/` → `apps/web/src` để xét cross-feature như import tương đối; thêm allowlist package theo app — `apps/web` chỉ được import `@aether/contracts` và `@aether/domain` (thuần, theo quyết định D7), `@aether/db`/`@aether/access`/`@aether/config` bị cấm import từ web; `apps/api` giữ như hiện tại. Cả hai chiều được kiểm chứng bằng cách cố tình vi phạm trong lúc phát triển script (không để lại vi phạm).

## 3. Increment 2A — Nền Phase 2

### 3.1 Executor và transaction

- `packages/db/src/client.ts` xuất type dùng chung: `DatabaseExecutor = Database | transaction của Database` (lấy kiểu transaction từ `drizzle-orm/mysql2`, không dùng `any`).
- Repository của mọi module nhận `DatabaseExecutor` thay vì `Database`. Hàm hiện có truyền `this.db` vẫn hợp lệ vì `Database` thuộc union — thay đổi tương thích ngược, không sửa caller cũ.
- `writeAuditEvent` trong `apps/api/src/lib/audit.ts` nhận executor; các lời gọi cũ giữ nguyên, lời gọi trong nghiệp vụ Phase 2 truyền transaction để ghi dữ liệu và audit nguyên tử.
- Dịch vụ tự mở transaction ngắn, không gọi dịch vụ ngoài trong transaction (theo SAD 8.3). Thời gian vẫn do `now` tiêm vào từ composition root như `IdentityService` hiện tại.

### 3.2 Error codes mới trong `packages/contracts`

Giữ envelope hiện tại; bổ sung đúng các mã Phase 2 cần (mỗi mã có thông điệp tiếng Việt trong `apiErrorMessages`, client hiển thị message server trả):

| Mã | HTTP | Ngữ nghĩa |
|---|---|---|
| `FORBIDDEN` | 403 | Thiếu capability trên hành động thuộc phạm vi người dùng được thấy |
| `PROJECT_CODE_EXISTS` | 409 | Mã dự án đã tồn tại |
| `PROJECT_ARCHIVED` | 409 | Ghi vào dự án đã lưu trữ, hoặc lưu trữ dự án đã lưu trữ |
| `PROJECT_NOT_ARCHIVED` | 409 | Khôi phục dự án chưa lưu trữ |
| `PROJECT_REVISION_CONFLICT` | 409 | `expectedRevision` không khớp khi sửa dự án |
| `LAST_MANAGER_REQUIRED` | 409 | Gỡ/hạ cấp quản lý dự án cuối cùng (chỉ áp dụng khi actor không phải Admin hệ thống) |
| `LAST_ADMIN_REQUIRED` | 409 | Hạ quyền/khóa Admin đang hoạt động cuối cùng |
| `MEMBER_ALREADY_EXISTS` | 409 | Tài khoản đã là thành viên đang hoạt động của dự án |
| `USER_NOT_ACTIVE` | 409 | Tài khoản tồn tại nhưng đang bị khóa khi thêm vào dự án |

`USER_EMAIL_EXISTS` (409) hiện có dùng lại cho provision. Xung đột duy nhất (unique DB) phải được map sang các mã trên, không lộ lỗi SQL.

### 3.3 List contract dùng chung

`packages/contracts/src/common.ts`:

- `paginationQuerySchema`: `page` mặc định 1 (min 1), `pageSize` mặc định 20 (min 1, max 100), `search` tùy chọn (trim, tối đa 120 ký tự), `.strict()`.
- Hàm sinh `listResponseSchema(itemSchema)` ra `{ items, page, pageSize, total }`.
- Mọi endpoint danh sách Phase 2 dùng hai schema này (merge thêm bộ lọc riêng bằng `.extend`). Phạm vi quyền áp vào truy vấn trước khi lọc/đếm/phân trang (luật cứng của repo), `total` là tổng sau lọc trong phạm vi.

### 3.4 Audit action registry

`packages/contracts/src/audit.ts` định nghĩa enum `auditActionSchema` và dùng lại cho bộ lọc API. Danh sách Phase 2: `user.provisioned`, `user.updated`, `user.system_role_changed`, `user.locked`, `user.unlocked`, `project.created`, `project.updated`, `project.archived`, `project.restored`, `project_link.created`, `project_link.updated`, `project_link.deleted`, `project_member.added`, `project_member.role_changed`, `project_member.removed`, `project_member_grant.granted`, `project_member_grant.revoked` (các action `auth.*` hiện có giữ nguyên ngoài enum này nhưng vẫn ghi vào cùng bảng).

Quy tắc metadata: chỉ chứa giá trị nghiệp vụ tối thiểu (vai trò cũ/mới, trạng thái), không chứa email, token, URL đầy đủ hay nội dung mô tả. `target_type` quy ước: `user`, `project`, `project_link`, `project_member`, `session`, `auth`.

### 3.5 Test equivalence capability/role không cần DB

Chuyển khẳng định `capabilitySchema.options` bằng danh sách trong `packages/access` (hiện nằm trong `me.integration.test.ts` vốn bị skip khi không có DB) thành unit test độc lập ở `apps/api/src/modules/access/` không thuộc describe cần DB. Ba nguồn định nghĩa (`access`, `contracts`, enum trong `db`) giữ nguyên — chúng phục vụ ba lớp khác nhau — nhưng lệch nhau sẽ fail ngay ở unit test.

### 3.6 Độ mới dữ liệu `/me` phía web

- `sessionQueryOptions`: `staleTime` giảm xuống 5 giây và bật `refetchOnWindowFocus` riêng cho query này (không đổi mặc định toàn cục trong `providers.tsx`), để thay đổi quyền do người khác thực hiện phản ánh trên UI trong lần quay lại cửa sổ kế tiếp. API luôn xây actor từ DB mỗi request nên bảo mật không phụ thuộc độ mới này.
- Mọi mutation Phase 2 chạm tới membership/role/grant/status của tài khoản hiện tại (hoặc kể cả khả năng chạm tới) đều invalidate `sessionQueryKey` sau khi thành công.

### 3.7 Baseline bundle

Trước 2E, ghi lại kích thước bundle production hiện tại (đo bằng `pnpm build` + xem `dist`) vào ghi chú increment; bật `autoCodeSplitting` trong cấu hình TanStack Router ở 2E và đối chiếu: chunk chính không được lớn hơn baseline khi đã cộng các route mới, chunk debug không nạp ở production.

## 4. Increment 2B — Dữ liệu, contracts, `/me` thật

### 4.1 Migration `0001_project_management`

Sinh bằng Drizzle Kit, chạy sạch từ DB trống, không sửa `0000`. Quy ước chung như Phase 1: `char(36)` UUID do ứng dụng sinh, `DATETIME(3)` UTC, thời gian do `now` tiêm vào (không `$onUpdateFn`).

| Bảng | Cột chính | Ràng buộc/chỉ mục |
|---|---|---|
| `projects` | `id`, `code varchar(16)`, `name varchar(160)`, `description text null`, `status enum(active, archived)`, `revision int default 1`, `created_by char(36)`, `archived_at datetime null`, `created_at`, `updated_at` | unique `code`; index `status` |
| `project_links` | `id`, `project_id FK→projects`, `title varchar(160)`, `url varchar(1024)`, `sort_order int default 0`, `created_by char(36)`, `deleted_at null`, `created_at`, `updated_at` | index `(project_id, deleted_at, sort_order)` |
| `project_members` | `id`, `project_id FK→projects`, `user_id char(36)` (tham chiếu mềm sang `users` — khác module, kiểm tra ở service theo SAD), `role enum(manager, member, viewer)`, `status enum(active, inactive)`, `created_by char(36)`, `created_at`, `updated_at` | unique `(project_id, user_id)`; index `(user_id, status)`, `(project_id, status)` |
| `project_member_grants` | `id`, `member_id FK→project_members`, `capability enum(schedule:read)`, `granted_by char(36)`, `created_at` | unique `(member_id, capability)` |

`projects.code`: 2–16 ký tự `[A-Z0-9-]`, không bắt đầu/kết thúc bằng `-` — ràng ở tầng contract, DB unique là lớp cuối.

### 4.2 Sinh mã dự án trong `packages/domain`

`packages/domain/src/projects.ts` (module thuần đầu tiên của package, có test đơn vị):

- `generateProjectCode(name)`: bỏ dấu tiếng Việt, chữ hoa, giữ `[A-Z0-9 ]`; lấy chữ đầu mỗi từ (tối đa 6 ký tự đầu); một từ duy nhất thì lấy tối đa 6 ký tự đầu của từ; tên rỗng/toàn ký hiệu trả `PROJECT`.
- `resolveUniqueProjectCode(name, exists)`: thêm hậu tố `-2`, `-3`… khi trùng (chạy phía server trong transaction, có giới hạn lần thử; trùng race ở DB unique thì thử hậu tố tiếp theo).
- Web dùng cùng thuật toán qua import `@aether/domain` (D7) để tự điền ô mã khi tạo dự án; người dùng sửa ô mã thì ngừng tự điền.

### 4.3 Contracts mới

- `projects.ts`: `projectStatusSchema`, `projectSchema` (DTO đầy đủ: id, code, name, description, status, revision, memberCount, archivedAt, createdAt, updatedAt), `projectSummarySchema` cho danh sách (`id, code, name, status, memberCount, updatedAt`), `createProjectRequestSchema` (`name` bắt buộc, `code` tùy chọn, `description` tùy chọn tối đa 2000 ký tự), `updateProjectRequestSchema` (`name?`, `description?` kèm `expectedRevision` bắt buộc, cấm trường lạ), `projectLinkSchema` + create/update (URL chỉ `http:`/`https:`, kiểm ở contract bằng refine trên `z.url()`), `projectMemberSchema` (userId, email, displayName, systemRole, userStatus, role, grants, joinedAt), `addProjectMemberRequestSchema` (`email`, `role`), `updateProjectMemberRequestSchema` (`role`), `setProjectGrantRequestSchema` (`capability: grantCapabilitySchema`, `enabled`).
- `users.ts`: `adminUserSchema` mở rộng `userSchema` hiện có (thêm createdAt, lastLoginAt), `provisionUserRequestSchema` (email, displayName, systemRole mặc định `member`), `updateAdminUserRequestSchema` (displayName/systemRole, tối thiểu một trường), `memberDirectoryEntrySchema` tối giản (id, email, displayName, systemRole).
- `identity.ts`: `projectAccessSchema` bổ sung `code` và `status` (giữ nguyên các trường cũ để không phá client hiện tại).
- Mọi request schema dùng `.strict()`; mọi response khai schema cho OpenAPI và serializer như Phase 1.

### 4.4 Nối `/me` thật

- `AccessibleProject` trong access service mở rộng: `{ id, code, name, status, role, grants }`.
- `loadProjects` trở thành **bắt buộc** khi khởi tạo `AccessService` — xóa loader rỗng mặc định; `buildServer` nhận loader thật do `app/modules.ts` truyền vào từ `projects/queries.ts` (`loadAccessibleProjects(executor, userId)`: membership `active` JOIN `projects`, gồm cả dự án archived, grants của membership đi kèm).
- `/me` trả `projects[]` với `permissions` theo từng dự án như hiện tại; người dùng chưa thuộc dự án nào vẫn trả mảng rỗng đúng như cũ.

## 5. Increment 2C — API dự án (`apps/api/src/modules/projects/`)

Cấu trúc module: `routes.ts`, `service.ts`, `queries.ts`, `index.ts`, `projects.integration.test.ts`. Ghi `users`/`sessions` chỉ qua module `identity`; module này đọc `users` (JOIN ở `queries.ts`) khi cần tên/email nhưng không ghi.

### 5.1 Trình tự kiểm quyền cho mọi endpoint

1. Xác thực phiên qua `IdentityService.authenticateSession` (tài khoản khóa bị từ chối ngay).
2. Xây actor: user + memberships từ `loadAccessibleProjects`.
3. Endpoint **toàn cục** (`POST /projects`, archive/restore, `/admin/*`): kiểm `can(actor, capability, {scope:'global'})` trước khi tải bản ghi; thiếu quyền → 403 `FORBIDDEN`.
4. Endpoint **theo dự án**: tải project; không có project hoặc `can(actor,'project:read',project)` sai → 404 `NOT_FOUND` (không lộ tồn tại, đúng S-03/S-07). Sau đó kiểm capability riêng; sai → 403.
5. Kiểm trạng thái archived (với thao tác ghi): → 409 `PROJECT_ARCHIVED`.
6. Transaction + khóa dòng khi cần (mục 5.4), nghiệp vụ, audit trong cùng transaction, map DTO trong contracts.

### 5.2 Endpoint dự án

| Method & path | Quyền | Ghi chú |
|---|---|---|
| `GET /api/v1/projects` | mọi user đã đăng nhập | Danh sách trong phạm vi: Admin/QA thấy tất cả, còn lại chỉ dự án có membership active. `includeArchived=true` chỉ có hiệu lực với actor có quyền toàn cục (Admin/QA); mặc định ẩn archived. `search` theo tên/mã. Phân trang |
| `POST /api/v1/projects` | `project:create` (global) | 201. Mã: dùng mã gửi lên đã chuẩn hóa (trùng → 409 `PROJECT_CODE_EXISTS`) hoặc tự sinh khi bỏ trống |
| `GET /api/v1/projects/:projectId` | `project:read` theo dự án | Kèm `managers[]` tối giản (userId/email/displayName) và `memberCount` |
| `PATCH /api/v1/projects/:projectId` | `project:update` theo dự án | Bắt buộc `expectedRevision`; sai → 409 `PROJECT_REVISION_CONFLICT`; tăng revision mỗi lần sửa |
| `POST /api/v1/projects/:projectId/archive` | `project:archive` (global) | Đặt `status=archived`, `archived_at`, tăng revision; archived sẵn → 409 |
| `POST /api/v1/projects/:projectId/restore` | `project:archive` (global) | Chỉ khi đang archived; ngược lại 409 `PROJECT_NOT_ARCHIVED` |

### 5.3 Endpoint link và thành viên

| Method & path | Quyền | Ghi chú |
|---|---|---|
| `GET /api/v1/projects/:projectId/links` | `project:read` | Chỉ link chưa xóa mềm, xếp theo `sort_order`, `created_at` |
| `POST /api/v1/projects/:projectId/links` | `project:link:manage` | 201 |
| `PATCH /api/v1/projects/:projectId/links/:linkId` | `project:link:manage` | Link không thuộc dự án (kể cả tồn tại ở dự án khác) → 404 |
| `DELETE /api/v1/projects/:projectId/links/:linkId` | `project:link:manage` | Xóa mềm: `deleted_at`; đã xóa → 404 |
| `GET /api/v1/projects/:projectId/members` | `project:read` | Chỉ membership active; tìm kiếm theo tên/email; phân trang; kèm grants từng người |
| `POST /api/v1/projects/:projectId/members` | `project:member:manage` | Body `{email, role}`. Không có tài khoản theo email → 404; tài khoản khóa → 409 `USER_NOT_ACTIVE`; đã là thành viên active → 409 `MEMBER_ALREADY_EXISTS`; membership inactive thì kích hoạt lại cùng hàng (giữ lịch sử), grants không tự hồi sinh |
| `PATCH /api/v1/projects/:projectId/members/:userId` | `project:member:manage` | Đổi `role`; đổi vai trò về chính nó là no-op không ghi audit |
| `DELETE /api/v1/projects/:projectId/members/:userId` | `project:member:manage` | Đặt membership `inactive` và xóa toàn bộ grant của membership trong cùng transaction; audit ghi vai trò trước khi gỡ |
| `PUT /api/v1/projects/:projectId/members/:userId/grants` | `project:member:manage` | Body `{capability:'schedule:read', enabled}`; bật/tắt idempotent, chỉ ghi audit khi trạng thái thật sự đổi |

### 5.4 Transaction và chống race

- Mọi mutation thành viên/grant mở đầu bằng khóa dòng `projects` (`SELECT ... FOR UPDATE` trong transaction) — serialize mọi thay đổi membership của một dự án, làm cơ sở cho kiểm tra quản lý cuối.
- Gỡ/hạ cấp: nếu mục tiêu đang là `manager` và vai trò mới không phải `manager`, đếm manager active trong transaction; còn đúng 1 và actor không phải Admin hệ thống → 409 `LAST_MANAGER_REQUIRED` (S-10). Admin hệ thống không bị chặn này nhưng vẫn giữ quy tắc ít nhất một Admin toàn workspace ở 2D.
- Tạo dự án trùng mã do race: bắt lỗi unique, thử hậu tố số tiếp theo khi mã tự sinh, hoặc trả 409 khi người dùng tự nhập mã.
- Audit ghi trong cùng transaction với action tương ứng ở mục 3.4; metadata chỉ chứa role cũ/mới, enabled, status.

## 6. Increment 2D — API quản trị (module `identity` + `admin`)

### 6.0 Phân công theo dự án: PIC và QA chính/phụ (bổ sung trước 6.1)

Tách khỏi hệ thống quyền (xem [ma trận quyền](../product/access-matrix.md) mục Phân công): migration `0002` thêm `projects.pic_user_id` và bảng `project_qa_positions` (unique theo dự án+vị trí và dự án+người). API trong module `projects`: `PUT /projects/:id/pic` (`{userId|null}`) và `PUT /projects/:id/qa-positions` (`{primaryUserId, secondaryUserId}`), đều yêu cầu `project:update`, người được gán phải là thành viên đang hoạt động, ghi vào dự án archived bị chặn, audit `project.pic_changed`/`project.qa_positions_changed` trong transaction khóa dòng project. DTO dự án trả thêm `pic` và `qaPositions`; DTO thành viên trả thêm `isPic` và `qaPosition`. Gỡ thành viên đang giữ phân công trả `409 PROJECT_ASSIGNMENT_LOCKED`; chốt chặn tương tự áp dụng khi khóa tài khoản ở 6.1. Chức danh DEV/GD/PM/OPS không được mô hình hoá thành vai trò.

### 6.1 Quản trị tài khoản trong module `identity`

File mới `users.ts` (hàm nghiệp vụ thuần theo executor) và `users-routes.ts` (đăng ký route), tách khỏi `IdentityService` — class auth hiện tại giữ nguyên, chỉ trích thêm:

- `repository.revokeAllSessionsForUser(executor, userId, now)`.
- `createProvisionedUser` mở rộng tham số sang `DatabaseExecutor` (CLI `admin:create` hiện tại truyền `Database` vẫn chạy).

| Method & path | Quyền | Ghi chú |
|---|---|---|
| `POST /api/v1/admin/users` | `user:manage` (global) | Provision theo email công ty (dùng lại `createProvisionedUser`), mặc định `member`; email trùng → 409 `USER_EMAIL_EXISTS`; audit `user.provisioned` trong transaction |
| `GET /api/v1/admin/users` | `user:manage` | Lọc `search` (tên/email), `status`, `systemRole`; gồm cả tài khoản khóa; phân trang |
| `PATCH /api/v1/admin/users/:userId` | `user:manage` | Sửa `displayName`/`systemRole`; audit `user.updated` hoặc `user.system_role_changed` theo trường đổi thật |
| `POST /api/v1/admin/users/:userId/lock` | `user:manage` | Transaction: khóa tập hợp Admin active (`FOR UPDATE`) để chống race hạ Admin cuối, đặt `locked`, thu hồi mọi phiên, audit `user.locked` |
| `POST /api/v1/admin/users/:userId/unlock` | `user:manage` | Đặt lại `active`; phiên cũ không hồi sinh; audit `user.unlocked` |
| `GET /api/v1/members` | `member:read` (global) | Danh bạ tối giản: chỉ tài khoản `active`, tìm theo tên/email, phân trang; không kèm danh sách dự án |

Quy tắc Admin cuối: hạ `admin → qa/member` hoặc khóa tài khoản Admin khi chỉ còn đúng một Admin đang hoạt động → 409 `LAST_ADMIN_REQUIRED`, áp dụng cả khi tự thao tác với chính mình. Khóa dòng toàn bộ Admin active trong transaction đảm bảo hai request đồng thời không cùng lách qua kiểm tra.

Hiệu lực ngay: phiên bị thu hồi + `authenticateSession` kiểm tra trạng thái mỗi request khiến request kế tiếp của tài khoản bị khóa luôn bị từ chối (S-15); đổi role hệ thống đọc lại từ DB ở request kế tiếp; gỡ thành viên loại khỏi actor ở request kế tiếp (S-16).

### 6.2 Đọc audit (`apps/api/src/modules/admin/`)

- `GET /api/v1/admin/audit` — `audit:read` (global), chỉ Admin. Bộ lọc: `actorUserId`, `action` (enum mục 3.4), `targetType`, `targetId`, `from`, `to` (ISO 8601); sắp xếp `created_at` giảm dần; phân trang. DTO kèm `actor` tối giản `{id,email,displayName}` resolve bằng LEFT JOIN `users` (actor cũ có thể đã bị khóa nhưng tài khoản không bị xóa cứng).
- Module `admin` chỉ chứa endpoint đọc này ở Phase 2; `settings:manage` chưa có endpoint (không dựng route giả).

### 6.3 OpenAPI

Thêm tags `projects`, `users`, `audit`; sinh lại client bằng `pnpm openapi:generate` trong cùng increment, CI drift check là cổng cuối.

## 7. Increment 2E — Web

### 7.1 Patterns mới trong `apps/web/src/components/patterns/`

Chỉ dựng khi có màn hình Phase 2 dùng thật, đúng tinh thần defer ở `ui-foundation.md`:

- `data-table.tsx` trên `@tanstack/react-table` (thêm dependency): cột khai báo ở feature, trạng thái phân trang/sắp xếp do feature giữ trên URL; có hàng skeleton khi loading và slot rỗng/lỗi truyền vào.
- `filter-bar.tsx` + `search-input.tsx`: thanh lọc gồm ô tìm (debounce 300ms, nút xóa, aria-label) và các control lọc do feature truyền vào; state nằm trên URL search params.
- `pagination.tsx`: điều hướng trang từ `page/pageSize/total`, giữ nguyên các search param khác.
- `status-badge.tsx`: map trạng thái dự án (`active`/`archived`), tài khoản (`active`/`locked`) ra nhãn tiếng Việt + tone Badge; nhãn vai trò dùng lại `lib/auth/labels.ts` đã có.
- `confirm-dialog.tsx`: bọc AlertDialog cho hành động phá hủy/khó đảo ngược (lưu trữ/khôi phục dự án, khóa/mở tài khoản, gỡ thành viên, xóa link) với trạng thái pending và lỗi hiển thị trong dialog.
- `project-header.tsx`: mã + tên + `StatusBadge` + điều hướng tab (Tổng quan, Yêu cầu, Thành viên; Lịch chỉ khi trang Phase 4 truyền vào) + chọn chuyển dự án khi người dùng có từ 2 dự án (giữ nguyên tab hiện tại khi chuyển nếu tab tồn tại ở dự án mới). Header chỉ nhận dữ liệu đã lọc quyền từ trang chi tiết.

Sau khi form thật ổn định, rà soát primitive chỉ còn dùng trong UI Kit (`slider`, `toggle`, `progress` và các gói Radix tương ứng): xóa cùng phần gallery tương ứng trong cùng increment nếu không có màn hình nghiệp vụ nào dùng; primitive được dùng thật (`select`, `switch`, `checkbox`, `textarea`…) giữ nguyên.

### 7.2 Routes và features

```text
routes/_app/
  projects/
    index.tsx                 /projects — mọi tài khoản; chưa thuộc dự án nào thấy EmptyState hướng dẫn
    $projectId.tsx            layout: guard theo dự án + ProjectHeader + <Outlet/>
    $projectId/index.tsx      tab Tổng quan (thông tin, link, quản lý dự án)
    $projectId/requests.tsx   tab Yêu cầu — Phase 2 chỉ EmptyState "mở ở giai đoạn sau", Phase 3 thay file này
    $projectId/team.tsx       tab Thành viên
  members.tsx                 /members — danh bạ tối giản
  admin.tsx                   layout Quản trị (guard user:manage | audit:read)
  admin/index.tsx             chuyển hướng → /admin/users
  admin/users.tsx             quản trị tài khoản (chỉ Admin)
  admin/audit.tsx             nhật ký kiểm toán (chỉ Admin)
```

- `features/projects/`: `api.ts` (dùng generated client + helper lỗi chung), `project-list-page`, `project-detail-page` (layout), `project-overview-tab`, `project-team-tab`, dialog tạo/sửa dự án, dialog thêm thành viên, form link. Export qua `index.ts` đúng các page mức route.
- `features/members/`: trang danh bạ đọc-only; Admin bấm một hàng thì điều hướng sang `/admin/users` kèm `search` theo email sẵn (không nhân bản dialog quản trị vào feature này).
- `features/admin/`: `admin-users-page` (tìm/lọc, tạo tài khoản, sửa tên/role, khóa/mở có xác nhận, huy hiệu "Bạn" ở hàng hiện tại) và `audit-page` (lọc actor theo select tìm từ API users, action theo registry, khoảng thời gian; xem metadata bằng dialog `<pre>`).

### 7.3 Guard theo dự án

Mở rộng `RouteStaticData.capability` thành dạng có phạm vi dự án (`{ anyOf, projectParam: 'projectId' }`) và `guardProtectedRoute` nhận `params` của từng match:

- Actor `admin`/`qa`: qua nếu `me.permissions` chứa một capability trong `anyOf` (quyền toàn cục).
- Actor còn lại: tra `me.projects` theo `projectId` của URL; qua nếu `permissions` của dự án đó chứa một capability trong `anyOf`.
- Không qua → `/forbidden` như guard hiện tại. Trang chi tiết vẫn xử lý 404 từ API (trường hợp `qa`/Admin vào dự án, hoặc quyền thay đổi giữa lúc tải `/me` và tải trang) bằng `ErrorState` trung tính không khẳng định tồn tại.

Các route dự án dùng guard theo dự án cho `project:read`; nút thao tác trong trang hiện theo `permissions` của dự án trong `/me` (thêm/sửa/khóa/gỡ chỉ khi có `project:member:manage`, sửa link chỉ khi có `project:link:manage`, tạo dự án chỉ khi có `project:create` toàn cục) và bị vô hiệu hóa khi dự án `archived`. Ẩn nút chỉ là trải nghiệm — API kiểm lại toàn bộ.

Menu: `/projects` và `/members` hiện cho mọi tài khoản đã đăng nhập (không khai capability cho trang dự án để người chưa thuộc dự án vẫn vào được trạng thái hướng dẫn); `/admin` hiện khi có `user:manage`. Route chứa `$` không bao giờ vào menu (mục 2.3).

### 7.4 Form, URL state, query

- Form dùng React Hook Form + Zod với chính schema từ `@aether/contracts` (qua `@hookform/resolvers/zod`) và `FormField` hiện có; lỗi nghiệp vụ hiển thị message từ envelope (đã là tiếng Việt phía server).
- Danh sách dùng URL search params đã kiểu hóa (`validateSearch` bằng chính các schema list/filter trong contracts, parse fail thì về mặc định): `page`, `pageSize`, `search`, bộ lọc riêng (`includeArchived`, `status`, `role`, `action`, `from`, `to`…).
- Query keys theo miền: `['projects', ...]`, `['project', id, 'links'|'members']`, `['admin', 'users', ...]`, `['admin', 'audit', ...]`, `['members', ...]`. Mutation thành công invalidate các key liên quan và `sessionQueryKey`; thông báo thành công bằng toast tiếng Việt.

### 7.5 Seed và kiểm tra thủ công

- `seedDevDatabase` mở rộng idempotent: tạo thêm một dự án mẫu (tên/mã cố định ở môi trường dev) với tài khoản seed `member@` làm `manager`, để kiểm tra UI quản lý dự án không cần thao tác tay bằng dev-login. Seed vẫn bị chặn ngoài local/test như hiện tại.
- Checklist thủ công ghi vào PR/ghi chú UAT cho các luồng: Admin tạo tài khoản → tạo dự án → thêm quản lý → quản lý thêm thành viên + cấp `schedule:read` → thành viên thấy dự án; khóa tài khoản đang đăng nhập; gỡ thành viên; ở 360/768/1440px.

## 8. Ma trận kiểm thử và ánh xạ acceptance

| Kiểm thử | Loại | Ánh xạ |
|---|---|---|
| Sinh mã dự án (dấu, trùng, hậu tố) | Unit `packages/domain` | D1 |
| Capability contracts ↔ access đồng bộ | Unit (không DB) | 3.5 |
| Profile dự án: tạo/sửa/archive/restore, revision conflict, archived chặn ghi | API integration | P2-03, S-06/S-07 (link) |
| Link CRUD + xóa mềm + URL phi http(s) bị từ chối ở contract | API integration | P2-04, S-06, S-07 |
| Thành viên: thêm bằng email (không tồn tại/khóa/trùng/kích hoạt lại), đổi role, gỡ + mất grant, cấp/thu hồi `schedule:read` | API integration | P2-05, P2-06, S-08, S-16 |
| Chặn gỡ/hạ quản lý cuối + **đồng thời** hai request gỡ hai quản lý khác nhau | API integration | S-10 |
| Provision trùng email/sai domain, Admin cuối bị hạ quyền/khóa + **đồng thời** hai Admin tự hạ lẫn nhau, khóa thu hồi phiên (đăng nhập dev → khóa → request sau 401), mở khóa đăng nhập lại | API integration | P2-01, P2-02, S-15, S-17 |
| Danh bạ chỉ tài khoản active; member thường gọi `/admin/users` → 403 (S-17), quản lý dự án gọi API dự án khác → 404 (S-03) | API integration | P2-08, S-03, S-17 |
| `/me` chứa dự án có mã/trạng thái/grant đúng theo membership | API integration | S-08, S-16 |
| Audit: lọc theo actor/action/target/thời gian, phân trang, không rò token trong metadata | API integration | P2-07 |
| Headers bảo mật + SPA fallback sau khi tách `server.ts` | Test cũ + test mới ở `server.test.ts` | Increment 0 |
| Guard dự án (manager đúng dự án qua, member dự án khác/`viewer` cố thao tác bị ẩn nút + API 404/403) | Router test + component test nhẹ | P2-08 |
| Form tạo dự án/thành viên/user: validate bằng contracts, mã tự điền, map mã lỗi | Component test nhẹ | P2-01..P2-06 |

Không Playwright/E2E browser, không snapshot tràn lan, không coverage gate toàn repo — đúng chủ trương test nhẹ đã chốt.

## 9. Sửa đổi tài liệu đi kèm trong từng increment

- SAD: sở hữu bảng members/grants chuyển về module `projects` (D6); web được import `@aether/domain`; security headers thuộc tầng khởi tạo server.
- README docs: thêm dòng cho tài liệu này. Domain-map: ghi rõ layout `/admin` và tab Lịch chỉ xuất hiện từ Phase 4.
- CHANGELOG: một mục cho Increment 0 và một mục cho Phase 2 khi đạt exit gate.
- Roadmap: đánh dấu Phase 2 khi exit gate đạt bằng CI xanh + checklist thủ công đã ghi nhận.

## 10. Definition of Done cho Phase 2

- Toàn bộ bảng kiểm thử mục 8 xanh ở CI (MySQL thật), `pnpm check`/`pnpm build` xanh, OpenAPI drift sạch.
- Checklist UI thủ công 360/768/1440 cho các luồng chính đã chạy và ghi nhận kết quả.
- Không còn seam cũ sống song song (loader rỗng đã xóa, import sâu vào feature đã xóa, primitive không dùng thật đã xóa hoặc có lý do giữ lại đã ghi).
- Tài liệu ở mục 9 cập nhật cùng increment tương ứng; phần chưa kiểm chứng được nêu rõ, không tuyên bố đã test khi chưa chạy.
