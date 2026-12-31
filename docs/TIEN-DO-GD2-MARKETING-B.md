# CRM Marketing B · 31/12/2026

## Kiểm tra bàn giao

1. Mở `marketing-pheu.html`, tạo nhu cầu bằng thông tin giả, chọn sản phẩm và địa bàn có Sale phụ trách. Theo Q92, việc bàn giao độc lập với việc đồng ý nhận thư. Theo dõi mã nhu cầu ở Tiếp nhận và Bàn giao Sale.
2. Nếu chưa rõ địa bàn hoặc cần kiểm tra trùng, kiểm tra hàng chờ. Nếu Sale trả lại, xem lý do ở Tiếp nhận, bổ sung rồi giao lại cùng mã.
3. Mở Kinh doanh B trong cùng hồ sơ trình duyệt. Vào Khách hàng → Tiềm năng và tìm theo mã, tên, điện thoại hoặc email. Mở nhóm Marketing B để kiểm tra nguồn. Số hồ sơ nhập tại Kinh doanh được đếm riêng. Tra cứu này chỉ đọc trong phạm vi của vai trò hiện tại.
4. Đối chiếu nguồn tại Báo cáo. Nhấn dòng Website để xem mã hội thoại của Lead đến từ Chatbot. Nguồn tạo trong Thiết lập dùng được khi tạo Lead, tạo đường dẫn và nhập chi phí.

## Nội dung và chăm sóc

- Trên bàn theo vai trò, số chờ duyệt mở danh sách đã lọc. Đăng đa kênh có số riêng. Bài đã duyệt giữ kênh khi kéo đổi lịch.
- Trong Phân nhóm, thao tác nhóm chỉ áp dụng cho các dòng đã chọn còn hiện trong bộ lọc. Tin chưa có Lead vẫn xem được ở Phân công.
- Trong Email Marketing, kiểm tra quyền nhận, đối chiếu lịch qua ngày và kiểm tra các nút trước khi xuất HTML. Kho mẫu giữ nháp trong thẻ khi đổi trang và báo nếu bản lưu được sửa từ thẻ khác.
- Trong Workflow, thời gian chờ không hợp lệ chặn khóa phiên bản. Tệp ảnh và video lỗi không được thêm vào thư viện.

## Phạm vi

Dùng dữ liệu giả định lưu trên trình duyệt. Mở cả hai trang từ cùng địa chỉ trang web. Không thay đổi cơ sở dữ liệu, chính sách quyền, kênh gửi hoặc các phiên bản đã lưu của người dùng. Hàng đợi gửi thử chỉ tính biên nhận giả định.

Kiểm tra bằng `tests/marketing-handoff-b.test.ts`, `tests/marketing-studio.test.ts` và các bài trình duyệt `marketing-qa`, `marketing-studio`, `marketing-funnel` trong `tests/browser`.
