# Tiếp nhận sự kiện VinaKIN

Mã nguồn thử nghiệm cho máy chủ, tách khỏi trang tĩnh. Chưa đăng ký webhook, chưa gửi tin, chưa tạo D1 hoặc chạy trên tài khoản của doanh nghiệp. Không dùng bản trình duyệt làm kho khóa hay nguồn phân quyền.

## Các thành phần

- `worker.ts` là đầu nhận cho một công ty. Dùng môi trường hỗ trợ Node crypto, D1 với `schema.sql`, giới hạn tốc độ theo đường dẫn và IP do lớp biên đáng tin cung cấp. Từ chối yêu cầu khi thiếu binding, khóa hoặc công tắc. Thiếu cấu hình của từng kênh cũng bị từ chối. Tách riêng D1, khóa và tên miền theo môi trường.
- Mỗi binding `QUEUE` chỉ dành cho một công ty. `LIMITER` phải do hạ tầng cung cấp. `ENABLED` chỉ nhận `yes` khi đã được duyệt. `CONFIG` là bí mật máy chủ theo schema trong worker. Dùng khóa công khai và phiên bản khóa của máy chủ nhận. Khóa riêng chỉ đặt trên máy chủ nội bộ. Không sao chép cấu hình vào mã hoặc trình duyệt.
- Website ký dữ liệu nguyên gốc, chấp nhận hai mã khóa khác nhau cho một tài khoản khi xoay khóa. Facebook kiểm tra bắt tay và chữ ký trước khi đọc gói sự kiện. Giới hạn theo danh sách Page. Zalo OA kiểm tra chữ ký theo hợp đồng nội bộ, ID ứng dụng và OA. TikTok trả 503. Zalo cá nhân không có đầu nhận.
- Các sự kiện cùng mã, nguồn, tài khoản dùng một khóa bền vững. Xung đột dữ liệu trả 409. Nội dung mã hóa trước khi lưu. Dấu vết chống trùng giữ tối đa 14 ngày tính từ lần nhận đầu tiên khi bộ hẹn giờ được cấu hình. Luồng đã xử lý xóa bản mã khi xác nhận. Phải cấu hình lịch chạy dọn dẹp và theo dõi số sự kiện chưa nhận bị hết hạn.
- `drain.ts` chạy nội bộ, truyền vào `postgresStore(pool)` hiện có của CRM và ánh xạ tài khoản website sang nguồn GERTIO hoặc ROMADIO do máy chủ quản lý. Chỉ ký xác nhận sau khi kho lưu báo đã ghi hoặc đã có. Chưa gắn lịch kéo hay tài khoản thật. Sự kiện mạng xã hội cần bộ ghi riêng được cấp quyền, nếu thiếu sẽ giữ lại chờ xử lý. Chưa triển khai truy vấn chi tiết lead quảng cáo hoặc tự gửi tin.
- Các lớp trên chưa có kết nối trực tiếp với các nút mô phỏng trong Thiết lập. Luồng trình duyệt ghi riêng vào sổ thử. Biến môi trường và chính sách bảo mật của máy chủ độc lập với vai trò thử.

## Đối chiếu và kiểm tra

Ngày 28/12/2026 đã đọc [hướng dẫn webhook Meta](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/) và [giao diện D1](https://developers.cloudflare.com/d1/worker-api/d1-database/). Trang [webhook Zalo OA](https://developers.zalo.me/docs/official-account/webhook/tong-quan) không cung cấp văn bản đọc được trong phiên kiểm tra. Công thức Zalo hiện chỉ kiểm theo mẫu giả của dự án. Cần kiểm lại bằng mẫu thực được phép trước khi mở kênh.

Chạy `node_modules/.bin/tsx.cmd --test tests/operations-worker.test.ts` trên Windows. Test dùng Request trong tiến trình và SQLite tạm trong bộ nhớ, mô phỏng binding D1. Chưa xác minh với Cloudflare, PostgreSQL, Meta hay Zalo thật.
