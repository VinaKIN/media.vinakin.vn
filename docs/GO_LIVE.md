# Trước khi bật thật

Chưa việc nào dưới đây được làm. Điền tên người chịu trách nhiệm; chỉ đánh dấu khi có bằng chứng. Mốc đề nghị: **31/03/2027 chỉ còn một hệ thống**.

| Việc | Người chịu trách nhiệm | Bằng chứng cần có | Xong |
|---|---|---|---|
| Máy chủ CRM, PostgreSQL 17, Redis, HTTPS, proxy mTLS | Chưa giao | Kết quả kiểm tra cấu hình, origin bị chặn truy cập trực tiếp | [ ] |
| Đăng nhập thật (IdP, MFA, phiên) và cấp quyền | Chưa giao | Ma trận quyền đã duyệt, thử đủ 4 vai trò | [ ] |
| Code còn thiếu: migration 010, route, màn live, bước ghi khi nhập khách | Chưa giao | `npm run integration` đạt trên PostgreSQL và Redis thử | [ ] |
| Khóa ký cho từng web, cách đổi khóa | Chưa giao | Khóa nằm trong kho bí mật; vectơ chữ ký khớp trên web | [ ] |
| Sao lưu hằng ngày có lịch chạy thật | Chưa giao | Log 7 ngày liên tiếp, bản sao ở tài khoản riêng | [ ] |
| Thử khôi phục | Chưa giao | Danh sách dưới, đo RTO và RPO | [ ] |
| Nhập khách hiện có | Chưa giao | Chạy thử khớp 3.183, mã xác nhận, đối chiếu sau ghi | [ ] |
| Kiểm tra pháp lý: đồng ý, lưu giữ, xóa, chính sách romadio.com | Chưa giao | Văn bản duyệt | [ ] |
| Ngày dừng CRM Excel | Chưa giao | Thông báo nội bộ, file Excel khóa chỉ đọc | [ ] |

## Danh sách kiểm tra khôi phục

- [ ] Khôi phục bằng `scripts/restore-drill.sh` vào cụm cách ly.
- [ ] Đủ bảng mới của migration 010 (sự kiện, khách tiềm năng, hồ sơ web, đại lý, đồng ý, mã cũ, hàng chờ lỗi), số dòng khớp nguồn.
- [ ] RLS, owner và grant của bảng mới còn đúng; `crm_intake` không đọc được khách, đơn, giá.
- [ ] Chuỗi audit khớp checkpoint lưu ngoài.
- [ ] Gửi lại một sự kiện đã có trả 200, không tạo thêm.

Chưa có lịch sao lưu chạy thật, nên chưa được ghi là "đã sao lưu hằng ngày".
