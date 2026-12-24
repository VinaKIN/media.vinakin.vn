# Thanh công cụ trên cùng của CRM Kinh doanh

Mã: `components/crm/QuickBar.tsx`, `lib/crm/quick-find.ts`, `app/quick-bar.css`. Test: `tests/quick-bar.test.ts`.

| Icon | Chức năng |
| --- | --- |
| Tìm kiếm (Ctrl K hoặc /) | Tìm khách, liên hệ, cơ hội, báo giá, đơn, hàng hóa, hoạt động theo mã, tên không dấu, điện thoại, mã số thuế |
| Gợi ý bán hàng | Mở Trung tâm AI (gợi ý theo quy tắc, không gọi AI) |
| Tra giá và tồn kho | Giá theo nhóm khách, tồn có thể bán ở 3 kho, lập báo giá; ô trống thì hiện hàng dưới mức tối thiểu |
| Nhắc việc | Hoạt động quá hạn, hôm nay, 7 ngày tới; hoàn thành hoặc dời lịch |
| Thêm nhanh | Khách, liên hệ, cơ hội, báo giá, đơn và 4 loại hoạt động |
| Thông báo | 7 nhóm nhắc nhở (chờ duyệt, công nợ, hoạt động, bảo hành, chăm sóc…) và báo ngưỡng của mục đã ghim; Đã xem hoặc Nhắc lại sau |
| Trợ giúp | Việc thường làm và phím tắt |
| Cài đặt | Nền sáng/tối, menu; Giám đốc có thêm mục tiêu, ngưỡng duyệt, bước bán hàng, khôi phục dữ liệu mẫu |
| Khác | Báo cáo, Thiết kế & Thẩm mỹ, Cổng đại lý, Kho media, Chat, Tất cả; gom các icon không đủ chỗ |
| Tài khoản | Vai trò đang xem, số liệu của vai trò, đổi vai trò |

## Quy tắc

- Mọi bảng đọc dữ liệu đã lọc theo vai trò (`scope`). Sale không tìm được hồ sơ của người khác.
- Số trên icon Nhắc việc là việc quá hạn cộng việc hôm nay. Số trên icon Thông báo là mục chưa xem. Số trên "Khác" lấy của Thông báo.
- `SalesProvider` bao cả thanh trên cùng và thân trang nên hai nơi luôn cùng số liệu. Khi `live = true`, ở chế độ Trình bày, vai trò Đại lý và các trang Thiết kế, Cổng đại lý, Kho media thì không có thanh này.
- Phím tắt bị chặn khi đang mở biểu mẫu hoặc hồ sơ, tránh mất nội dung đang nhập.
- Màn hình hẹp: từ 1240px trở xuống các icon ít dùng chuyển vào "Khác", từ 980px ô tìm kiếm thu thành icon, từ 640px chỉ còn tìm kiếm và "Khác".

Không có gửi thông báo ra ngoài, chuông hẹn giờ của trình duyệt, đăng nhập hay đăng xuất thật.

## Kiểm định 22/12/2026

Đã kiểm trên bản HTML tĩnh:

- Bàn phím: đi bằng Tab qua danh sách khách (90 điểm dừng), trang chi tiết (100) và biểu mẫu thêm khách (45); điểm nào cũng có viền focus. Esc đóng bảng và trả focus về đúng nút. Mở tìm kiếm rồi gõ ngay không mất chữ.
- Nhãn trợ năng: 17 trang, 7 thẻ khách, 9 bảng. Không thiếu nhãn, không trùng id, mỗi trang một `h1`.
- Tương phản: chữ và nhãn màu đạt từ 4,5:1 ở nền tối và nền sáng.
- Vai trò QLKD: 72 liên kết trong các bảng mở đúng trang, 14 trang không lỗi.
- Test Worker: 38/38.
- `npm run integration`: 9/9, chạy 5 lần liên tiếp với PostgreSQL 17.8 và Redis 7.4.11 thật, cụm thử riêng ở loopback, đã xóa sau khi chạy.

Chưa kiểm tra:

- Trình đọc màn hình thật (NVDA, VoiceOver) và máy in thật.
