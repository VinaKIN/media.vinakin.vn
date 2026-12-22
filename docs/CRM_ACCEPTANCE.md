# Nghiệm thu CRM Kinh doanh VinaKIN

Ngày kiểm tra 22/12/2026. Dữ liệu giả định chốt đến 18/12/2026 theo giờ Việt Nam. Nhánh `feature/crm-sales-demo`, mốc giữ nguyên trạng `1a97795`. Phạm vi là bản tương tác trong trình duyệt. [Hướng dẫn trình bày và kịch bản 10 bước](../TRINH_BAY_CRM.md) · [Tiến độ từng mốc](CRM_PROGRESS.md).

## Đối chiếu

Các kiểm thử D, T và phép tính Q dùng `tests/sales.test.ts`. Kết quả dưới đây áp dụng cho bản cục bộ với bộ dữ liệu giả định ban đầu. Đơn vị tiền là đồng.

| Mã | Kết quả | Bằng chứng |
| --- | --- | --- |
| D1 | Đạt | Tháng 12 có 8 đơn, doanh số gồm VAT 4.860.000.000, thu 3.720.000.000, nợ 1.140.000.000, quá hạn 320.000.000. |
| D2 | Đạt | Đối chiếu từng tháng. Cả năm 150 đơn, doanh số 51.140.000.000 trên mục tiêu 53.900.000.000. Quý IV 16.000.000.000. |
| D3 | Đạt | Nợ theo 5 nhóm lần lượt 820, 500, 240, 150, 90 triệu. Tổng 1.800 triệu, quá hạn 980 triệu. 12 cơ hội mở 7.920 triệu, dự báo 2.671 triệu. Thắng 62,5%. |
| D4 | Đạt | Hoàng Anh có doanh số tháng 12 là 1.520 triệu, nợ 220 triệu, 3 cơ hội mở 2.310 triệu. |
| D5 | Đạt | 36 mã hàng, 40 khách, 60 liên hệ, 60 cơ hội và 120 hoạt động. Kiểm mã tham chiếu và một liên hệ chính trên mỗi khách. |
| T1 | Đạt | Chiết khấu 38% cho hai dòng cho kết quả 992.000 trước thuế, 79.360 thuế, 1.071.360 tổng. Có kiểm tra phân bổ phần lẻ. |
| T2 | Đạt | SP-20 tính 8,94 m² và 42.912.000 trước thuế cho 3 bộ. Ô nhỏ áp tối thiểu 1 m². |
| T3 | Đạt | Thử ngưỡng trống, bằng ngưỡng, vượt 0,01%, sửa đơn giá, tự duyệt, sai thứ tự, đổi ngưỡng khi chờ. |
| T4 | Đạt | Chặn thu và giao vượt, đơn trùng, hủy giải phóng combo, loại nháp và hủy khỏi công nợ. Thử thiếu hàng với ngày dự kiến, giữ theo thứ tự xác nhận và bắt đầu giao một lần. |
| T5 | Đạt | Sai nhóm, ngoài hạn, thiếu lượng, chính sách trùng, giá tương lai và đơn giá đã chốt. |
| T6 | Đạt | Thử thay đổi ở thẻ khác, JSON sai, lỗi ghi do bộ nhớ, nạp lại và khôi phục giữ nguyên khóa khác. Chrome thử lưu liên tiếp hai khách, dán dữ liệu và xung đột phiên bản. |
| Q1 | Đạt trong phạm vi mô phỏng | Kiểm lệnh và URL trực tiếp với Giám đốc, QLKD, Sale, Đại lý. Sale mở được KH-101, bị chặn KH-102 và tạo hàng. Đại lý chỉ được dẫn đến cổng riêng. |
| Q2 | Đạt | Tuổi nợ tại 30/31, 60/61, 90/91. CSV có BOM và xử lý tiền tố công thức. Đối chiếu 12 tháng theo vai trò, cộng lại các dòng dưới bốn KPI trên Bàn làm việc và Báo cáo. Tổng nợ cả năm khi nhóm theo nhân viên khớp 1.800.000.000. |
| U1 | Đạt trong mẫu đã chạy | Chrome trên 13 trang chính ở 390, 768, 1280, 1440 px × sáng và tối × hai bản. 208 lượt kiểm chiều ngang, cắt chữ ở các vùng chính, nhãn và console. Đã xem ảnh đại diện. |
| U2 | Đạt | Next.js và business.html qua quy trình 10 bước bằng bàn phím, mở các đường dẫn hồ sơ theo mã, không gọi lệnh nghiệp vụ trực tiếp. Sau duyệt hiện 4,89 tỷ, 9 đơn, thu 3,73 tỷ, nợ 1,16 tỷ. Trình bày vẫn 4,86 tỷ. |
| R1 | Đạt với ngoại lệ đã duyệt | 38 bài cũ và 10 bài mới đạt. Chỉ sửa hai kiểm tra nhãn trong group.test.ts và presentation.test.ts theo yêu cầu. Hai lượt tạo tĩnh liên tiếp cho cùng SHA-256 trên cả ba tệp HTML. |

## Kiểm tra lại

Thực hiện trong thư mục chứa package.json của vinakin-crm, dùng Node 26.10.0, npm 11.19.1, Next 16.5.3, Chrome trên Windows. Nếu chưa cài gói, dùng `npm.cmd ci` với package-lock.json. Dừng phiên standalone do mình khởi động nếu Windows đang khóa thư mục đích khi build lại.

| Lệnh | Kết quả M8 |
| --- | --- |
| `npm.cmd run lint` | Đạt |
| `npm.cmd run typecheck` | Đạt |
| `npm.cmd test` | 48 đạt, không bỏ qua |
| `npm.cmd run preview:static` | Đạt, tạo lại ổn định |
| `npm.cmd run build` | Đạt, gồm test và Next.js webpack |
| `git diff --check 1a97795` | Đạt |
| `npm.cmd run dev -- --hostname 127.0.0.1 --port 3182` | Lệnh chạy lại khi cổng trống. Lần nghiệm thu dùng server standalone sau build. |

Tệp tĩnh kiểm tra trên ổ đĩa bằng Chrome với hồ sơ tách biệt. Tệp `business.html` có SHA-256 `625B76EF891D282D84C943D7A13C83EF7C424CF6FDA1CB24397E9E86B6BCF8CA`. Rà mẫu khóa, địa chỉ kết nối có mật khẩu, email và số điện thoại trên các tệp thay đổi không phát hiện thông tin thật. Phép rà theo mẫu có giới hạn. Thư mục Nghiem-thu-CRM đặt cạnh gói ZIP có nhật ký kiểm tra và ảnh đại diện. Hướng dẫn chạy thử ở TRINH_BAY_CRM.md.

## Phạm vi thay đổi

- `lib/crm/` thêm sales-model.ts, sales-calc.ts, sales-seed.ts, sales-store.ts. Mọi thay đổi bán hàng nằm trong vk.crm.demo.sales.v1. Hồ sơ nhập ban đầu vẫn dùng khóa danh bạ cũ.
- `components/crm/` thêm useSales.tsx, SalesPage.tsx, SalesUI.tsx, Products.tsx, People.tsx, Quotes.tsx, Orders.tsx, Reports.tsx. Cập nhật Catalog.tsx, CustomerDirectory.tsx, DataTable.tsx, GroupWorkspace.tsx, useGroup.ts.
- `app/` thêm sales.css, cập nhật layout.tsx và crm/[...path]/page.tsx. Cập nhật scripts/preview.tsx, scripts/portable.tsx. Sinh lại business.html và chat.html. Chat dùng hook chung, giữ giao diện riêng. index.html và dữ liệu trình bày cũ giữ nguyên.
- `tests/` thêm sales.test.ts, cập nhật hai kiểm tra nhãn đã duyệt. Tài liệu gồm AGENTS.md, README.md, CRM_TAGS.md, TRINH_BAY_CRM.md, docs/CRM_PROGRESS.md và docs/CRM_ACCEPTANCE.md.
- Dùng `git log --oneline 1a97795..HEAD` và `git diff --stat 1a97795..HEAD` để xem đầy đủ các mốc M0–M8 và danh sách tệp.

## Giả định và giới hạn

- Bản trình bày dùng số cố định. Giao dịch dùng ngày cố định, VND nguyên và diện tích tính đến 0,01 m². Chỉ tiêu của bốn nhân viên chia theo tỷ trọng tháng 12. Kỳ tùy chọn dùng mục tiêu cả tháng có giao nhau. So sánh chỉ dùng kỳ có dữ liệu từ năm 2026.
- Đơn giữ theo thứ tự xác nhận trong từng kho. Số thiếu chờ nhập thêm. Hàng bán chạy lấy 5 mã dẫn đầu theo số lượng bán, chưa chuẩn hóa các đơn vị khác nhau. Mã chưa bán trong kỳ xếp chậm bán. Bậc giảm thử 1% từ 100 triệu và 2% từ 500 triệu, 100.000 đ quy đổi 1 điểm. Chưa áp tự động.
- Báo cáo thời gian cơ hội đo số ngày đang ở bước hiện tại. Chưa có chuỗi lịch sử đầy đủ cho từng bước trước ngày bắt đầu. Bản in kiểm tra bằng chế độ in của Chrome, chưa kiểm máy in vật lý. Kiểm tra kích thước dùng trình duyệt giả lập, chưa chứng nhận WCAG hoặc kiểm mọi tổ hợp hộp thoại trên thiết bị thật.
- Vai trò tự chọn minh họa phạm vi dữ liệu. Người có quyền truy cập trình duyệt có thể đọc và sửa bản lưu. Dữ liệu không đồng bộ giữa tệp, tên miền, tài khoản máy tính hoặc thiết bị. Không dùng cho dữ liệu thật. Lỗi ghi và xung đột có cảnh báo, localStorage không cung cấp giao dịch nhiều khóa. Chỉ khôi phục khi đã đọc cảnh báo.
- Bản này không triển khai đăng nhập thật, PostgreSQL, dịch vụ ngoài, API bán hàng, kế toán, camera, GPS, AI thật hoặc tải tệp. Không kiểm thử hạ tầng Docker, PostgreSQL/Redis hay triển khai máy chủ. Map gốc MISA và chính sách quyền thật còn thiếu nên chưa thể phát hành chính thức.
