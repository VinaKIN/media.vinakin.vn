# VinaKIN Workflow • Kiểm tra trên máy

Mở `workflow.html` trong Chrome hoặc Edge. Trong gói bàn giao, mở `BAT-DAU.html` để đi lần lượt từng tình huống. Giữ cả thư mục đã giải nén và dùng cùng một trình duyệt cho các lần thử. Phiếu, con người và chỉ số đều là dữ liệu minh họa. Không nhập mật khẩu, địa chỉ dịch vụ, khóa API hoặc thông tin khách hàng.

## Bảng Tổng quan Tự động hóa

Mở `workflow.html?studio=home`. Lọc theo ứng dụng và thời gian. Tỷ lệ thành công là số lượt thành công chia cho tổng lượt trong kỳ. Kỳ trống hiện dấu gạch ngang. Lượt lỗi đã khắc phục vẫn thuộc lịch sử thất bại, nhưng ra khỏi danh sách cần xử lý. Chọn một thẻ số liệu để xem lịch sử tương ứng. Nút Tổng quan trong lịch sử giữ lại nguồn và thời gian.

- **Bố cục** cho phép kéo tiêu đề hoặc dùng mũi tên để đổi thứ tự, kéo thanh trượt để chọn chiều rộng và chọn lại thẻ đã ẩn. Bấm Lưu để áp dụng. Điện thoại xếp các thẻ thành một cột.
- **Thiết lập → Bố cục** mở cùng các thẻ. Quản lý có thể chọn Thiết lập bên cạnh Bố cục rồi Sửa bố cục mặc định. Người dùng chọn Dùng mặc định và lưu để bỏ bản riêng. Mẫu chung và lựa chọn riêng theo vai trò mẫu chỉ có hiệu lực trong cùng trình duyệt.
- **Liên kết ứng dụng** mở luồng, mẫu, hồ sơ kết nối và các lượt chạy đúng nguồn. Các chỉ số là dữ liệu thử trong sổ Workflow, gồm lượt chạy từ sổ đặt hàng. Không gọi API thật.
- **Thiết kế luồng** nhận một tệp XLSX hoặc CSV khi thả vào nội dung trang với quyền Quản lý. Giới hạn 2 MB, 100 dòng và vẫn phải xác nhận sau khi xem trước.

## Đường đi nhanh

1. Tại Tổng quan, mở lỗi liên quan DH-052. Xem bước thiếu người nhận, thử lại và kiểm tra số lỗi còn phải xử lý. Lượt cũ vẫn được giữ để đối chiếu.
2. Vào Thư viện mẫu và chọn mẫu Webhook → HTTP. Chọn Sử dụng mẫu, xem trước dữ liệu và chạy thử đến khi thành công. Thao tác chạy thử trong trình thiết kế chưa tạo lượt chính thức trong sổ mẫu.
3. Áp dụng mẫu, tạo sự kiện mẫu từ bản đã phát hành, xem kết quả HTTP mô phỏng trong Lịch sử và số đếm ở Tổng quan. Có thể tạo một lượt chờ rồi chọn chạy tiếp hoặc dừng.
4. Mở bản đang dùng, sửa nội dung. Bản chạy trước đó giữ số phiên bản cũ. Sửa sau khi thử đạt sẽ yêu cầu thử lại. Khôi phục phiên bản tạo một bản nháp.
5. Trong Thiết kế luồng, tải Excel mẫu, chọn tệp, xem trước và nhập. Tệp cần ba cột Tên luồng, Thư mục, Tên mẫu. Mỗi lần nhận 1–100 dòng. Thử nhập lại cùng tệp để kiểm tra chặn trùng. Đổi cột và tải lại trang.
6. Đăng ký ứng dụng trong Kết nối. Dùng đường dẫn dành cho Giám đốc để xem xét. Mở Thiết lập để thử gán vai trò, tuyến duyệt và cách tính điểm. Duyệt ứng dụng chỉ đổi trạng thái hồ sơ mẫu.
7. Chọn Việc của tôi, Bàn giao đơn hàng hoặc Mục tiêu & KPI để mở các màn nghiệp vụ đã có. Mở lại Tự động hóa để quay về bảng điều hành.

## Thao tác và truy cập

- Ctrl K mở tìm kiếm nhanh. Esc đóng hộp thoại. Thay cho kéo thả, có thể dùng mũi tên sắp xếp trong cấu hình.
- Các trang thử dùng `?studio=home`, `flows`, `history`, `library`, `diagram`, `connect` hoặc `settings`. Ví dụ `workflow.html?studio=connect&role=director`. Sơ đồ tự động hóa dùng `studio=diagram`. Khu vực Quy trình dùng `studio=map`. Liên kết thẳng đến thiết lập bố cục là `workflow.html?studio=settings&section=layout`.
- Để xem trình cấu hình cũ của đơn hàng, dùng `workflow.html?tab=automation&classic=1`. Mỗi thiết kế có lịch sử riêng. Dòng nguồn Đặt hàng có thể mở lại phiếu trong sổ đặt hàng.
- Nếu hai thẻ cùng sửa, tải lại thẻ báo xung đột và đối chiếu bản vừa lưu. Để thử lại từ đầu mà giữ nguyên dữ liệu cũ, mở gói trong một hồ sơ trình duyệt riêng. Việc dùng lại dữ liệu khi mở tệp trực tiếp phụ thuộc trình duyệt.

## Cho người phát triển

Mã ở `modules/teamspace/automation`. Trang Next dùng `app/workflow/page.tsx`. Điểm vào trang tĩnh là `scripts/workflow.tsx`. Trình xuất là `npm run preview:static`. Tránh sửa trực tiếp tệp HTML được sinh.

Chạy `npm run lint`, `npm run typecheck`, `npm run build` (gồm `npm test`) và `npm run test:buttons` trong kho mã. Hai tệp `tests/workflow-studio.test.ts` và `tests/workflow-receiver.test.ts` kiểm tra quy tắc cùng bộ nhận cục bộ. Xem giới hạn vận hành trong ASSUMPTIONS.md.

Kiểm thử trình duyệt mở rộng dùng `node tests/browser/workflow-studio.mjs` sau khi xuất trang tĩnh. Bài này dùng Chrome và Playwright có sẵn trong môi trường kiểm tra bên ngoài qua NODE_PATH. Không cài thêm gói vào ứng dụng. Trình kiểm tra mở hồ sơ tạm riêng, chặn yêu cầu mạng HTTP/HTTPS và xóa tệp Excel mẫu do nó tạo sau khi chạy.
