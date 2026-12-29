# VinaKIN • Gói xem thử cho máy chủ Linux

Chỉ dùng dữ liệu mẫu. Web máy tính và điện thoại dùng chung bản phát hành. Dữ liệu mới nằm trong từng trình duyệt và có thể mất khi xóa dữ liệu trang. Không nhập thông tin nhân viên, lương, đơn hàng, khóa hoặc tài khoản thật. Tài khoản và phân quyền trong bản này là mô phỏng.

## Chuẩn bị từ mã nguồn

Chạy tại gốc kho trên máy dựng có Git, Node 24, npm và tar. Dùng thư mục đích mới bên ngoài kho. Bước đóng gói kiểm tra phiên bản và toàn vẹn của ECharts, thư viện biểu đồ đã có trong Marketing. Có thể truyền đường dẫn đến echarts-5.4.3.tgz làm đối số thứ hai để đóng gói ngoại tuyến.

    npm ci
    npm run preview:static
    node deploy/tenten/pack.mjs ../vinakin-preview

Nếu nhận gói đã đóng sẵn thì bắt đầu từ bước sau. Không sao chép kho Git hoặc tệp môi trường vào thư mục phục vụ trang.

## Mở ở máy chủ thử

Dùng thư mục của bản mới đã giải nén, có compose.yaml và release.json. Dùng Docker Engine với Docker Compose hỗ trợ --wait. Lưu bản trước ở thư mục riêng. Xác nhận không có dự án khác cùng tên vinakin-preview đang chạy, cổng 3183 đang dành cho bản thử. Không dùng chung địa chỉ với hệ thống chứa dữ liệu thật.

    docker compose config -q
    docker compose up -d --build --wait --wait-timeout 120
    docker compose exec -T web node check.mjs
    curl -fsS http://127.0.0.1:3183/healthz

Kết quả phải có mode preview, mã release khớp release.json và dòng OK. Kiểm tra đầy đủ so khớp từng tệp sau khi nhận qua HTTP. Dịch vụ dùng cổng 3183 trên địa chỉ nội bộ máy. Chỉ cho nhóm thử truy cập qua tên miền HTTPS riêng và lớp xác thực đã được duyệt. Chưa cấu hình đường vào thì chỉ kiểm tra tại máy chủ. Không đổi DNS website hiện tại.

Để thử tại máy phát triển không có Docker, đứng trong thư mục đã đóng gói. Mở cửa sổ lệnh thứ hai trong cùng thư mục để chạy lệnh cuối.

    node -e "process.env.VINAKIN_MODE='preview'; import('./server.mjs')"
    node check.mjs

Trang đầu là /home.html. Dùng /workflow.html?studio=flows để thử nhập lại tệp mẫu và kiểm tra lựa chọn từng dòng. Thử thêm /hr.html, /payroll.html, /business.html, /marketing.html, /marketing-v10.html, /people.html, /settings.html, /chat.html và /v5/permissions.html. Kiểm tra trên máy tính và điện thoại trước khi cho cả nhóm vào.

## Kiểm tra và quay lại bản trước

Xem tình trạng bằng docker compose ps và docker compose logs --tail=60 web. Khi thay phiên bản, chạy lại các lệnh mở ở thư mục mới trên cùng máy. Nếu có lỗi, quay về thư mục bản đã kiểm tra trước đó rồi chạy lại lệnh up với --build --force-recreate --wait và lệnh check. Muốn tạm dừng, chạy docker compose stop web. Đổi bản máy chủ không khôi phục dữ liệu trên thiết bị.

Gói này chỉ phục vụ bản xem thử. Không có máy chủ đăng nhập thật, PostgreSQL, Redis hoặc API ghi dữ liệu. Không đưa tệp .env vào đây. Muốn nghiệm thu hệ thống thật cần một môi trường khác, ứng dụng Next.js, cơ sở dữ liệu và chính sách phê duyệt riêng. Trạng thái /healthz chỉ xác nhận bản web đã đọc đủ tệp khớp mã kiểm tra.
