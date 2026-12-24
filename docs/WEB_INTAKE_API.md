# Đầu nhận dữ liệu web · POST /api/intake/web

**Trạng thái: đã có mã, mặc định tắt.** Route, migration 010 đến 013 và kho PostgreSQL đã viết. Chưa có máy chủ, khóa hay kênh nào được mở, nên chưa web nào gọi được.

Máy chủ web gọi máy chủ CRM. Trình duyệt không gọi trực tiếp: không bật CORS, yêu cầu mang header `Origin` bị từ chối.

## Yêu cầu

| Header | Giá trị |
|---|---|
| `Content-Type` | `application/json` |
| `X-Vk-Key-Id` | Mã khóa do CRM cấp. Nguồn (gertio, romadio) và tenant lấy theo khóa này |
| `X-Vk-Timestamp` | Giây Unix lúc gửi |
| `X-Vk-Signature` | `v1=` + HMAC-SHA256 hex (chữ thường) của `timestamp + "." + body`, đúng từng byte đã gửi |

Body tối đa 32 KB, UTF-8. Đồng hồ máy gửi lệch quá 300 giây thì bị từ chối. CRM nhận nhiều khóa cùng lúc để đổi khóa không gián đoạn.

## Vectơ kiểm tra chữ ký

Khóa `demo-secret-khong-dung-that`, timestamp `1797908400`, body đúng 204 byte trên một dòng:

```
{"schema":"1","event_id":"0b7c1f5e-6c1d-4a53-9d0e-2f5a6f0c1a01","type":"consent.changed","occurred_at":"2026-12-22T03:00:00Z","data":{"submission_id":"GT-DEMO-0001","purpose":"marketing","granted":false}}
```

Kết quả: `52ac38f7bc11fabe8a986baaef3fc89277d061600b46e9da919d46a94e47893e`

## Khung chung

`schema` = `"1"`, `event_id` (UUID), `type`, `occurred_at` (ISO 8601 có múi giờ), `data`. Trường lạ ở bất kỳ cấp nào làm cả sự kiện bị từ chối. Không gửi `source`, `tenant`. Trường không có giá trị thì **bỏ hẳn**, không gửi `null` (ngoại lệ duy nhất: `est_value_vnd`). Thời điểm phải từ năm 2000 trở đi.

Ký tự rỗng (NUL) bị bỏ, nửa ký tự emoji do cắt chuỗi được thay bằng `�`. Chữ ký vẫn tính trên đúng byte đã gửi.

`consent`: `purpose` (contact, drawing, dealer_notice, marketing), `granted`, `at`, `policy_version`, `notice_id`. Mỗi biểu mẫu mang một mục đích. Mục đích thêm gửi bằng `consent.changed`.

## lead.submitted

Bắt buộc: `submission_id`, `form` (contact, sample_box, showroom, documents, drawing_consult, footer, advice), `name`, `phone`, `consent`. Showroom cần thêm `visit_date`, `visit_slot` (morning, afternoon), `visitors`. Biểu mẫu `footer` chỉ được mang `purpose: "contact"`.

Không bắt buộc: `email`, `province`, `message`, `party` (homeowner, architect, interior_designer, engineer, contractor, dealer, other), `topic`, `building_type`, `door_interest`, `systems` (R, M, L, F, B, D), `best_time` (any, morning, afternoon, evening), `project_name`, `est_area_m2`, `file_ref` {`ref`, `type`, `expires_at`}, `page`, `lang`, `utm_source`, `utm_medium`, `utm_campaign`. Phần `?...` và `#...` của `page` bị cắt. Không gửi tệp hay URL tệp.

```json
{"schema":"1","event_id":"6f9b2a10-1111-4c4e-9d3a-000000000001","type":"lead.submitted","occurred_at":"2026-12-22T10:00:00+07:00","data":{"submission_id":"GT-DEMO-0002","form":"showroom","name":"Khách Giả Định","phone":"0900 000 002","email":"khach@example.test","province":"Hà Nội","visit_date":"2026-12-28","visit_slot":"morning","visitors":2,"page":"https://gertio.com/showroom","lang":"vi","consent":{"purpose":"contact","granted":true,"at":"2026-12-22T10:00:00+07:00","policy_version":"2026-01","notice_id":"showroom-vi-1"}}}
```

## dealer.requested

Bắt buộc: `request_id`, `company_name`, `contact_name`, `phone`, `email`, `consent`. Không bắt buộc: `note`, `sale_email`. Không gửi mật khẩu; CRM không cấp tài khoản web. `request_id` và `submission_id` là hai dãy số riêng, trùng nhau không sao.

```json
{"schema":"1","event_id":"6f9b2a10-1111-4c4e-9d3a-000000000002","type":"dealer.requested","occurred_at":"2026-12-22T10:05:00+07:00","data":{"request_id":"RM-DEMO-0001","company_name":"Đại lý Giả Định","contact_name":"Người Giả Định","phone":"0900000003","email":"daily@example.test","consent":{"purpose":"contact","granted":true,"at":"2026-12-22T10:05:00+07:00","policy_version":"2026-01","notice_id":"dealer-vi-1"}}}
```

## dossier.upserted

Bắt buộc: `dossier_code`, `dealer_ref` (mã tài khoản, không dùng email), `stage`, `est_value_vnd` (số nguyên gồm VAT hoặc `null`), `updated_at`, `revision` (tăng dần), `dossier_url` (HTTPS, đúng tên miền đã khai cho khóa).

Không bắt buộc: `project_name`, `province`, `brand`, `product_groups`, `deliverables` (drawing, quote, fabrication), `approach` (as_submitted, propose), `pending_approvals`. **Không gửi tên, điện thoại chủ nhà hay địa chỉ chi tiết.**

`stage`: 01 intake, 02 technical, 03 quoting, 04 consulting, 05 supply_check, 06 contract, 07 production, 08 delivery, 09 installation, 10 settlement, 11 aftercare, done, failed. Gửi mã chữ hoặc số. Giá trị chưa ánh xạ vẫn được nhận và chờ đối chiếu.

```json
{"schema":"1","event_id":"6f9b2a10-1111-4c4e-9d3a-000000000003","type":"dossier.upserted","occurred_at":"2026-12-22T10:10:00+07:00","data":{"dossier_code":"RM-HS-0001","dealer_ref":"DL-0001","stage":"quoting","est_value_vnd":250000000,"updated_at":"2026-12-22T10:10:00+07:00","revision":3,"dossier_url":"https://romadio.com/khu-vuc-dai-ly/?ho-so=RM-HS-0001","province":"Đà Nẵng","deliverables":["quote"],"pending_approvals":1}}
```

## consent.changed

Đúng một trong `submission_id` hoặc `dealer_ref`, cùng `purpose`, `granted`.

```json
{"schema":"1","event_id":"6f9b2a10-1111-4c4e-9d3a-000000000004","type":"consent.changed","occurred_at":"2026-12-22T11:00:00+07:00","data":{"dealer_ref":"DL-0001","purpose":"dealer_notice","granted":true}}
```

## Trả lời

Body là `{"code": "..."}`, không lặp lại dữ liệu gửi lên.

| HTTP | code | Nghĩa | Web nên làm |
|---|---|---|---|
| 202 | accepted | Đã lưu bền vững | Xong |
| 200 | duplicate | Đã nhận sự kiện y hệt | Xong |
| 400 | invalid_event, invalid_json, content_type | Dữ liệu sai | Không gửi lại, báo người phụ trách |
| 401 | unauthorized | Sai khóa, chữ ký, lệch giờ | Kiểm khóa và đồng hồ, gửi lại theo lịch |
| 405 | method | Không phải POST | Sửa mã gửi |
| 409 | conflict | Cùng `event_id`, khác nội dung | Không gửi lại, báo người phụ trách |
| 413 | too_large | Quá 32 KB | Không gửi lại |
| 429 | rate_limited | Quá nhanh | Gửi lại theo lịch |
| 503 | not_configured, unavailable | Chưa bật hoặc lỗi tạm | Gửi lại theo lịch |

## Gửi lại

Sau 1, 5, 30 phút, 2 giờ, 12 giờ. Giữ **nguyên `event_id` và body**; tạo timestamp và chữ ký mới mỗi lần. Nội dung hồ sơ đổi thì tăng `revision` và dùng `event_id` mới. `revision` không lớn hơn bản đã có được ghi nhận "đến muộn", không ghi đè.

## Cấu hình phía CRM

Cần đủ bốn biến, thiếu hoặc sai một biến thì trả 503. Tên biến và giá trị giả: [samples/intake.env.example](samples/intake.env.example).

| Biến | Nội dung |
|---|---|
| `CRM_INTAKE` | Đúng chữ `enabled` mới chạy |
| `CRM_INTAKE_KEYS` | Mảng JSON, bí mật của máy chủ. Khóa dài tối thiểu 32 ký tự. `stages` (không bắt buộc) ánh xạ giai đoạn riêng của web sang mã chuẩn |
| `CRM_INTAKE_DATABASE_URL` | Login riêng, chỉ thuộc nhóm `crm_intake`. Login thuộc thêm nhóm khác bị từ chối |
| `CRM_REDIS_URL` | Đếm tốc độ: 30 yêu cầu mỗi phút cho mỗi khóa. Redis hỏng thì trả 503 |

Có khóa vẫn chưa đủ. Người vận hành phải mở kênh trong cơ sở dữ liệu bằng tài khoản migration:

| Bảng | Dùng để |
|---|---|
| `crm.web_channels` | Mở hoặc tắt từng nguồn theo tenant. Mặc định tắt |
| `crm.web_routes` | Tỉnh nào giao cho Sale nào. Không khớp thì khách vào hàng chờ của QLKD |
| `crm.web_staff` | Tên hiển thị của nhân viên trên màn khách từ web |

Ví dụ khóa giả:

```
CRM_INTAKE_KEYS=[{"id":"gertio-1","secret":"GIA-TRI-GIA-khong-dung-that-0000000000","source":"gertio","tenant":"00000000-0000-4000-8000-000000000001","hosts":["gertio.com"]}]
```

## Lưu và xử lý

`crm.web_accept` là hàm duy nhất `crm_intake` gọi được. Mỗi sự kiện được lưu và xử lý trong cùng một giao dịch, CRM chỉ trả 202 sau khi giao dịch ghi xong. Lời đồng ý trong biểu mẫu luôn được coi là lời đầu tiên: lần rút đồng ý tới trước biểu mẫu vẫn thắng, dù đồng hồ của web chạy nhanh. Nếu nội dung không xử lý được, sự kiện vẫn được giữ ở hàng lỗi để xử lý lại, và web nhận 202. Nếu cơ sở dữ liệu hỏng, CRM trả 503, không lưu gì, web gửi lại.

`crm.web_events` không chứa tên, điện thoại, email hay nội dung. Nội dung của sự kiện lỗi nằm ở `crm.web_failures`, không ai đọc được qua API, và bị xóa khi xử lý lại thành công hoặc khi người đó được duyệt xóa dữ liệu.

## API cho người dùng: /api/web

Chạy qua `guarded` (phiên thật, proxy mTLS). Mọi quyền mặc định bị từ chối và phải được duyệt theo vai trò. Đại lý luôn bị từ chối.

| Quyền | Cho phép |
|---|---|
| `web.lead` read, update, transfer | Xem; đổi trạng thái, chuyển cơ hội, ghi sự đồng ý; giao người |
| `web.dossier` read, update, approve | Xem; gắn cơ hội; xếp giai đoạn lạ |
| `web.dealer` read, approve | Xem; gắn tài khoản web với đại lý |
| `web.request` read, approve | Xem; duyệt hoặc từ chối yêu cầu đại lý |
| `web.event` read, replay | Xem kênh và sự kiện; xử lý lại sự kiện lỗi |
| `web.privacy` read, update, approve | Tìm và xem dữ liệu một người; sửa, ghi đồng ý, yêu cầu xóa (gồm cả yêu cầu mở tài khoản đại lý); duyệt xóa và xem danh sách đến hạn |

Sale chỉ dùng được read và update của lead, dossier, dealer, privacy, trong phạm vi khách mình giữ. Tạo khách và cơ hội còn cần quyền create của `customer` và `deal`.

- `GET ?view=` me, leads, lead, dossiers, dossier, requests, request, dealers, channels, events, person, erasures, due. Danh sách nhận `limit` (1–100, mặc định 25) và `before` để sang trang.
- `POST` một lệnh `op`: lead.status, lead.assign, lead.convert, lead.consent, request.accept, request.reject, dossier.link, dossier.stage, dossier.deal, event.retry, privacy.find, privacy.correct, privacy.consent, privacy.request, privacy.decide, privacy.expire. Lệnh sửa gửi kèm `version`; bản cũ bị trả 409.
- lead.convert và request.accept trả 409 `erasing` khi người đó đang chờ duyệt xóa, 409 `erased` khi gắn vào khách đã xóa. privacy.request trả 409 `converted` khi phiếu đã thành khách hàng: gửi yêu cầu cho khách đó.
- lead.assign cần `reason` khi phiếu đang có người phụ trách, thiếu thì trả 400 `reason`.
- request.accept đóng luôn phiếu gốc (đã chuyển, gắn vào khách của đại lý); request.reject tính là đã trả lời phiếu đó.
- Trạng thái được liên hệ của một phiếu gộp mọi nơi người đó từng trả lời: phiếu, yêu cầu đại lý, hồ sơ khách, tài khoản web của đại lý. Lần sau cùng quyết định. Yêu cầu đại lý có thêm `may_contact`.
