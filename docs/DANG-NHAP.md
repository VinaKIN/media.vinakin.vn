# Đăng nhập bằng Google

**Trạng thái: đã có mã, mặc định tắt.** Chưa thử với Google thật, chưa có máy chủ và tên miền. Khi tắt, mọi trang chạy như trước.

Vai trò quyết định người đó xem và làm được gì, theo [bảng quyền](QUYEN-VA-DUYET.md). Gán vai trò xong là có quyền, không cấp tay từng người.

## Người dùng thấy gì

- Mở CRM hoặc Chat khi chưa có phiên thì về trang **Đăng nhập CRM**, bấm **Đăng nhập bằng Google**, xong quay lại đúng trang đang mở.
- Google không cho đăng nhập trong khung của Zalo hay Facebook. Trang báo mở bằng Chrome hoặc Safari và có nút chép liên kết.
- Trang **Chờ duyệt**: việc đang chờ mình quyết định, việc mình đã gửi, và giao việc duyệt cho người khác khi vắng mặt.
- Trang **Tài khoản**: đổi vai trò đang dùng, xem các máy đang đăng nhập, đăng xuất một máy hoặc mọi máy, cài mã 6 số.
- Không dùng 12 giờ thì phải đăng nhập lại. Dài nhất 7 ngày.

## Quản trị làm gì

Trang **Người dùng** chỉ dành cho tài khoản Quản trị. Tài khoản này không xem được khách, đơn hay giá.

**Việc cần Giám đốc xác nhận:** cấp vai trò Giám đốc, QLKD, Kế toán; đổi đội của QLKD; đổi email hoặc gỡ Google của người đang giữ các vai trò đó; cho người đã nghỉ hẳn quay lại với các vai trò đó. Quản trị gửi, Giám đốc xem email và vai trò cũ, mới rồi nhập mã 6 số để duyệt. Trước lúc đó chưa có gì thay đổi. Giám đốc đầu tiên của công ty thì tạo được ngay.

**Rủi ro còn lại, cần biết:** với người chỉ có vai trò Sale hoặc Kho, Quản trị vẫn tự gỡ Google và đổi email được, nên có thể cho người khác vào bằng quyền của người đó. Việc này để lại dấu riêng trong nhật ký (`reset_google`, `person_email`). Đổi email luôn gỡ tài khoản Google cũ và đăng xuất người đó, nên người giữ email cũ không còn vào được. Giám đốc nên cử người không phải Quản trị xem hai dấu này định kỳ.

1. **Thêm đội**, rồi **Thêm người**: tên, email công ty, vai trò, đội. Người đó vào được từ lần đăng nhập đầu tiên bằng đúng email này. Sau lần đầu, CRM nhận người theo mã tài khoản Google, không theo email.
2. **Khóa** thì mọi máy của người đó mất phiên ngay ở lần bấm tiếp theo. Nhớ khóa cả tài khoản Google.
3. Đặt **Nghỉ việc từ** thì đúng giờ đó tài khoản tự ngừng.
4. Nhân viên mất điện thoại: **Đặt lại mã 6 số**. Đổi tài khoản Google: **Gỡ tài khoản Google**.

Mỗi lần thêm, sửa, khóa cần xác nhận bằng mã 6 số; một lần xác nhận dùng được 10 phút. Không ai tự sửa tài khoản của mình, nên cần ít nhất hai tài khoản Quản trị.

## Bật trên máy chủ

Người vận hành làm, theo thứ tự. Không gửi khóa qua chat, không ghi vào kho mã.

1. Chạy migration 015 và 016 bằng role migration.
2. Tạo hai login riêng: một login thuộc đúng nhóm `crm_login`, một login thuộc đúng nhóm `crm_runtime`. Cả hai là `NOSUPERUSER NOBYPASSRLS`, không thuộc nhóm nào khác. Đặt `role` mặc định của mỗi login là nhóm đó. Đặt nhầm thì CRM từ chối chạy. Giữ kỹ kết nối của login `crm_login`: ai có nó thì tạo được phiên của bất kỳ người nào, không cần mã 6 số.
3. Trong Google Cloud của công ty: màn hình xin quyền loại **Internal**, tạo OAuth client loại Web, địa chỉ quay về `https://TÊN-MIỀN/api/auth/callback`. Bắt buộc xác minh hai bước cho mọi tài khoản.
4. Đặt biến môi trường:

| Biến | Nội dung |
|---|---|
| `CRM_GROUP_MODE` | `authenticated` |
| `CRM_WEB_LOGIN` | `enabled` |
| `CRM_ORIGIN` | Địa chỉ đầy đủ, `https://…`, không có dấu `/` ở cuối |
| `CRM_GOOGLE_CLIENT_ID` | Mã client |
| `CRM_GOOGLE_SECRET_FILE` | Đường dẫn tệp chứa bí mật của client, chỉ tài khoản chạy CRM đọc được |
| `CRM_GOOGLE_DOMAIN` | Tên miền email công ty |
| `CRM_AUTH_DATABASE_URL` | Kết nối của login thuộc `crm_login` |
| `CRM_DATABASE_URL` | Kết nối của login thuộc `crm_runtime` |
| `CRM_REDIS_URL` | Redis, dùng đếm số lần thử |
| `CRM_AUTH_KEY_FILE` | Đường dẫn tệp chứa khóa 32 byte dạng base64 để mã hóa mã 6 số. Thiếu thì vẫn đăng nhập được, nhưng mọi việc cần mã 6 số bị từ chối |
| `CRM_CLIENT_IP_HEADER` | Tên header chứa địa chỉ người dùng. Chỉ đặt khi proxy tự ghi header này và chặn truy cập thẳng |

5. Giới hạn số yêu cầu theo địa chỉ mạng ở cổng vào, cho `/api/auth/start` và cho mọi trang. CRM chỉ tự đếm được khi `CRM_CLIENT_IP_HEADER` đã đặt; để trống thì mọi người dùng chung một mức 60 lần mỗi phút, và một người lạ có thể làm cả công ty không đăng nhập được.
6. Tạo Quản trị đầu tiên, chạy một lần ngay trên máy chủ cơ sở dữ liệu. Lần đầu chỉ kiểm tra, thêm `--ghi` mới tạo:

```bash
npx --no-install tsx scripts/first-admin.ts MÃ-CÔNG-TY email@tên-miền "Họ và tên"
```

7. Người đó đăng nhập và cài mã 6 số trong 10 phút đầu, cất 8 mã dự phòng, rồi tạo Quản trị thứ hai và Giám đốc đầu tiên. Giám đốc cài mã 6 số ngay, vì mọi vai trò cao sau đó chờ người này xác nhận.
8. Nhập ngày lễ ở cuối trang Người dùng.

Mất khóa ở `CRM_AUTH_KEY_FILE` thì mọi người phải cài lại mã 6 số. Sao lưu khóa riêng, không để cùng bản sao lưu cơ sở dữ liệu.

## Thử trước khi mở cho nhân viên

- [ ] Email ngoài công ty và email chưa được tạo đều không vào được, cùng một câu báo.
- [ ] Đăng nhập trên máy tính, Android, iPhone; mở từ liên kết trong Zalo.
- [ ] Khóa một người đang mở trang trên hai máy: cả hai mất phiên ở lần bấm tiếp theo.
- [ ] Tắt cơ sở dữ liệu: trang báo lỗi, không hiện dữ liệu mẫu.
- [ ] Tài khoản Quản trị không thấy khách, đơn, giá.
- [ ] Đăng nhập được khi đứng sau proxy thật, và địa chỉ gốc của máy chủ không vào thẳng được.

## Chưa chốt

Thời gian giữ nhật ký đăng nhập (`authn.login_events`): **Chưa cấu hình**. Hiện không tự xóa. Nhật ký không có email, địa chỉ mạng hay mã phiên.
