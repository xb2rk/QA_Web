# AGENTS.md — Luật làm việc trong Aether

Đọc tài liệu liên quan trước khi sửa code. Tài liệu trong `docs/` là đặc tả đã chốt; khi code và tài liệu lệch nhau, dừng lại để cập nhật một trong hai, không mặc định bên nào đúng.

## Bản đồ repo

- `apps/web` — React 19 + Vite SPA. Chỉ hiển thị và gọi API; không chứa logic nghiệp vụ.
- `apps/api` — Fastify 5 modular monolith: `src/modules/<domain>/{routes,service,queries,index}.ts`.
- `packages/contracts` — Zod schema, DTO, mã lỗi dùng chung FE/BE. Hợp đồng duy nhất.
- `packages/domain` — quy tắc thuần (request, qa-session, server-queue); không DB/HTTP/thời gian hệ thống.
- `packages/access` — capability, role bundle, `can()`; thuần, không truy vấn DB.
- `packages/config` — schema env và loader.
- `packages/db` — Drizzle schema, migration, query helper; không chứa policy nghiệp vụ.
- `docs/` — SAD, đặc tả, ADR, roadmap, kế hoạch.
- `scripts/` — kiểm tra boundary và script vận hành repo.

Không tạo `packages/shared`, `utils`, `common`.

## Luật cứng

1. **Contract trước.** Thêm/sửa endpoint: cập nhật `packages/contracts` trước; route và form validate bằng chính schema đó.
2. **Không SQL ngoài repository/query của module.** Route/service không chứa SQL; mọi truy vấn danh sách phải lọc phạm vi trước khi đếm/phân trang.
3. **Không sửa migration đã áp dụng.** Đổi schema thì tạo migration mới, đánh số liền tiếp.
4. **Không tự chế control.** Page dùng component shadcn/Radix trong `apps/web/src/components/ui` và pattern trong `components/patterns`; không viết `<button>`/`<input>` thô trong page.
5. **Không import xuyên feature/module.** Chỉ import qua `index.ts` công khai; không deep import `@aether/<pkg>/src/...`. `pnpm boundaries` phải xanh.
6. **Quyền một nguồn.** Không viết `role === 'admin' || role === 'qa'` trong route/service/component; dùng policy `packages/access` và `/me` cho UI.
7. **Không secret trong web/log.** `.env` thật bị git bỏ qua; không đặt secret trong `VITE_*`; không log cookie, token, nội dung tệp.
8. **Không thêm `any`, không bỏ qua typecheck.** TypeScript strict toàn repo.
9. **Debug ngoài production.** Production phải trả 404 cho `/debug` và `/api/v1/debug/*`; không thêm đường vòng.
10. **Test nhẹ, đúng chỗ.** Vitest cho logic/config/access; API integration với MySQL thật cho auth/quyền/đồng thời. Không Playwright/E2E browser, không axe tự động, không snapshot tràn lan. UI kiểm tra thủ công theo checklist 360/768/1440 px.

## Lệnh

```bash
pnpm install
pnpm dev          # web 3000 + api 3001
pnpm check        # format:check, lint, boundaries, typecheck, test
pnpm build
pnpm format
```

Chỉ chạy một lệnh dev mỗi lần. Không chạy thêm watcher API trùng cổng.

## Trước khi báo xong

- Chạy `pnpm check` và `pnpm build` (khi có thay đổi code).
- Cập nhật tài liệu/CHANGELOG nếu thay đổi hành vi, quyền, route, dữ liệu hoặc quyết định kiến trúc.
- Nêu rõ phần đã kiểm chứng và phần chưa kiểm chứng; không tuyên bố đã test nếu chưa chạy.

## Tài liệu cần đọc theo việc

| Việc                       | Đọc                                                         |
| -------------------------- | ----------------------------------------------------------- |
| Kiến trúc, package, module | `docs/architecture/sad.md`, `docs/adr/README.md`            |
| Quyền, vai trò, phạm vi    | `docs/product/access-matrix.md`                             |
| Route, màn hình, Home      | `docs/product/domain-map.md`, `docs/specs/ui-foundation.md` |
| Yêu cầu QA, lịch QA        | `docs/specs/requests-and-qa-schedule.md`                    |
| Hàng đợi Server            | `docs/specs/server-queue.md`                                |
| Auth, session, OIDC        | `docs/specs/auth-and-sessions.md`                           |
| Phase 1, tooling, CI       | `docs/specs/phase-1-technical-plan.md`                      |
| Thứ tự làm, tiêu chí xong  | `docs/roadmap.md`                                           |
