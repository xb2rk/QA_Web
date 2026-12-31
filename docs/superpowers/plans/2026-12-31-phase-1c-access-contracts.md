# Phase 1C — Access Engine, `/me`, Contracts & Generated Client

**Goal:** Có access engine thuần với ma trận quyền được test, `/api/v1/me` trả quyền hiệu lực, contract Zod dùng chung, OpenAPI sinh tự động và client web không lệch contract.

**Architecture:** `packages/access` sở hữu capability registry, role bundle, grant và `can()`. `packages/contracts` sở hữu Zod schema/DTO/mã lỗi dùng chung. `apps/api` dùng contract làm validation + OpenAPI qua `fastify-type-provider-zod`/`@fastify/swagger`; module `access` phục vụ `/me`. `apps/web` dùng client sinh từ OpenAPI bằng `openapi-typescript` + `openapi-fetch`.

**Spec:** `docs/product/access-matrix.md`, `docs/specs/auth-and-sessions.md`, `docs/specs/phase-1-technical-plan.md`

## Global Constraints

- `packages/access` thuần, không DB/HTTP/thời gian; `contracts` không phụ thuộc package nội bộ.
- Không viết điều kiện vai trò trực tiếp trong route/service; mọi kiểm tra qua `can()`/role bundle.
- `/me` là nguồn quyền cho UI; API vẫn kiểm tra lại theo target.
- OpenAPI chỉ bật khi `OPENAPI_ENABLED=true` và `APP_ENV !== production`; production trả 404.
- Client web sinh lại được và CI fail nếu lệch contract.

## Tasks

### Task 1: Access engine (unit test trước)

- [x] Test role × capability × scope, grant `schedule:read`, điều kiện own/submitted của thành viên.
- [x] Implement `CAPABILITIES`, role bundle, `can()`, `getActorCapabilities()`, `getProjectCapabilities()`.

### Task 2: Contracts & API conventions

- [x] Zod schema cho user, `/me`, project access, auth query, dev login, health, error envelope, mã lỗi/thông điệp.
- [x] Chuyển `AppError` sang mã lỗi contract; route dùng contract validate bằng `fastify-type-provider-zod`.
- [x] Test envelope chuẩn + `x-request-id` cho 400/401/403/404.

### Task 3: `/me` và module access

- [x] `AccessService.getMe` ghép vai trò hệ thống + project role/grant (loader mặc định rỗng tới Phase 2).
- [x] Route `/api/v1/me` trả `user`, `permissions`, `projects`; test integration admin/qa/member + service với membership giả.

### Task 4: OpenAPI + generated client

- [x] `@fastify/swagger` + `fastify-type-provider-zod`; `GET /api/v1/openapi.json` chỉ ngoài production; servers `/api/v1`.
- [x] CLI `openapi:export` + root `pnpm openapi:generate`; sinh `apps/web/src/lib/api/{openapi.json,generated.ts}`.
- [x] Wrapper `openapi-fetch` dùng `VITE_API_BASE_URL`; CI kiểm tra client không lệch; test OpenAPI so với bản commit.

### Task 5: Verify

- [x] `pnpm check`, `pnpm build`; smoke API `/me` và `/api/v1/openapi.json`.
