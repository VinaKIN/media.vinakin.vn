# Đi tuyến và công tác

Trong Kinh doanh, mở **Đi tuyến** (biểu tượng đường nối hai điểm). Quản lý vào thẳng **Theo dõi tuyến**. Sale bắt đầu ở **Tuyến hôm nay**. Nút **Lịch hẹn, cuộc gọi và nhiệm vụ** mở lại danh sách hoạt động cũ. Bản xem thử chỉ lưu dữ liệu giả trên trình duyệt và không xin quyền camera hay GPS.

## Theo dõi nhân viên

Chọn ngày hẹn, khu vực và nhân viên. Có thể tìm theo tên không dấu hoặc mã hiển thị. Trên điện thoại, vuốt danh sách nhân viên sang ngang. Các bộ lọc tách người đang gặp khách, có lượt cần kiểm tra, đã rời điểm và chưa ghé. Nhân viên chưa được giao tuyến có nhãn riêng trong danh sách.

- **Lộ trình** hiển thị các điểm thuộc tuyến đã duyệt hoặc đã kết thúc. Mở điểm để xem hồ sơ, đối chiếu giải trình và xác minh theo quyền.
- **Theo dõi** hiển thị mốc gần nhất hoặc lịch hẹn đầu tiên trên sơ đồ minh họa ở bản công khai. Bản nội bộ cần chọn nhân viên và nhập lý do mới mở được các mốc đã ghi. Mỗi lần mở đều ghi nhật ký. Chế độ này không tải ảnh kèm tọa độ. Các đường nối chỉ cho biết thứ tự các mốc.
- **Hình ảnh** tập hợp ảnh đến và ảnh rời theo bộ lọc. Mở bằng chứng cần lý do và quyền riêng. Mỗi điểm đã check-in tính một lần vào số đã đến. Chỉ tính hợp lệ sau khi check-out, có báo cáo và đã xử lý ngoại lệ nếu cần.

## Thử quy trình đi tuyến

1. Lập tuyến tuần, chọn khách và điểm hẹn, lưu và trình. Đổi sang quản lý khác người lập để duyệt hoặc trả lại kèm lý do.
2. Quay lại người đi tuyến. Chọn **Check-in** ở điểm đã duyệt và ghi ảnh mẫu. Chọn **Check-out và báo cáo**, ghi ảnh rời điểm và kết quả làm việc.
3. Thử tình huống GPS yếu hoặc thiếu quyền. Nhập lý do, hoàn tất báo cáo rồi chuyển sang quản lý để xác minh. Lượt chờ và lượt bị từ chối không tính vào kết quả.
4. Từ lịch sử ghé thăm, gắn hồ sơ cùng khách. Tạo đơn vẫn đi qua quy trình của cơ hội. Thêm chi phí và chứng từ trên tuyến, hoàn tất báo cáo cuối chuyến.
5. Đối chiếu số liệu theo tuần, nhân viên và khu vực. Sơ đồ nối theo giờ hẹn của từng tuyến. Không có lịch sử di chuyển liên tục.

## Bản nội bộ

Mã nội bộ mặc định tắt. Migration `014_visits.sql` bổ sung cấu trúc mới, không thay đổi chấm công và không cấp quyền cho nhân viên. Chỉ triển khai sau khi chốt thông báo, thời hạn lưu, quyền theo vai trò và quy trình xử lý dữ liệu. Phải cài lịch dọn bằng chứng hết hạn. Chi phí chốt tuyến tạo yêu cầu đối chiếu, không tự chi tiền. Tạo và đối chiếu giao dịch kinh doanh phụ thuộc dữ liệu liên kết CRM có thẩm quyền.

Đã có kiểm thử quy tắc tại `tests/visits.test.ts` và kiểm thử PostgreSQL tại `tests/visits.integration.ts`. Trước vận hành cần thử trên thiết bị thật, bao gồm mất mạng, thu hồi quyền và chụp tại điểm hẹn.
