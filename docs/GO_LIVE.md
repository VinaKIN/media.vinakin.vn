# Trước khi bật thật

Chưa việc nào dưới đây được làm. Điền tên người chịu trách nhiệm; chỉ đánh dấu khi có bằng chứng. Mốc đề nghị: **31/03/2027 chỉ còn một hệ thống**.

| Việc | Người chịu trách nhiệm | Bằng chứng cần có | Xong |
|---|---|---|---|
| Máy chủ CRM, PostgreSQL 17, Redis, HTTPS, proxy mTLS | Chưa giao | Kết quả kiểm tra cấu hình, origin bị chặn truy cập trực tiếp | [ ] |
| Bật đăng nhập Google theo [hướng dẫn](DANG-NHAP.md): migration 015 và 016, hai login riêng, khóa, hai Quản trị, Giám đốc đầu tiên, ngày lễ | Chưa giao | Danh sách thử trong hướng dẫn, chạy với Google thật | [ ] |
| Duyệt và cấp quyền cho từng vai trò | Chưa giao | Ma trận quyền đã duyệt, thử đủ 4 vai trò | [ ] |
| Chạy migration 010 đến 013 và kiểm tra lại đầu nhận, màn live, nhập khách, xóa dữ liệu. Trên máy phát triển, 010 đến 013 đã đạt `npm run integration` 67/67 ngày 24/12/2026 với PostgreSQL 17.8 và Redis 7.4.11 | Chưa giao | Chạy lại đạt trên đúng phiên bản PostgreSQL và Redis của máy chủ thử | [ ] |
| Login riêng cho đầu nhận, chỉ thuộc nhóm `crm_intake` | Chưa giao | Đầu nhận từ chối login thuộc hai nhóm | [ ] |
| Mở kênh, chia tỉnh, tên nhân viên (`crm.web_channels`, `web_routes`, `web_staff`) và duyệt quyền `web.*` | Chưa giao | Bảng phân công đã duyệt, thử đủ 4 vai trò | [ ] |
| Khóa ký cho từng web, cách đổi khóa | Chưa giao | Khóa nằm trong kho bí mật; vectơ chữ ký khớp trên web | [ ] |
| Sao lưu hằng ngày có lịch chạy thật | Chưa giao | Log 7 ngày liên tiếp, bản sao ở tài khoản riêng | [ ] |
| Thử khôi phục | Chưa giao | Danh sách dưới, đo RTO và RPO | [ ] |
| Nhập khách hiện có, theo [hướng dẫn](NHAP_KHACH_VA_LUU_GIU.md) | Chưa giao | Chạy thử khớp 3.183, mã xác nhận, đối chiếu sau ghi | [ ] |
| Người duyệt xóa dữ liệu, mức lưu giữ (`crm.web_retention`) | Chưa giao | Tên người duyệt, mức đã duyệt | [ ] |
| Kiểm tra pháp lý: đồng ý, lưu giữ, hạn xóa 20 ngày (Nghị định 356/2025/NĐ-CP, Điều 5 khoản 4), chính sách romadio.com | Chưa giao | Văn bản duyệt | [ ] |
| Ngày dừng CRM Excel | Chưa giao | Thông báo nội bộ, file Excel khóa chỉ đọc | [ ] |

## Danh sách kiểm tra khôi phục

- [ ] Khôi phục bằng `scripts/restore-drill.sh` vào cụm cách ly.
- [ ] Đủ bảng mới của migration 010 (sự kiện, khách tiềm năng, hồ sơ web, đại lý, đồng ý, mã cũ, hàng chờ lỗi) và 011 (sổ nhập khách, đồng ý của khách hàng, yêu cầu xóa, mức lưu giữ), số dòng khớp nguồn.
- [ ] Cụm đích có sẵn các role nhóm, gồm `crm_intake`, `crm_web`, `crm_data`, `crm_login` và `crm_identity` (đều NOLOGIN).
- [ ] RLS, owner và grant của bảng mới còn đúng; `crm_intake` không đọc được khách, đơn, giá.
- [ ] Phục hồi để chạy thật không dùng `--no-owner`. Lệnh này trong script diễn tập làm hàm đặc quyền đổi chủ sang tài khoản quản trị, mất lớp chặn RLS.
- [ ] Bản sao cũ còn dữ liệu của người đã được xóa sau thời điểm sao lưu. Trước khi thay bản đang chạy, lấy danh sách `crm.erasures` đã duyệt sau thời điểm đó và xóa lại trên bản khôi phục.
- [ ] Đủ người dùng, đội và nhật ký đăng nhập của migration 015; phiếu duyệt, quyết định, ủy quyền và nhật ký xuất của migration 016. Trước khi mở bản khôi phục, thu hồi mọi phiên cũ và khóa lại người đã nghỉ sau thời điểm sao lưu.
- [ ] Chuỗi audit khớp checkpoint lưu ngoài.
- [ ] Gửi lại một sự kiện đã có trả 200, không tạo thêm.

Chưa có lịch sao lưu chạy thật, nên chưa được ghi là "đã sao lưu hằng ngày".
