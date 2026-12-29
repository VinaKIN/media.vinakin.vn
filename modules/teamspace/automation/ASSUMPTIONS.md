# Phạm vi và giả định của bản kiểm tra

## Dữ liệu và vai trò

- Đây là bản thử độc lập trên máy. Nội dung lưu trong trình duyệt, không đồng bộ giữa thiết bị và không ghi vào hệ thống sản xuất. Không dùng để lưu phiếu thật. Tổng quan gộp các nguồn minh họa để kiểm tra thao tác.
- Các mã DH, WF và các tên minh họa dùng cho kiểm thử. Việc thử lại một bước của phiếu đặt hàng cập nhật sổ đặt hàng mẫu dùng chung trong trình duyệt. Ghi nhận một sự kiện từ trình thiết kế chỉ cập nhật lịch sử của phòng thử.
- Vai Quản lý phụ trách cấu hình và phân quyền mẫu. Giám đốc xem xét hồ sơ kết nối. Người lập không tự duyệt. Thay đổi vai qua liên kết chỉ để xem giao diện. Tài khoản, đăng nhập, vai trò đa công ty và phân quyền bắt buộc trên máy chủ cần nghiệm thu riêng trước khi có dữ liệu thật.

## Vận hành

- Khi sửa bản đã áp dụng, phiên bản cũ được giữ cho đến lần áp dụng kế tiếp. Lượt đã nhận tham chiếu bản tại lúc tiếp nhận. Hai lý do dừng theo điều kiện và lỗi thao tác được theo dõi riêng. Thử lại giữ kết quả bước đã đạt.
- Tạo sự kiện thủ công trong bản mẫu. Phần kiểm tra từng bước chỉ xem trước. Trình xử lý mẫu hỗ trợ một nhóm điều kiện VÀ hoặc HOẶC và hành động theo nhánh. Sơ đồ mô tả liên hệ và phát hiện vòng lặp, chưa điều phối thực thi nhiều luồng.
- Không gửi Chat, email, yêu cầu HTTP từ trình duyệt hoặc kết nối AMIS. Các gợi ý dùng mẫu có sẵn. Không có dịch vụ AI hay tác vụ ngầm đang chạy. Đăng ký ứng dụng chưa cấp quyền truy cập.
- Bộ nhận độc lập có bài thử Webhook → HTTP với máy chủ tạm chỉ trên máy kiểm tra. Bộ nhận kiểm tra phạm vi quyền do máy chủ cung cấp, dùng khóa sự kiện và giới hạn số lần thử lại. Kết quả chưa rõ cần đối soát trước khi xử lý tiếp. Trạng thái trong thử nghiệm chỉ tồn tại trong tiến trình. Chưa mở API cho bên ngoài.
- Trước khi vận hành thật cần xác nhận máy chủ tiếp nhận, danh sách đích được phép, kiểm soát mạng, lưu trữ bí mật, xác thực chữ ký, quyền theo công ty, hàng đợi và sổ sự kiện bền vững, thời gian lưu và trách nhiệm đối soát. Không có ô để dán bí mật vào bản mẫu.
- KPI làm lại tính một lần cho cùng mã gốc. Phát sinh phải có mã riêng và được duyệt. Các chỉ số, tuyến duyệt hủy và điểm hiển thị là mô phỏng. Không ghi vào chấm công hoặc tính lương.
- Các màn tài khoản và ứng dụng khác giữ theo bộ giao diện dùng chung của CRM. Chưa triển khai lên web hoặc chuyển đổi dữ liệu của hệ thống cũ.
