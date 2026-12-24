# VinaKIN · Marketing Command Center (bản xem thử)

Bản web tĩnh của Command Center để lãnh đạo xem tổng quan và trải nghiệm các chức năng.

- Mở `index.html` (GitHub Pages: Settings, Pages, nhánh `main`, thư mục gốc). Không cần máy chủ.
- **Toàn bộ số liệu là dữ liệu mẫu giả định**, không phải số thật của Fanpage, khách hàng hay doanh thu. Các số lượt xem, lượt truy cập, tương tác của 6 fanpage là số tự đặt, không đọc từ Meta Business Suite hay công cụ nào của Meta (tên Page, ID Page và số người theo dõi là thông tin công khai).
- Trang tự giả lập máy chủ trong trình duyệt. Các thao tác sau chạy được trên dữ liệu mẫu và lưu ở trình duyệt người xem (xóa dữ liệu trang để làm lại từ đầu):
  - Soạn, duyệt, kéo thả, đặt lịch bài viết, cột Chất lượng.
  - Trung tâm Chatbot: khung chat thử có kịch bản hỏi nhu cầu, khu vực, tên, liên hệ và chuyển sale; nhân viên vào chat, trả lời, ghi chú, giao việc; soạn và duyệt mẫu trả lời; nhận hoặc từ chối khách; bật tắt bot theo kênh.
  - Nối kênh (Zalo, Messenger, Google Index, Claude, Telegram, WordPress): nhập thông tin, lưu, thử, xóa. Giá trị chỉ hiện 4 ký tự cuối, không gửi đi đâu.
  - Tạo bản nháp WordPress, xếp lệnh cho A1 đến A4: ghi nhận mô phỏng.
- Không chạy được trong bản xem thử: đăng thật lên Facebook hoặc WordPress, gửi tin ra Zalo hoặc Messenger, đăng nhập Facebook, AI viết bài bằng Claude API. Các nút này báo "Bản xem thử".
- Không chứa khóa API, token, kho mã hóa hay dữ liệu khách hàng.

Bản chạy thật là `server.py` (Python) chạy riêng, có đăng nhập và kho khóa mã hóa; không đặt lên GitHub Pages.

## VinaKIN Group

Xem [kịch bản đại lý, thiết kế, chat và phiên bản media](VINAKIN_GROUP.md). Nút chín ô chuyển giữa CRM Marketing, CRM Kinh doanh và [VINAKIN CHAT](chat.html). Chat có giao diện độc lập tại /crm/chat hoặc tệp chat.html. Mở Cổng đại lý và Kho media từ Bàn làm việc. Các góc nhìn Giám đốc, QLKD, Sale và Đại lý dùng chung dữ liệu công trình giả định trên trình duyệt.

## CRM Kinh doanh

Mở `index.html`, chọn nút chín ô cạnh logo VinaKIN rồi chọn **CRM KINH DOANH**. Bản tĩnh [business.html](business.html) hoạt động độc lập. Để chạy Next.js tại gốc repo, dùng `npm ci` rồi `npm run dev` và mở [Bàn làm việc](http://localhost:3000/crm/workspace). Sau khi sửa giao diện, chạy `npm run preview:static` để cập nhật bản tĩnh.

Chọn **Trình bày** để xem 5 trang minh họa. Dùng phím ← và → để chuyển trang, Esc để quay lại. Xem [kịch bản báo cáo ba phút](TRINH_BAY_CRM.md). Toàn bộ tên khách hàng, giao dịch, giá bán và chỉ tiêu trong Kinh doanh đều giả định, chốt tại ngày 18/12/2026. Năm trang Trình bày giữ số cố định từ `lib/crm/presentation.ts`. Ở chế độ làm việc, các thẻ được tính lại theo vai trò, khoảng thời gian và giao dịch bằng `lib/crm/sales-calc.ts`. Xem [kết quả nghiệm thu](docs/CRM_ACCEPTANCE.md).

Trong **Khách hàng**, bấm **Thêm khách hàng** hoặc **Dán từ Excel**. Chỉ tên khách hàng là bắt buộc. Mỗi lần dán tối đa 100 dòng theo thứ tự tên, điện thoại, người liên hệ, email, tỉnh/thành và nguồn. Bỏ tiêu đề và giữ ô trống cho cột còn thiếu. Chọn hồ sơ vừa nhập để sửa hoặc ngừng theo dõi. Nếu có người liên hệ, số điện thoại hoặc email, thông tin cũng hiện trong **Liên hệ**.

Chỉ nhập dữ liệu giả định. Danh sách lưu bằng localStorage tại `vk.crm.demo.customers.v1`, dùng chung giữa những người mở cùng địa chỉ trong cùng hồ sơ trình duyệt. Xóa dữ liệu trang sẽ mất các mục đã nhập. Bản mở từ tệp và bản chạy qua Next.js có vùng lưu riêng. Danh bạ gốc và các hồ sơ đã nhập được ghép với thay đổi lưu ở `vk.crm.demo.sales.v1`. Dữ liệu gốc của 12 tháng được tạo lại từ mã. Bản tĩnh cần giữ thư mục assets và fonts khi giải nén. Không nhập dữ liệu khách thật. Mỗi người dùng cùng hồ sơ trình duyệt có thể xem hoặc sửa bản lưu.

13 phân hệ và 34 thẻ cho phép thao tác từ danh mục, nhập khách, báo giá đến giao hàng, thu tiền, duyệt ghi doanh số và xem báo cáo. Thử quy trình 10 bước trong [hướng dẫn](TRINH_BAY_CRM.md). Khôi phục chỉ tác động đến khóa bán hàng. Vai trò có thể tự đổi, chỉ để minh họa. Chế độ CRM_GROUP_MODE=authenticated tắt phần bán hàng giả định. Chưa kết nối API bán hàng, gửi tin hoặc đồng bộ thật. Xem [danh mục, quyền và dữ liệu chờ xác minh](CRM_TAGS.md) cùng [hướng dẫn kiểm thử và vận hành](CLAUDE.md).

Đợt 2 thêm nhận khách và hồ sơ đại lý từ web, công trình, hàng đang về và hạng đại lý. Bản trình diễn chạy trên trình duyệt. API nhận dữ liệu và màn live đã có mã nhưng **mặc định tắt, chưa nối gertio.com và romadio.com, chưa nhập khách thật**. Đợt 2 đã rà soát xong ngày 24/12/2026. Xem [tiến độ, tiêu chí và 10 bước bấm thử](docs/CRM_PROGRESS_2.md), [hợp đồng API](docs/WEB_INTAKE_API.md), [bàn giao cho người làm web](docs/WEB_HANDOVER.md), [nhập khách, lưu giữ và xóa dữ liệu](docs/NHAP_KHACH_VA_LUU_GIU.md) và [việc trước khi bật](docs/GO_LIVE.md).
