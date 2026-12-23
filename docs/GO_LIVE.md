# Trước khi bật thật

Chưa việc nào dưới đây được làm. Điền tên người chịu trách nhiệm; chỉ đánh dấu khi có bằng chứng. Mốc đề nghị: **31/03/2027 chỉ còn một hệ thống**.

| Việc | Người chịu trách nhiệm | Bằng chứng cần có | Xong |
|---|---|---|---|
| Máy chủ CRM, PostgreSQL 17, Redis, HTTPS, proxy mTLS | Chưa giao | Kết quả kiểm tra cấu hình, origin bị chặn truy cập trực tiếp | [ ] |
| Đăng nhập thật (IdP, MFA, phiên) và cấp quyền | Chưa giao | Ma trận quyền đã duyệt, thử đủ 4 vai trò | [ ] |
| Migration 010, route, màn live: đã đạt `npm run integration` trên máy phát triển 23/12/2026 | Chưa giao | Chạy lại đạt trên đúng phiên bản PostgreSQL và Redis của máy chủ thử | [ ] |
| Code còn thiếu: bước ghi khi nhập khách, lưu giữ và xóa dữ liệu trên máy chủ | Chưa giao | Test đạt, chạy thử với file khách thật | [ ] |
| Login riêng cho đầu nhận, chỉ thuộc nhóm `crm_intake` | Chưa giao | Đầu nhận từ chối login thuộc hai nhóm | [ ] |
| Mở kênh, chia tỉnh, tên nhân viên (`crm.web_channels`, `web_routes`, `web_staff`) và duyệt quyền `web.*` | Chưa giao | Bảng phân công đã duyệt, thử đủ 4 vai trò | [ ] |
| Khóa ký cho từng web, cách đổi khóa | Chưa giao | Khóa nằm trong kho bí mật; vectơ chữ ký khớp trên web | [ ] |
| Sao lưu hằng ngày có lịch chạy thật | Chưa giao | Log 7 ngày liên tiếp, bản sao ở tài khoản riêng | [ ] |
| Thử khôi phục | Chưa giao | Danh sách dưới, đo RTO và RPO | [ ] |
| Nhập khách hiện có | Chưa giao | Chạy thử khớp 3.183, mã xác nhận, đối chiếu sau ghi | [ ] |
| Kiểm tra pháp lý: đồng ý, lưu giữ, xóa, chính sách romadio.com | Chưa giao | Văn bản duyệt | [ ] |
| Ngày dừng CRM Excel | Chưa giao | Thông báo nội bộ, file Excel khóa chỉ đọc | [ ] |

## Danh sách kiểm tra khôi phục

- [ ] Khôi phục bằng `scripts/restore-drill.sh` vào cụm cách ly.
- [ ] Đủ bảng mới của migration 010 (sự kiện, khách tiềm năng, hồ sơ web, đại lý, đồng ý, mã cũ, hàng chờ lỗi), số dòng khớp nguồn.
- [ ] Cụm đích có sẵn các role nhóm, gồm `crm_intake` và `crm_web` (đều NOLOGIN).
- [ ] RLS, owner và grant của bảng mới còn đúng; `crm_intake` không đọc được khách, đơn, giá.
- [ ] Phục hồi để chạy thật không dùng `--no-owner`. Lệnh này trong script diễn tập làm hàm đặc quyền đổi chủ sang tài khoản quản trị, mất lớp chặn RLS.
- [ ] Chuỗi audit khớp checkpoint lưu ngoài.
- [ ] Gửi lại một sự kiện đã có trả 200, không tạo thêm.

Chưa có lịch sao lưu chạy thật, nên chưa được ghi là "đã sao lưu hằng ngày".
