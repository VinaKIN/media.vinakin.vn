# CRM Kinh doanh · tiến độ nghiệm thu

Mốc phục hồi `1a97795` trên nhánh `feature/crm-sales-demo`. Chỉ đánh dấu sau khi có bằng chứng. Phạm vi lưu cục bộ, không kết nối ra ngoài.

- [ ] D1 Ban đầu tháng 12: doanh số 4.860.000.000; đã thu 3.720.000.000; còn phải thu 1.140.000.000; quá hạn 320.000.000; 8 đơn.
- [ ] D2 Cả năm: 150 đơn đã xác nhận, doanh số 51.140.000.000, mục tiêu 53.900.000.000. Quý IV: 16.000.000.000. Từng tháng khớp bảng phần 6.
- [ ] D3 Công nợ toàn công ty 1.800.000.000, quá hạn 980.000.000, đủ 5 nhóm tuổi nợ. 12 cơ hội mở 7.920.000.000, dự báo 2.671.000.000. Tỷ lệ thắng 62,5%.
- [ ] D4 Sale Hoàng Anh, tháng 12: doanh số 1.520.000.000, còn phải thu 220.000.000; 3 cơ hội mở 2.310.000.000.
- [ ] D5 Đúng số lượng: 36 mã hàng, 40 khách, 60 liên hệ, 60 cơ hội, 120 hoạt động. Mọi liên kết giữa bản ghi tồn tại.
- [ ] T1 1 × 300.000 + 2 × 650.000, giảm 38%, thuế 8%: 992.000 / 79.360 / 1.071.360.
- [ ] T2 SP-20, 1235 × 2415 mm, 3 bộ: 8,94 m², 42.912.000 trước thuế. 600 × 900 mm, 1 bộ: tính 1,00 m².
- [ ] T3 Duyệt: bằng ngưỡng, vượt 0,01%, chưa đặt ngưỡng, sửa đơn giá để lách, tự duyệt, sai thứ tự, đổi ngưỡng khi đang chờ.
- [ ] T4 Đơn: thu vượt, giao vượt, hai đơn từ một báo giá, hủy trả hàng giữ, combo giữ đúng thành phần, đơn nháp/hủy không tính nợ.
- [ ] T5 Chính sách: ngoài hạn, sai nhóm, dưới ngưỡng, chồng chéo; giá đặt lịch; đơn cũ không đổi khi đổi giá.
- [ ] T6 Lưu trữ: xung đột hai thẻ, JSON hỏng, đầy bộ nhớ, tải lại vẫn còn dữ liệu, khôi phục mẫu không đụng khách/chat/công trình.
- [ ] Q1 Quyền: cả lệnh nghiệp vụ và URL trực tiếp đều chặn đúng 4 vai trò.
- [ ] Q2 Tuổi nợ đúng tại ranh giới 30/31, 60/61, 90/91. CSV an toàn. Tổng chi tiết bằng số trên thẻ.
- [ ] U1 Từng trang ở 390, 768, 1280, 1440px, nền tối và sáng: không tràn ngang, không chữ đè, không lỗi console.
- [ ] U2 Kịch bản phần 10 làm được bằng giao diện ở cả Next.js và business.html, và chỉ dùng bàn phím.
- [ ] R1 Toàn bộ test cũ đạt, không bị sửa. preview:static chạy hai lần, lần hai không tạo thay đổi.

## Nhật ký

Mỗi mốc kiểm tra bằng `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run preview:static`, `npm.cmd run build`. Nhật ký trên máy chạy lưu ở `%TEMP%\vk-sales-check-2212\M*-*.log`.

- M0 · Lưu bản gốc 1a97795. 38 test đạt, lint, typecheck, preview và build đạt sau khi giải phóng tiến trình xem trước giữ thư mục standalone. Đã xem ảnh M0.
