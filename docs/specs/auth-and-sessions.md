# Đặc tả xác thực và phiên

- **Phiên bản:** 1.0
- **Trạng thái:** Chốt cho Phase 1B
- **Liên quan:** [SAD](../architecture/sad.md), [Ma trận quyền](../product/access-matrix.md), [Kế hoạch kỹ thuật Phase 1](phase-1-technical-plan.md)

## 1. Mục tiêu

- Người dùng được Admin provision trước đăng nhập bằng Google Workspace của công ty.
- API là bên duy nhất nói chuyện với Google OIDC; trình duyệt không giữ access token, refresh token hay ID token.
- Phiên dùng cookie opaque `HttpOnly`; reload không mất phiên; đăng xuất hoặc khóa tài khoản có hiệu lực ngay ở request kế tiếp.
- Môi trường local/test có đường đăng nhập giả lập, nhưng production không có đường nào vượt qua Google.

## 2. Cấu hình

Các biến dưới đây thuộc `packages/config`, được validate khi API khởi động. Thiếu hoặc sai thì API dừng, không tự dùng giá trị mặc định nguy hiểm.

| Biến | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|
| `APP_ENV` | Có | `development` | `development`, `test`, `production` |
| `PUBLIC_APP_URL` | Có | — | Origin của web/API sau proxy, ví dụ `http://localhost:3000` |
| `ALLOWED_ORIGINS` | Không | `[]` | Danh sách origin bổ sung (phân cách dấu phẩy) được chấp nhận cho request ghi; production từng mục bắt buộc HTTPS |
| `PORT` | Không | `3001` | Cổng API local |
| `DATABASE_URL` | Có | — | MySQL 8.4, ví dụ `mysql://aether:aether@127.0.0.1:3306/aether` |
| `GOOGLE_CLIENT_ID` | Production | — | Bắt buộc ở production; local có thể để trống nếu chỉ dùng dev login |
| `GOOGLE_CLIENT_SECRET` | Production | — | Không bao giờ gửi xuống trình duyệt |
| `GOOGLE_REDIRECT_URI` | Không | `${PUBLIC_APP_URL}/api/v1/auth/google/callback` | Phải trùng tuyệt đối với Google Console |
| `ALLOWED_EMAIL_DOMAIN` | Không | `garena.vn` | So khớp không phân biệt hoa thường |
| `SESSION_TTL_HOURS` | Không | `168` | Thời hạn tuyệt đối của phiên, 1–720 giờ |
| `AUTH_COOKIE_SECURE` | Không | `false` | Production bắt buộc `true`; local HTTP đặt `false` |
| `DEV_AUTH_ENABLED` | Không | `false` | Chỉ có tác dụng khi `APP_ENV !== production` và debug bật |
| `DEBUG_TOOLS_ENABLED` | Không | `false` | Production bắt buộc `false` |
| `OPENAPI_ENABLED` | Không | `false` | Production bắt buộc `false` |

Quy tắc validate bổ sung:

- `APP_ENV=production`: `AUTH_COOKIE_SECURE=true`, `DEBUG_TOOLS_ENABLED=false`, `DEV_AUTH_ENABLED=false`, `OPENAPI_ENABLED=false`, và phải có đủ `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`.
- Chỉ có một trong hai biến Google client là lỗi cấu hình ở mọi môi trường.
- `PUBLIC_APP_URL` và `GOOGLE_REDIRECT_URI` phải là URL hợp lệ; production bắt buộc `https`.
- Không có secret nào được đặt trong biến `VITE_*`.

### Google Cloud

- OAuth client loại **Web application**, user type **Internal**.
- Authorized redirect URI local: `http://localhost:3000/api/v1/auth/google/callback`.
- Scopes: `openid`, `email`, `profile`.
- Không commit Client Secret; đưa vào `.env` local hoặc secret manager.

## 3. Dữ liệu

ID là UUID v4 do ứng dụng sinh. Thời gian lưu UTC.

### `users`

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | `char(36)` | PK |
| `email` | `varchar(255)` | Unique; luôn lưu chữ thường, trim |
| `display_name` | `varchar(120)` | Bắt buộc khi Admin tạo |
| `system_role` | `varchar(16)` | `admin`, `qa`, `member` |
| `status` | `varchar(16)` | `active`, `locked` |
| `created_at`, `updated_at` | `datetime(3)` | Bắt buộc |
| `last_login_at` | `datetime(3)` | Nullable |

### `user_identities`

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | `char(36)` | PK |
| `user_id` | `char(36)` | FK `users.id` |
| `provider` | `varchar(16)` | `google` |
| `issuer` | `varchar(255)` | Giá trị `iss` đã xác thực |
| `subject` | `varchar(255)` | Giá trị `sub` |
| `email_at_link` | `varchar(255)` | Email tại thời điểm liên kết |
| `created_at` | `datetime(3)` | Bắt buộc |

Unique: `(provider, issuer, subject)` và `(user_id, provider)`.

### `sessions`

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | `char(36)` | PK |
| `user_id` | `char(36)` | FK `users.id` |
| `token_hash` | `char(64)` | SHA-256 hex của token; unique |
| `created_at`, `expires_at` | `datetime(3)` | Bắt buộc |
| `revoked_at` | `datetime(3)` | Nullable |
| `last_seen_at` | `datetime(3)` | Nullable; cập nhật tối đa mỗi 5 phút |
| `user_agent` | `varchar(512)` | Nullable; cắt ngắn trước khi lưu |

Token phiên là 32 byte ngẫu nhiên mã hoá base64url; DB chỉ giữ hash. Không lưu token thô.

### `auth_transactions`

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | `char(36)` | PK |
| `state_hash` | `char(64)` | Unique |
| `nonce` | `varchar(128)` | Giá trị nonce gửi Google |
| `code_verifier` | `varchar(128)` | PKCE verifier; chỉ sống ≤ 10 phút |
| `return_to` | `varchar(512)` | Mặc định `/` |
| `created_at`, `expires_at` | `datetime(3)` | Bắt buộc |
| `consumed_at` | `datetime(3)` | Nullable; dùng một lần |

Dòng hết hạn được dọn cơ hội (opportunistic) khi tạo giao dịch mới. Không ghi log `state`, `nonce`, `code_verifier`, `code` hay token.

## 4. Luồng đăng nhập

### 4.1. Bắt đầu

`GET /api/v1/auth/google/start?returnTo=/...`

1. Sinh `state`, `nonce`, PKCE `code_verifier` + `code_challenge` (S256).
2. Chuẩn hoá `returnTo`: chỉ nhận đường dẫn tương đối bắt đầu bằng `/`, không bắt đầu bằng `//`, không chứa scheme; sai thì dùng `/`.
3. Lưu `auth_transactions` với `state_hash`, TTL 10 phút.
4. Đặt cookie `qa_oidc_state` chứa `state` thô: `HttpOnly`, `SameSite=Lax`, `Path=/api/v1/auth`, `Max-Age=600`, `Secure` theo cấu hình.
5. Trả `302` tới Google authorization endpoint với `response_type=code`, `client_id`, `redirect_uri`, `scope`, `state`, `nonce`, `code_challenge`, `code_challenge_method=S256`, `prompt=select_account`.

### 4.2. Callback

`GET /api/v1/auth/google/callback?code=...&state=...`

1. So cookie `qa_oidc_state` với query `state`; thiếu/lệch thì dừng với `AUTH_STATE_INVALID`.
2. Tìm và tiêu thụ transaction theo `state_hash` bằng câu lệnh nguyên tử: `consumed_at IS NULL` và `expires_at > now`. Nếu không có dòng nào bị cập nhật thì dừng với `AUTH_STATE_INVALID`.
3. Đổi `code` tại token endpoint của Google (server-to-server) kèm `code_verifier` và client secret.
4. Xác thực ID token bằng `openid-client`: chữ ký, `iss`, `aud`, `exp`, `nonce`, `sub`.
5. Yêu cầu `email_verified === true`; email phải thuộc `ALLOWED_EMAIL_DOMAIN`; nếu không, dừng với `AUTH_EMAIL_NOT_VERIFIED` hoặc `AUTH_EMAIL_DOMAIN_NOT_ALLOWED`.
6. Tìm `user_identities` theo `(google, iss, sub)`:
   - Có: tải user; nếu `locked` dừng với `AUTH_ACCOUNT_LOCKED`.
   - Chưa có: tìm `users` theo email chữ thường. Không có thì dừng với `AUTH_ACCOUNT_NOT_PROVISIONED` và **không tạo tài khoản**. Nếu user đã có identity Google khác thì dừng với `AUTH_IDENTITY_MISMATCH`. Nếu `locked` dừng với `AUTH_ACCOUNT_LOCKED`. Nếu hợp lệ thì tạo `user_identities`.
7. Tạo session mới, cập nhật `last_login_at`, ghi audit `auth.login_succeeded`, xoá cookie `qa_oidc_state`, đặt cookie phiên và trả `302` tới `return_to` (mặc định `/`).
8. Mọi lỗi trong quá trình trên trả `302` tới `/login?error=<CODE>`; không trả stack trace hay chi tiết IdP.

Giao dịch đăng nhập thất bại ghi audit `auth.login_failed` với `reasonCode` nhưng không ghi token/code.

### 4.3. Cookie phiên

- Tên: `qa_session`.
- Thuộc tính: `HttpOnly; SameSite=Lax; Path=/`; `Secure` khi `AUTH_COOKIE_SECURE=true`; **không** đặt `Domain`.
- `Max-Age` bằng `SESSION_TTL_HOURS × 3600` giây.
- Thời hạn tuyệt đối, không trượt theo hoạt động, không xoay token trong MVP.
- Đăng xuất: `POST /api/v1/auth/logout` đánh dấu `revoked_at` và xoá cookie. Idempotent: không có phiên hợp lệ vẫn trả `204`.
- API trả `401` khi cookie thiếu, hết hạn hoặc đã thu hồi (`AUTH_REQUIRED`); tài khoản bị khóa trả `401` `AUTH_ACCOUNT_LOCKED`. Tài khoản bị khóa phải bị thu hồi toàn bộ session trong cùng transaction với thao tác khóa.

### 4.4. Kiểm tra request và CSRF

- Mọi request xác thực đọc lại `users.status`; không cache trạng thái tài khoản.
- Các request ghi (`POST`, `PATCH`, `PUT`, `DELETE`) phải có header `Origin` đúng bằng origin của `PUBLIC_APP_URL` hoặc nằm trong `ALLOWED_ORIGINS`; thiếu/sai trả `403` `AUTH_ORIGIN_INVALID`. Ngoài production, origin thuộc loopback/mạng riêng (localhost, `10/8`, `172.16/12`, `192.168/16`, `100.64/10`, `::1`) có cùng giao thức và cổng với `PUBLIC_APP_URL` cũng được chấp nhận để test trên điện thoại qua LAN (`vite --host`) hoặc Tailscale; production không áp dụng ngoại lệ này. Lưu ý đăng nhập Google vẫn quay về `PUBLIC_APP_URL` nên trên điện thoại qua LAN dùng dev login.
- Callback OIDC là `GET` top-level từ Google nên không áp dụng kiểm tra `Origin`; được bảo vệ bằng `state` + cookie `qa_oidc_state` + PKCE + nonce.
- Email thuộc miền cho phép, đã xác minh nhưng chưa provision: callback tạo/cập nhật hàng `access_requests` ở trạng thái `pending` (mỗi email một hàng, tăng `request_count` khi gửi lại) rồi chuyển về `/login?error=ACCESS_REQUEST_PENDING`. Yêu cầu bị từ chối trong vòng 7 ngày trả `ACCESS_REQUEST_REJECTED`; sau 7 ngày cho gửi lại (chuyển về `pending`). Admin duyệt/từ chối qua `/admin/access-requests` (increment 2I); duyệt sẽ provision tài khoản trong cùng transaction với audit.
- Giới hạn tần suất: `GET /auth/google/start`, callback và dev login tối đa 30 request/5 phút/IP; vượt trả `429` `RATE_LIMITED`.
- Không có CSRF token riêng trong MVP.

## 5. Endpoint Phase 1B

| Method + path | Xác thực | Kết quả |
|---|---|---|
| `GET /api/v1/auth/google/start` | Không | `302` tới Google; đặt cookie state |
| `GET /api/v1/auth/google/callback` | State + PKCE | `302` về app và đặt cookie phiên, hoặc `302` về `/login?error=CODE` |
| `POST /api/v1/auth/logout` | Cookie (nếu có) | `204`; thu hồi phiên và xoá cookie |
| `GET /api/v1/me` | Cookie | `200` user + quyền hiệu lực + danh sách dự án theo quyền (Phase 1C, xem mục 5.1) |
| `POST /api/v1/debug/auth/login` | Chỉ dev/test | `200` + cookie phiên; ngoài điều kiện debug trả `404` |

`POST /api/v1/debug/auth/login` nhận `{ "email": "..." }`, chỉ đăng nhập được user đã provision và đang `active`, và chỉ được đăng ký khi `APP_ENV !== "production"` đồng thời `DEV_AUTH_ENABLED=true` và `DEBUG_TOOLS_ENABLED=true`.

Endpoint quản trị yêu cầu truy cập (2I): `GET /api/v1/admin/access-requests` (lọc `status`), `POST /api/v1/admin/access-requests/:requestId/approve` (`{systemRole?}`, mặc định `member`), `POST /api/v1/admin/access-requests/:requestId/reject` (`{reason?}`) — chỉ Admin (`user:manage`); yêu cầu đã xử lý trả `409 ACCESS_REQUEST_NOT_PENDING`.

### 5.1. Payload `/api/v1/me`

```json
{
  "user": {
    "id": "uuid",
    "email": "qa@garena.vn",
    "displayName": "QA Aether",
    "systemRole": "qa",
    "status": "active"
  },
  "permissions": ["project:read", "request:read", "request:accept", "schedule:read"],
  "projects": [
    {
      "id": "uuid",
      "name": "Dự án A",
      "role": "viewer",
      "grants": ["schedule:read"],
      "permissions": ["project:read", "request:read", "schedule:read", "member:read"]
    }
  ]
}
```

- `permissions` là danh sách capability hiệu lực của tài khoản (hợp của vai trò hệ thống, vai trò dự án và grant), dùng cho menu/route; không phải quyết định cuối cùng theo từng bản ghi.
- `projects` là các dự án người dùng tham gia theo membership, kèm quyền hiệu lực trên từng dự án. Ở Phase 1C chưa có bảng dự án/membership nên trả `[]`; Phase 2 nạp từ `project_members`/`project_member_grants`.
- Mọi kiểm tra theo bản ghi/phạm vi dùng `can(actor, capability, target)` trong `packages/access`; API không tự suy diễn từ tên vai trò.

## 6. Mã lỗi ổn định

| Mã | HTTP | Ý nghĩa |
|---|---|---|
| `AUTH_REQUIRED` | 401 | Chưa đăng nhập, phiên hết hạn hoặc đã thu hồi |
| `AUTH_ACCOUNT_LOCKED` | 401 | Tài khoản bị khóa |
| `AUTH_ACCOUNT_NOT_PROVISIONED` | 403/redirect | Email chưa được Admin tạo trước |
| `AUTH_EMAIL_NOT_VERIFIED` | 403/redirect | Google không xác minh email |
| `AUTH_EMAIL_DOMAIN_NOT_ALLOWED` | 403/redirect | Email ngoài domain cho phép |
| `AUTH_IDENTITY_MISMATCH` | 403/redirect | Tài khoản đã liên kết Google identity khác |
| `AUTH_STATE_INVALID` | 400/redirect | State/cookie sai, transaction hết hạn hoặc đã dùng |
| `AUTH_CALLBACK_FAILED` | 502/redirect | Lỗi trao đổi token hoặc xác thực ID token |
| `AUTH_ORIGIN_INVALID` | 403 | Request ghi thiếu/sai Origin |
| `RATE_LIMITED` | 429 | Vượt giới hạn tần suất |
| `VALIDATION_ERROR` | 400 | Dữ liệu vào sai schema |

Các lỗi trong callback Google là redirect về `/login?error=CODE`; lỗi tại API JSON dùng envelope chuẩn trong SAD.

## 7. Provision và bootstrap Admin

- Admin tạo tài khoản trước theo email công ty; tài khoản mới mặc định `member`, `active`.
- CLI bootstrap chạy sau khi migrate:

```bash
pnpm --filter @aether/api admin:create -- \
  --email admin@garena.vn \
  --name "Quản trị Aether" \
  --role admin
```

- CLI validate email thuộc domain cho phép, chuẩn hoá chữ thường, từ chối email đã tồn tại thay vì ghi đè, và không in secret.
- `db:seed` local có thể tạo tài khoản mẫu đã provision để dùng dev login; seed không bao giờ chạy ở production.
- Production không có luồng tự đăng ký hay yêu cầu truy cập.

## 8. Kiểm thử tối thiểu

- Unit test `packages/config`: cấu hình hợp lệ; production thiếu Google secret; production bật debug/dev auth; production tắt cookie Secure; chỉ có một trong hai biến Google.
- Unit test chuẩn hoá email, `returnTo` an toàn, hash/so khớp session.
- API integration với MySQL thật/IdP giả:
  1. User đã provision đăng nhập thành công, nhận cookie `HttpOnly`; reload `/me` vẫn đăng nhập.
  2. Email chưa provision bị từ chối và không tạo user.
  3. State sai, state hết hạn hoặc dùng lại bị từ chối.
  4. Đăng xuất thu hồi phiên; request sau trả `401`.
  5. Khóa tài khoản thu hồi phiên; request kế tiếp trả `401`.
  6. Request ghi sai `Origin` trả `403`.
  7. Dev login trả `404` khi tắt cờ hoặc ở production.

Không cần Playwright; UI đăng nhập kiểm tra thủ công theo checklist.

## 9. Tiêu chí chấp nhận

- [ ] Đăng nhập Google thật hoặc dev login tạo được phiên; reload giữ phiên.
- [ ] Cookie đúng thuộc tính; không có token nào trong localStorage/sessionStorage.
- [ ] Email lạ không tạo tài khoản; tài khoản khóa không đăng nhập được.
- [ ] Đăng xuất và khóa tài khoản có hiệu lực ngay ở request kế tiếp.
- [ ] Production không có dev login; cấu hình nguy hiểm bị từ chối khi khởi động.
- [ ] Bootstrap Admin chạy được từ DB trống sau migrate.
