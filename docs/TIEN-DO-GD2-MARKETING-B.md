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

## Kiểm tra lại luồng tiếp nhận và chăm sóc đợt 2

- Q42, Q92. Trên V10 độc lập, tạo Form với liên hệ đã có bên Kinh doanh. Kiểm tra người phụ trách trước khi giao. Nếu hai định danh chỉ tới hai người khác nhau hoặc người phụ trách nằm ngoài tuyến, hồ sơ chờ đối chiếu. Bản B giữ bộ dữ liệu thử riêng.
- Gửi lại Form có thêm điện thoại cho liên hệ mới chỉ có email. Kiểm tra phiếu chờ trong Lỗi và đối soát của B hoặc danh sách Lead của V10. Chỉ Marketing và Giám đốc được xác minh. Nếu vẫn cùng công trình, bổ sung trường thiếu và giữ mốc giao cũ. Với công trình khác, tạo nhu cầu riêng sau khi xác minh.
- Nguồn đầu tiên theo liên hệ, nguồn lần này theo nhu cầu. Hai công trình chưa có tương tác đều thuộc khách mới. Cờ nhu cầu mới được tính riêng. Sale gửi ngoài vùng lúc 09:00, QLKD duyệt giao lúc 09:45 trong giờ làm việc thì hạn phản hồi là 10:15. Vẫn xem được mốc 09:00.
- Q95. Kiểm tra căn cứ Email riêng trên mỗi nhu cầu. Khách phản hồi thì dừng lượt chăm sóc đang chờ. Hủy nhận ở Phân nhóm chặn Email của liên hệ cả ở lịch và Workflow. Lệnh hủy cũ trong Studio B được đọc khi mở bản cập nhật. Với quyền chung cũ từ Sale, chỉ dùng trên nhu cầu gốc có căn cứ. Bản lưu thiếu thông tin cần được kiểm tra trước khi cho phép gửi.
- Báo cáo thử chốt ngày 28/12/2026 theo giờ Việt Nam. Nhu cầu và bài đăng ngày 29/12 hoặc 01/01 năm sau không cộng vào kỳ cũ. Bản lưu chỉ có số ngày giữ số đã ghi, không tự đoán ngày giờ còn thiếu.
- Chạy `node --import tsx --test tests/marketing-reception.test.ts` và `node --test tests/browser/marketing-reception.test.mjs` sau khi tạo HTML. Bài trình duyệt cần Chrome và Playwright theo cấu hình của dự án.

## Phạm vi

Dùng dữ liệu giả định lưu trên trình duyệt. Mở cả hai trang từ cùng địa chỉ trang web. Không đổi cơ sở dữ liệu máy chủ, quyền vai trò hay kênh gửi. Giữ bản lưu cũ trong trình duyệt và đồng bộ phạm vi nhận Email khi đọc. Hàng đợi gửi thử chỉ tính biên nhận giả định.

Kiểm tra bằng `tests/marketing-handoff-b.test.ts`, `tests/marketing-studio.test.ts` và các bài trình duyệt `marketing-qa`, `marketing-studio`, `marketing-funnel` trong `tests/browser`.
