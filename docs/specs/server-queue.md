# Đặc tả Hàng đợi Server v1.0

- **Phiên bản:** 1.0
- **Phạm vi:** MVP QA Web V2
- **Liên quan:** [Yêu cầu & lịch QA](requests-and-qa-schedule.md), [Ma trận quyền](../product/access-matrix.md)

## 1. Mục tiêu và giới hạn

Hàng đợi Server là nguồn sự thật duy nhất cho lịch chạy Server test:

- Tự xếp mỗi lượt vào một trong hai làn theo thứ tự ưu tiên.
- Tính khung giờ khả dụng, thời lượng và khoảng nghỉ.
- Cho QA xem trước và điều chỉnh thứ tự.
- Quản lý vòng đời lượt chạy và lưu bằng chứng.

Không thuộc phạm vi:

- Tự động thao tác GTOP/GMTool hoặc điều khiển trình duyệt.
- Thời gian chạy thực tế do công cụ bên ngoài thực hiện.
- Tự động hoàn tất lượt khi extension báo về (adapter làm sau MVP).
- Nhiều lượt cho một yêu cầu, retest, chia nhỏ yêu cầu.
- Tối ưu hóa bằng AI hoặc mô hình học máy.

MVP có **một yêu cầu Server = một lượt Server**. Muốn chạy nhiều lượt, tạo nhiều yêu cầu.

---

## 2. Chính sách v1

Mọi tham số nằm trong một đối tượng `ServerQueuePolicy` trong package domain và được kiểm thử. Không rải số trực tiếp trong route, service hay component.

| Tham số | Giá trị v1 |
|---|---|
| Múi giờ tính lịch | `Asia/Ho_Chi_Minh` |
| Lưu trữ thời gian | UTC |
| Cửa sổ chạy mỗi ngày | 09:00 đến 24:00 giờ địa phương |
| Số làn | 2 (làn 1, làn 2) |
| Tầm đặt lịch | Hôm nay đến hết ngày thứ hai kế tiếp (`D+0..D+2`) |
| `test` | 360 phút |
| `draft` | 30–360 phút, bước 30 phút |
| Khoảng nghỉ giữa hai lượt cùng làn | 15 phút |
| Bước thời gian của giờ bắt đầu tự động | 5 phút |
| Thứ tự mặc định | Yêu cầu mới và lượt đưa lại hàng đợi được thêm vào cuối |
| Thứ tự điều chỉnh | QA sắp xếp lại toàn bộ danh sách chờ |
| Ưu tiên theo dự án | Không có; thứ tự hàng đợi là nguồn ưu tiên duy nhất |

### Giải thích các lựa chọn

- Một lượt không vượt quá 24:00 giờ địa phương. `test` 360 phút chỉ khởi động được muộn nhất lúc 18:00.
- Thời gian lưu UTC; mọi phép tính lịch dùng múi giờ Việt Nam.
- `Asia/Ho_Chi_Minh` không có giờ mùa hè, nhưng vẫn dùng thư viện hiểu múi giờ thay vì tự cộng 7 giờ.
- Không có “ưu tiên dự án” ở tầng lịch. Nếu cần ưu tiên, QA đưa lượt lên trước trong thứ tự hàng đợi; nhờ vậy hành vi luôn nhìn thấy và kiểm thử được.
- `D+0..D+2` tính tại thời điểm xếp lại, không phải thời điểm yêu cầu được tạo.

### Thay đổi chính sách

Chính sách v1 chưa có giao diện chỉnh sửa. Thay đổi phải:

1. Cập nhật tài liệu này.
2. Cập nhật `ServerQueuePolicy`.
3. Cập nhật và chạy lại bộ test chính sách.
4. Ghi lý do vào ADR và changelog.

---

## 3. Mô hình dữ liệu

### 3.1. `server_runs`

| Trường | Ý nghĩa |
|---|---|
| `id` | UUID |
| `requestId` | Một yêu cầu loại `server`; duy nhất trong MVP |
| `projectId` | Dự án của yêu cầu |
| `mode`, `durationMinutes` | Bản sao cố định từ yêu cầu khi tiếp nhận |
| `status` | `queued \| scheduled \| in_progress \| blocked \| completed \| cancelled` |
| `queuePosition` | Số nguyên dương khi còn chờ/xếp lịch; `NULL` khi `in_progress`, `blocked`, `completed`, `cancelled` |
| `plannedLane` | `1 \| 2 \| NULL` |
| `plannedStartAt`, `plannedEndAt` | UTC; có khi `scheduled` hoặc `in_progress` |
| `actualStartAt` | UTC; có khi `in_progress`, `blocked`, `completed` |
| `actualEndAt` | UTC; có khi `completed` |
| `blockedAt`, `blockedReason` | Có khi `blocked` |
| `revision` | Số nguyên dương; tăng mỗi lần đổi trạng thái/dữ liệu lượt |
| `createdAt`, `updatedAt` | UTC |

Các trường `planned*` bị xóa khi lượt rời hàng đợi để `blocked`, `completed`, `cancelled`. Lịch sử đầy đủ nằm ở sự kiện.

### 3.2. `server_queue_state`

Một dòng duy nhất cho workspace:

| Trường | Ý nghĩa |
|---|---|
| `version` | Số nguyên dương, tăng mỗi lần hàng đợi thay đổi |
| `updatedAt` | UTC |

Mọi thao tác làm đổi hàng đợi hoặc vị trí của một lượt phải khóa dòng này bằng `SELECT ... FOR UPDATE` trước khi tính toán. Đây là cơ chế tuần tự hóa duy nhất cho hàng đợi.

### 3.3. `server_run_events`

Sự kiện chỉ ghi thêm:

- `runId`, `requestId`, `fromStatus`, `toStatus`, `action`;
- `actorId` (hoặc hệ thống), `reason`, `occurredAt`;
- snapshot rút gọn: làn, giờ dự kiến trước/sau nếu có.

Không ghi token, cookie, nội dung bằng chứng hoặc dữ liệu từ GTOP.

### 3.4. `evidence_files`

| Trường | Ý nghĩa |
|---|---|
| `id` | UUID |
| `runId`, `requestId`, `projectId` | Liên kết |
| `storageKey` | Khóa nội bộ trong object storage; không trả ra ngoài |
| `filename` | Tên gốc đã làm sạch |
| `mimeType`, `sizeBytes`, `sha256` | Metadata đã kiểm tra |
| `uploadedBy`, `createdAt` | Người tải và thời điểm |

---

## 4. Trạng thái và hành động

### 4.1. Trạng thái lượt

```text
                  auto-place                 start
 [accept] ──► queued ───────────────► scheduled ───────► in_progress ──► completed
                ▲                        │                  │
                │                        │ cancel           │ block
                │                        ▼                  ▼
                └──── requeue ─────── blocked ◄────────────┘
                                         │
                                         │ cancel
                                         ▼
                                     cancelled
```

- `queued`: đã tiếp nhận, có `queuePosition`, chưa có chỗ trong tầm đặt lịch.
- `scheduled`: đã có làn và khung giờ dự kiến.
- `in_progress`: đang chạy; giữ làn; không di chuyển được.
- `blocked`: dừng giữa chừng, không giữ làn; cần QA đưa lại hàng đợi.
- `completed`, `cancelled`: trạng thái cuối.

Trạng thái yêu cầu tương ứng: `accepted` khi lượt ở `queued`, `scheduled`, `in_progress`, `blocked`; `completed` khi lượt `completed`; `cancelled` khi lượt `cancelled`.

### 4.2. Bảng chuyển trạng thái

| Hành động | Từ | Đến | Người thực hiện | Điều kiện chính | Hiệu ứng |
|---|---|---|---|---|---|
| Tiếp nhận yêu cầu | Yêu cầu `submitted` | Lượt mới `queued` | QA, Admin | Yêu cầu hợp lệ | Thêm vào cuối thứ tự; chạy scheduler |
| Tự xếp chỗ | `queued` | `scheduled` | Hệ thống | Tìm được chỗ | Ghi làn và khung giờ |
| Bắt đầu | `scheduled` | `in_progress` | QA, Admin | Đến giờ; là lượt đầu của làn; làn không có lượt đang chạy | Ghi `actualStartAt`; đặt lại `plannedStartAt = now`, `plannedEndAt = now + duration`; chạy lại scheduler |
| Tạm dừng / bị chặn | `in_progress` | `blocked` | QA, Admin | Lý do bắt buộc | Giải phóng làn; xóa vị trí/kế hoạch; chạy lại scheduler cho lượt khác |
| Đưa lại hàng đợi | `blocked` | `queued` | QA, Admin | — | Thêm vào cuối thứ tự; chạy scheduler |
| Hoàn tất | `in_progress` | `completed` | QA, Admin | — | `actualEndAt = now`; yêu cầu `completed`; chạy lại scheduler |
| Hủy lượt/yêu cầu | `queued`, `scheduled`, `blocked` | `cancelled` | QA, Admin hoặc người hủy yêu cầu theo quyền | Lý do bắt buộc | Yêu cầu `cancelled`; chạy lại scheduler |
| Đổi thứ tự | `queued`, `scheduled` | Không đổi | QA, Admin | Xem trước rồi xác nhận | Ghi thứ tự mới; chạy scheduler |

Không cho phép hủy trực tiếp lượt `in_progress`. phải hoàn tất hoặc tạm dừng trước.

### 4.3. Quy tắc revision

- Thao tác trên lượt gửi `expectedRevision`; lệch trả `409 SERVER_RUN_REVISION_CONFLICT`.
- Đổi thứ tự hàng đợi dùng `queueVersion`, không dùng revision từng lượt.
- Mọi hành động hợp lệ tăng `revision` của lượt bị tác động trực tiếp.
- Hành động làm thay đổi lịch của lượt khác không tăng revision của các lượt đó, nhưng tăng `queueVersion`.

### 4.4. Điều kiện bắt đầu

Lượt chỉ được bắt đầu khi đủ tất cả:

1. Trạng thái `scheduled`, có làn và giờ dự kiến.
2. `now >= plannedStartAt`.
3. Không có lượt `in_progress` nào khác trong cùng làn.
4. Lượt này là lượt có thứ tự đầu tiên trong số các lượt còn chờ của làn (so theo `plannedStartAt`, sau đó `queuePosition`).

Không bắt đầu sớm. Bắt đầu muộn hơn giờ dự kiến được phép nếu các điều kiện trên thỏa mãn; lượt được neo lại theo giờ bắt đầu thực tế và các lượt sau được tính lại.

---

## 5. Thuật toán xếp lịch

### 5.1. Đầu vào

- `now`: thời điểm UTC.
- `policy`: chính sách v1.
- `pending`: mọi lượt có trạng thái `queued` hoặc `scheduled`, sắp theo `queuePosition` tăng dần.
- `active`: mọi lượt `in_progress` có `plannedLane`, `plannedStartAt`, `plannedEndAt`, `actualStartAt`.

`queuePosition` là thứ tự ý định của QA. Kết quả `scheduled`/`queued` và khung giờ là kết quả tính toán, không phải đầu vào.

### 5.2. Kết quả

Với mỗi lượt trong `pending`:

- `scheduled` với `plannedLane`, `plannedStartAt`, `plannedEndAt`; hoặc
- `queued` không có làn/giờ.

Và danh sách `unplacedRunIds` gồm phần đuôi không xếp được.

### 5.3. Thuật toán

```text
horizonEnd = 00:00 ngày (ngày địa phương hiện tại + 3)
nowGrid    = làm tròn lên bội số 5 phút của now

laneAvailable[1] = now
laneAvailable[2] = now

for mỗi lượt active trên làn L:
    effectiveEnd = max(now, active.plannedEndAt)
    laneAvailable[L] = max(laneAvailable[L], effectiveEnd + 15 phút)

for i = 1..len(pending):
    run = pending[i]
    best = null

    for làn L in [1, 2]:
        t = laneAvailable[L]

        for mỗi ngày D từ ngày địa phương của t đến ngày cuối tầm đặt lịch:
            windowStart = 09:00 ngày D
            windowEnd   = 00:00 ngày D+1

            candidate = max(t, windowStart)
            if D là hôm nay:
                candidate = max(candidate, nowGrid)
            candidate = làm tròn lên bội số 5 phút

            if candidate + duration(run) <= windowEnd:
                best = min(best, (candidate, L))
                break

    if best tồn tại và best.start + duration(run) <= horizonEnd:
        gán làn, giờ cho run; laneAvailable[best.L] = best.end + 15 phút
    else:
        tất cả pending[i..cuối] trở thành queued, không có làn/giờ
        break
```

Quy tắc phá hòa: nếu hai làn có cùng giờ bắt đầu khả thi, chọn làn 1.

### 5.4. Vì sao không cho lượt sau chen lên

Nếu lượt `i` không xếp được vào tầm đặt lịch, mọi lượt sau nó cũng không được xếp. Nếu không có quy tắc này, một lượt `draft` ngắn có thể vượt một lượt `test` dài đang chờ, làm thứ tự hàng đợi mất ý nghĩa. QA muốn thay đổi thì đổi thứ tự.

### 5.5. Bất biến

Mọi kết quả và mọi thao tác phải giữ các bất biến:

| Mã | Bất biến |
|---|---|
| I1 | Hai lượt bất kỳ trong cùng làn không chồng giờ. |
| I2 | Giữa hai lượt liền nhau trong cùng làn có ít nhất 15 phút nghỉ. |
| I3 | Mọi khung giờ nằm trong cửa sổ 09:00–24:00 giờ địa phương. |
| I4 | Không xếp lượt vượt quá cuối ngày `D+2`. |
| I5 | Lượt `in_progress` giữ nguyên làn và không bị scheduler di chuyển. |
| I6 | Chỉ lượt `queued`/`scheduled` mới có `queuePosition` và mới được đổi thứ tự. |
| I7 | Với cùng `now`, chính sách, trạng thái và thứ tự, kết quả scheduler là duy nhất. |
| I8 | Thứ tự không bị đảo: một lượt không xếp được thì các lượt sau cũng không được xếp. |
| I9 | `queueVersion` chỉ tăng, không giảm. |
| I10 | Không có hai thao tác hàng đợi chạy đồng thời ghi đè kế hoạch của nhau. |
| I11 | Người chỉ có `schedule:read` không nhận được thông tin thứ tự/làn/vị trí hàng đợi. |
| I12 | Mọi thay đổi thứ tự hoặc vòng đời có sự kiện audit. |

### 5.6. Điểm neo của lượt đang chạy

- Khi bắt đầu, `plannedStartAt` được đặt lại bằng giờ bắt đầu thực tế; `plannedEndAt = actualStartAt + durationMinutes`.
- Trong lúc chạy, scheduler coi làn bị chiếm đến `max(now, plannedEndAt)`, rồi cộng thêm 15 phút.
- Nếu lượt chạy quá `plannedEndAt`, các lượt sau vẫn có thể được xếp dự kiến sau `now + 15 phút`, nhưng không lượt nào được bắt đầu khi làn còn `in_progress`.
- Khi lượt hoàn tất sớm hoặc muộn, scheduler dùng `actualEndAt = now` và tính lại toàn bộ phần còn chờ.

### 5.7. Thời điểm chạy scheduler

Scheduler chạy lại trong cùng transaction sau các thao tác:

- tiếp nhận yêu cầu Server;
- đổi thứ tự hàng đợi;
- bắt đầu lượt;
- tạm dừng/bị chặn;
- đưa lại hàng đợi;
- hoàn tất;
- hủy.

Thời gian trôi qua mà không có thao tác không tự động chạy lại kế hoạch. Giao diện có thể đánh dấu lượt đã đến/quá giờ. Mọi thao tác tiếp theo sẽ tính lại với `now` mới.

---

## 6. Phiên bản hàng đợi và đồng thời

### 6.1. Quy tắc version

`queueVersion` tăng sau mỗi thao tác làm đổi một trong các yếu tố:

- tập lượt còn chờ;
- thứ tự lượt còn chờ;
- làn/giờ dự kiến;
- trạng thái hoặc vị trí neo của lượt đang chạy.

Không tăng khi đọc, tải bằng chứng hoặc sửa mô tả yêu cầu.

### 6.2. Transaction mẫu

Mọi thao tác ghi hàng đợi:

```text
BEGIN
  SELECT version FROM server_queue_state FOR UPDATE
  khóa các dòng liên quan (request, run)
  kiểm tra revision / trạng thái / quy tắc thời gian
  cập nhật dữ liệu
  chạy scheduler với now = thời điểm trong transaction
  ghi kế hoạch cho các lượt còn chờ
  version = version + 1
  ghi sự kiện + audit
COMMIT
```

- `SELECT ... FOR UPDATE` trên `server_queue_state` tuần tự hóa mọi thay đổi hàng đợi.
- Không giữ khóa trong lúc gọi dịch vụ ngoài. Scheduler là hàm thuần, không I/O.
- Nếu bất kỳ bước nào lỗi, rollback toàn bộ; không để trạng thái nửa vời.

### 6.3. Xem trước và xác nhận đổi thứ tự

- Xem trước không khóa ghi, không tăng version, không lưu gì. Trả kế hoạch dự kiến theo `now` hiện tại.
- Xác nhận khóa, kiểm tra `version` gửi lên. Nếu khác version hiện tại trả `409 SERVER_QUEUE_VERSION_CHANGED`; không áp dụng một phần.
- Nếu version khớp, server tính lại với `now` mới và lưu kết quả đó. Giao diện dùng kết quả trả về của lần xác nhận làm trạng thái mới.

---

## 7. Đổi thứ tự hàng đợi

### 7.1. Quy tắc

- `orderedRunIds` phải là hoán vị chính xác của **toàn bộ** lượt đang `queued` hoặc `scheduled`.
- Thiếu, thừa, trùng, ID không tồn tại hoặc ID không ở trạng thái chờ đều trả `400 QUEUE_ORDER_INVALID`.
- Lượt `in_progress`, `blocked`, `completed`, `cancelled` không được có trong danh sách.
- Lượt `queued` chưa có lịch cũng nằm trong danh sách; sau khi sắp lại, scheduler có thể xếp được nếu có chỗ.
- Lý do bắt buộc khi xác nhận, 3–500 ký tự.

### 7.2. Phản hồi xem trước / xác nhận

```json
{
  "baseVersion": 42,
  "resultVersion": 43,
  "computedAt": "2026-12-31T03:15:00.000Z",
  "placements": [
    {
      "runId": "…",
      "requestId": "…",
      "projectId": "…",
      "mode": "test",
      "durationMinutes": 360,
      "status": "scheduled",
      "lane": 1,
      "startsAt": "2026-12-31T02:00:00.000Z",
      "endsAt": "2026-12-31T08:00:00.000Z"
    }
  ],
  "changes": [
    {
      "runId": "…",
      "before": { "lane": 2, "startsAt": "…", "endsAt": "…" },
      "after": { "lane": 1, "startsAt": "…", "endsAt": "…" },
      "kind": "moved"
    }
  ],
  "unplacedRunIds": []
}
```

- Với xem trước, `resultVersion = baseVersion + 1` là giá trị sẽ được dùng nếu xác nhận ngay; không có gì được ghi.
- `kind`: `moved`, `unchanged`, `placed`, `unplaced`.
- Danh sách `placements` và `changes` luôn sắp theo thứ tự hàng đợi mới.
- `unplacedRunIds` là phần đuôi không có chỗ.
- Không trả thông tin này cho người chỉ có `schedule:read`.

---

## 8. API

Tiền tố `/api/v1`. Tất cả DTO nằm trong `packages/contracts`.

| Method & path | Quyền | Mục đích |
|---|---|---|
| `POST /requests/:id/accept` | `request:accept` | Với yêu cầu `server`: tạo lượt, thêm cuối hàng, xếp lịch |
| `GET /server-queue` | `server_queue:read` | Xem hàng đợi và các lượt trong tầm; query `from`, `to` |
| `POST /server-queue/reorder/preview` | `server_queue:manage` | Xem trước thứ tự mới |
| `POST /server-queue/reorder` | `server_queue:manage` | Xác nhận thứ tự mới |
| `GET /server-runs/:id` | `server_queue:read` hoặc `request:read` theo phạm vi | Chi tiết lượt; trường hàng đợi bị lược bỏ nếu chỉ có quyền đọc yêu cầu |
| `POST /server-runs/:id/start` | `server_queue:manage` | Bắt đầu |
| `POST /server-runs/:id/block` | `server_queue:manage` | Tạm dừng/bị chặn |
| `POST /server-runs/:id/requeue` | `server_queue:manage` | Đưa lượt bị chặn lại hàng đợi |
| `POST /server-runs/:id/complete` | `server_queue:manage` | Hoàn tất |
| `POST /server-runs/:id/cancel` | `request:cancel` theo phạm vi | Hủy lượt/yêu cầu |
| `GET /server-runs/:id/evidence` | `request:read` theo phạm vi | Liệt kê bằng chứng |
| `POST /server-runs/:id/evidence` | `server_queue:manage` | Tải bằng chứng lên (multipart) |
| `GET /evidence/:id/download` | `request:read` theo phạm vi | Tải bằng chứng qua API có xác thực |

### 8.1. DTO thao tác lượt

```json
POST /server-runs/:id/start
{ "expectedRevision": 7 }

POST /server-runs/:id/block
{ "expectedRevision": 8, "reason": "Dev chưa trả hàng" }

POST /server-runs/:id/requeue
{ "expectedRevision": 9 }

POST /server-runs/:id/complete
{ "expectedRevision": 10 }

POST /server-runs/:id/cancel
{ "expectedRevision": 10, "reason": "Không còn nhu cầu test" }
```

Trả về lượt sau khi cập nhật, kèm `queueVersion` và các thay đổi lịch của lượt khác (nếu có).

### 8.2. Mã lỗi chính

| Mã | HTTP | Khi nào |
|---|---|---|
| `SERVER_QUEUE_VERSION_CHANGED` | 409 | Version hàng đợi đã cũ khi xác nhận đổi thứ tự |
| `QUEUE_ORDER_INVALID` | 400 | Danh sách thứ tự không phải hoán vị của toàn bộ lượt chờ |
| `SERVER_RUN_NOT_FOUND` | 404 | Không có lượt hoặc ngoài phạm vi |
| `SERVER_RUN_REVISION_CONFLICT` | 409 | Revision lượt đã cũ |
| `SERVER_RUN_STATE_CONFLICT` | 409 | Hành động không hợp lệ với trạng thái hiện tại |
| `SERVER_RUN_NOT_DUE` | 409 | Chưa đến `plannedStartAt` |
| `SERVER_RUN_NOT_HEAD` | 409 | Còn lượt khác của cùng làn phải xử lý trước |
| `SERVER_LANE_BUSY` | 409 | Làn đang có lượt `in_progress` |
| `SERVER_BLOCK_REASON_REQUIRED` | 400 | Thiếu hoặc sai độ dài lý do tạm dừng |
| `REQUEST_CANCEL_BLOCKED` | 409 | Hủy yêu cầu khi lượt đang chạy |
| `EVIDENCE_TYPE_NOT_ALLOWED` | 400 | Loại tệp không được phép hoặc nội dung không khớp header |
| `EVIDENCE_TOO_LARGE` | 400 | Tệp vượt giới hạn |
| `EVIDENCE_LIMIT_REACHED` | 409 | Vượt số tệp tối đa của lượt |
| `EVIDENCE_UPLOAD_FAILED` | 502 | Adapter lưu trữ lỗi; không tạo metadata |

---

## 9. Bằng chứng

- Loại được phép: PNG, JPEG, WebP, PDF.
- Tối đa 15 MiB mỗi tệp; tối đa 20 tệp mỗi lượt.
- Kiểm tra magic bytes, không tin `Content-Type` hoặc phần mở rộng.
- Tên tệp được làm sạch; khóa lưu trữ sinh ngẫu nhiên.
- Lưu qua interface `FileStorage`; môi trường phát triển dùng thư mục local bị git bỏ qua, production dùng object storage tương thích S3.
- Không trả URL công khai. Mọi lần tải đi qua API có xác thực; `storageKey` không xuất hiện trong response.
- Được tải lên khi lượt `in_progress`, `blocked` hoặc `completed`; không nhận khi `cancelled`.
- Xem bằng chứng theo quyền đọc yêu cầu. Ghi bằng chứng chỉ với QA/Admin.
- Không xóa cứng bằng chứng trong MVP.

---

## 10. Giao diện hàng đợi

### 10.1. Bố cục

- Tiêu đề ngày, điều hướng ngày trước/sau trong tầm đặt lịch.
- Trục thời gian 09:00–24:00 giờ Việt Nam, một hàng cho mỗi làn.
- Mỗi lượt là thẻ hiển thị: tên yêu cầu, dự án, mode, thời lượng, trạng thái, giờ dự kiến bắt đầu/kết thúc.
- Vạch “bây giờ”, phân biệt lượt đã qua giờ, đang chạy, sắp tới.
- Khu vực riêng cho lượt `queued` chưa có chỗ.
- Thông báo version/“dữ liệu đã thay đổi” khi người khác cập nhật.

### 10.2. Đổi thứ tự

- Người dùng đổi thứ tự bằng nút “lên”, “xuống” (chuột, cảm ứng và bàn phím). Không kéo-thả và không “chuyển làn” trực tiếp: làn là kết quả của scheduler, người dùng chỉ đổi thứ tự ý định (quyết định D5-08 của kế hoạch kỹ thuật Phase 5).
- Thao tác cục bộ chỉ tạo thứ tự nháp; chưa ghi server.
- Bấm **Xem trước** gọi API preview với `queueVersion` hiện tại.
- Hộp thoại xem trước hiển thị:

  - số lượt bị đổi giờ hoặc đổi làn;
  - danh sách trước → sau;
  - các lượt bị đẩy sang ngày hôm sau;
  - các lượt không còn chỗ trong tầm đặt lịch;
  - lý do (bắt buộc).
- Bấm **Xác nhận** gọi API confirm. Nếu `409`, hiển thị thông báo, tải lại hàng đợi và bỏ thứ tự nháp; không tự áp dụng lại.
- Lượt `in_progress` không có nút đổi thứ tự, không nằm trong danh sách đổi thứ tự.

### 10.3. Hành động theo trạng thái

| Trạng thái | Hành động hiển thị |
|---|---|
| `queued` | Hủy; đổi thứ tự bằng nút lên/xuống |
| `scheduled` | Bắt đầu (chỉ bật khi đủ điều kiện), Hủy, đổi thứ tự bằng nút lên/xuống |
| `in_progress` | Tạm dừng/bị chặn, Hoàn tất, Tải bằng chứng |
| `blocked` | Đưa lại hàng đợi, Hủy, Tải bằng chứng |
| `completed` | Xem/tải bằng chứng, xem lịch sử |
| `cancelled` | Xem lịch sử |

- Nút bị khóa kèm lý do rõ ràng nếu chưa đủ điều kiện; không để người dùng bấm rồi mới báo lỗi chung chung.
- Mọi hành động nhạy cảm có hộp thoại xác nhận khi cần lý do.
- Trên mobile, hàng đợi hiển thị dạng danh sách theo ngày/làn thay vì trục thời gian; vẫn hỗ trợ đổi thứ tự bằng nút.

---

## 11. Ranh giới black-box và adapter tương lai

MVP không phụ thuộc extension. Hợp đồng tương lai:

- Extension/agent đăng ký thiết bị và nhận token ngắn hạn gắn với một lượt, một hành động.
- Extension gửi sự kiện đã bắt đầu/hoàn tất hoặc tải bằng chứng qua API riêng.
- Sự kiện có khóa idempotency; gửi lặp không tạo hiệu ứng mới.
- Core kiểm tra trạng thái lượt, quyền, token và thời hạn; extension không được đổi thứ tự, đổi giờ hoặc tác động lượt khác.
- Không lưu cookie, token hay mật khẩu của GTOP/GMTool trong QA Web.
- Mã nguồn adapter nằm ngoài module request/queue; core không import adapter.

Chi tiết thiết kế adapter được lập khi triển khai hạng mục sau MVP.

---

## 12. Kiểm thử bắt buộc

### 12.1. Unit test cho scheduler

Tối thiểu các tình huống sau, với `now` cố định:

1. Hàng đợi rỗng, một `draft` 30 phút: vào làn 1 tại giờ bắt đầu sớm nhất theo bước 5 phút.
2. Một `test` 360 phút bắt đầu sau 18:00: chuyển sang ngày kế tiếp 09:00.
3. Hai lượt đầu cùng thời điểm khả thi: lượt đầu làn 1, lượt sau làn 2.
4. Lượt thứ ba vào làn có chỗ sớm hơn.
5. Nghỉ 15 phút giữa hai lượt cùng làn.
6. Lượt sau không chen lên khi lượt trước không xếp được.
7. Đầy `D+2`: các lượt còn lại `queued`, không có lượt nào sau đó được xếp.
8. Chỉ có chỗ ở ngày mai: bỏ trống phần còn lại của hôm nay, xếp đúng 09:00 ngày mai.
9. Lượt `in_progress` chưa hết giờ: làn bị chiếm đến `plannedEndAt + 15 phút`.
10. Lượt `in_progress` quá giờ: làn bị chiếm đến `now + 15 phút`.
11. Hoàn tất sớm: các lượt sau được kéo lên đúng 15 phút sau giờ hoàn tất thực tế.
12. Bắt đầu muộn: lượt được neo tại `now`; các lượt sau dời tương ứng.
13. Một lượt bị chặn: làn trống cho lượt sau; lượt bị chặn không tự quay lại cho đến khi `requeue`.
14. `requeue` thêm vào cuối; scheduler xếp lại toàn bộ.
15. Hủy lượt giữa hàng đợi: các lượt sau dời lên.
16. Hủy lượt cuối: các lượt trước không đổi.
17. `draft` 360 phút và `test` 360 phút có cùng quy tắc thời lượng.
18. Thời điểm sát 24:00: không có lượt nào kết thúc sau 24:00.
19. Chạy lại cùng đầu vào cho kết quả giống hệt.
20. Không có lượt nào trong kết quả nằm ngoài `now..horizonEnd`.
21. Mọi cặp trong cùng làn thỏa mãn bất biến I1–I4.
22. `queuePosition` của pending được bảo toàn theo đầu vào.
23. Đổi thứ tự làm thay đổi ngày kế tiếp: kết quả preview phản ánh các ngày đó.
24. Không có pending: kết quả rỗng.

Nên bổ sung property-based test: sinh ngẫu nhiên danh sách lượt, chạy scheduler và kiểm tra I1–I4, I6–I8.

### 12.2. Integration test

- Tiếp nhận đồng thời 20 yêu cầu Server: không trùng giờ trong làn, version tăng đúng, mỗi lượt có vị trí duy nhất.
- Hai yêu cầu đổi thứ tự đồng thời cùng version: một thành công, một nhận `409`; dữ liệu không bị trộn.
- Bắt đầu lượt khi chưa đến giờ, khi không phải đầu làn, khi làn đang có lượt chạy: đều nhận `409`, trạng thái không đổi.
- Hủy yêu cầu Server đang chạy: `409`, không có thay đổi.
- Mất kết nối sau khi gửi `requeue`: gửi lại cùng revision trả `409`, không tạo hai vị trí.
- Tải bằng chứng sai magic bytes bị từ chối; tệp hợp lệ tải lại được qua API có xác thực.
- Người chỉ có `schedule:read` gọi API hàng đợi: `403`; gọi lịch: không thấy trường queue/lane.

### 12.3. Luồng kiểm thử tích hợp và checklist giao diện thủ công

Không yêu cầu Playwright/E2E browser. Luồng dưới đây được kiểm chứng bằng API integration; các bước giao diện tương ứng được kiểm tra thủ công theo checklist.

1. QA tiếp nhận yêu cầu Server `draft`.
2. Lượt xuất hiện trong hàng đợi với làn và giờ dự kiến.
3. QA đổi thứ tự, xem trước, xác nhận.
4. Một phiên khác sửa hàng đợi trước khi QA xác nhận: QA nhận thông báo xung đột, tải lại, không mất dữ liệu.
5. QA bắt đầu lượt, tạm dừng, đưa lại hàng đợi, bắt đầu lại, hoàn tất sớm.
6. QA tải bằng chứng; quản lý dự án xem được bằng chứng nhưng không thấy số thứ tự hàng đợi.
7. Yêu cầu tự chuyển `completed`; Home/Lịch cập nhật theo quyền.
