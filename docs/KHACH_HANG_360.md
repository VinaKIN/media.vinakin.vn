# Khách hàng: danh sách và trang chi tiết

Nhánh `feature/crm-customer-360`, tách từ `feature/crm-detail-pages` (1B-P6). Phủ phần Khách hàng của 1B-P4 và tiêu chí K9 trên giao diện. Không đụng Tiềm năng, Liên hệ, Cơ hội, Hoạt động, Bàn làm việc.

## Trường mới của khách

Tên viết tắt, loại hình, ngành nghề, quy mô doanh thu, địa chỉ giao hàng (tách khỏi địa chỉ hóa đơn), điều khoản thanh toán, công ty mẹ. Tất cả không bắt buộc nên bản lưu cũ vẫn mở được. Công ty mẹ không được tạo vòng lặp. Đơn mới lấy sẵn địa chỉ giao hàng.

## Công thức (`lib/crm/customer-360.ts`)

- Nhịp mua: khoảng cách trung bình giữa các ngày có mua; nhiều đơn cùng ngày là một lần. Dưới 2 ngày mua: "Chưa đủ dữ liệu".
- Dự kiến mua lại = lần mua cuối + nhịp mua. Sắp đến kỳ: trong 14 ngày tới.
- Nguy cơ ngừng mua là quy tắc, không phải AI: quá một nhịp là Trung bình, quá hai nhịp là Cao, chưa đủ 30 ngày luôn là Thấp. Hai mốc 14 và 30 ngày là giả định, cần chủ dự án duyệt.
- Hàng đã mua: số lượng theo ngày đặt, đã trừ hàng trả được duyệt; tiền theo ngày ghi doanh số.
- Thông tin cần kiểm tra: thiếu hoặc sai điện thoại, mã số thuế, email, ngành nghề, địa chỉ, hạn mức, liên hệ chính; trùng tên, điện thoại, email, mã số thuế với hồ sơ đang nhìn thấy được.

## Không làm

Phân tích bằng AI, Marketing và Trao đổi. Phiếu trả hàng, hóa đơn, bảo hành, chăm sóc chỉ đọc; màn hình xử lý thuộc 1B-P5.

## Bản in

- Trang và ngăn khách in ra nền trắng khi gộp với phần in hồ sơ của 1B (`02795ff`). Nhánh này chỉ giữ biểu đồ, nhịp mua, cảnh báo nợ và ngắt trang cho phần Tổng quan.
- Đã in thử ra PDF bằng Edge trên bản gộp tạm: ngăn khách và thẻ Thông tin 2 trang, thẻ Bán hàng 1 trang.
- Khi gộp với 1B: xung đột ở `app/sales.css` (giữ cả hai khối), `components/crm/SalesUI.tsx` (danh sách tên trường và bộ lọc thay đổi trong Lịch sử) và `business.html` (chạy lại `npm run preview:static`).
