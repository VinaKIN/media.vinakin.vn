# CRM Kinh doanh · tiến độ nghiệm thu

Mốc phục hồi `1a97795` trên nhánh `feature/crm-sales-demo`. Chỉ đánh dấu sau khi có bằng chứng. Phạm vi lưu cục bộ, không kết nối ra ngoài.

- [x] D1 Ban đầu tháng 12: doanh số 4.860.000.000; đã thu 3.720.000.000; còn phải thu 1.140.000.000; quá hạn 320.000.000; 8 đơn.
- [x] D2 Cả năm: 150 đơn đã xác nhận, doanh số 51.140.000.000, mục tiêu 53.900.000.000. Quý IV: 16.000.000.000. Từng tháng khớp bảng phần 6.
- [x] D3 Công nợ toàn công ty 1.800.000.000, quá hạn 980.000.000, đủ 5 nhóm tuổi nợ. 12 cơ hội mở 7.920.000.000, dự báo 2.671.000.000. Tỷ lệ thắng 62,5%.
- [x] D4 Sale Hoàng Anh, tháng 12: doanh số 1.520.000.000, còn phải thu 220.000.000; 3 cơ hội mở 2.310.000.000.
- [x] D5 Đúng số lượng: 36 mã hàng, 40 khách, 60 liên hệ, 60 cơ hội, 120 hoạt động. Mọi liên kết giữa bản ghi tồn tại.
- [x] T1 1 × 300.000 + 2 × 650.000, giảm 38%, thuế 8%: 992.000 / 79.360 / 1.071.360.
- [x] T2 SP-20, 1235 × 2415 mm, 3 bộ: 8,94 m², 42.912.000 trước thuế. 600 × 900 mm, 1 bộ: tính 1,00 m².
- [x] T3 Duyệt: bằng ngưỡng, vượt 0,01%, chưa đặt ngưỡng, sửa đơn giá để lách, tự duyệt, sai thứ tự, đổi ngưỡng khi đang chờ.
- [x] T4 Đơn: thu vượt, giao vượt, hai đơn từ một báo giá, hủy trả hàng giữ, combo giữ đúng thành phần, đơn nháp/hủy không tính nợ.
- [x] T5 Chính sách: ngoài hạn, sai nhóm, dưới ngưỡng, chồng chéo; giá đặt lịch; đơn cũ không đổi khi đổi giá.
- [x] T6 Lưu trữ: xung đột hai thẻ, JSON hỏng, đầy bộ nhớ, tải lại vẫn còn dữ liệu, khôi phục mẫu không đụng khách/chat/công trình.
- [x] Q1 Quyền: cả lệnh nghiệp vụ và URL trực tiếp đều chặn đúng 4 vai trò.
- [x] Q2 Tuổi nợ đúng tại ranh giới 30/31, 60/61, 90/91. CSV an toàn. Tổng chi tiết bằng số trên thẻ.
- [x] U1 Từng trang ở 390, 768, 1280, 1440px, nền tối và sáng: không tràn ngang, không chữ đè, không lỗi console.
- [x] U2 Kịch bản phần 10 làm được bằng giao diện ở cả Next.js và business.html, và chỉ dùng bàn phím.
- [x] R1 Toàn bộ test cũ đạt, chỉ thay hai kiểm tra nhãn đã được chủ dự án cho phép. preview:static chạy hai lần, lần hai không tạo thay đổi.

## Nhật ký

Mỗi mốc kiểm tra bằng `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run preview:static`, `npm.cmd run build`. Nhật ký trên máy chạy lưu ở `%TEMP%\vk-sales-check-2212\M*-*.log`.

- M0 · Lưu bản gốc 1a97795. 38 test đạt, lint, typecheck, preview và build đạt sau khi giải phóng tiến trình xem trước giữ thư mục standalone. Đã xem ảnh M0.

- M1 · 44 test đạt. D1–D5, T1–T6 trong tests/sales.test.ts kiểm tra số liệu, giao dịch, xung đột và kịch bản 28.512.000 đ. Lint, typecheck, preview, build đạt. Đã xem ảnh M1.

- M2 · 44 test, lint, typecheck, preview, build đạt. Đã xem ảnh M2. Hai kiểm tra nhãn theo phê duyệt. Xác nhận giao diện Khách hàng không có nhãn ở banner.

- M3 · 45 test, lint, typecheck, preview, build đạt. Ảnh M3 giúp phát hiện lệch số mã hết hàng. Đã sửa và bổ sung test đúng 3 thấp, 2 hết.

- M4 · 45 test và các bước kiểm tra đạt. Đã xem ảnh M4 bảng cơ hội bốn cột. Dữ liệu nhập tiếp tục dùng khóa danh bạ, các trường mở rộng lưu trong sales.

- M5 · 45 test và các bước kiểm tra đạt, đã bỏ import thừa và kiểm lại lint. Ảnh M5 bản thứ hai BG-124 chờ QLKD.

- M6 · 45 test và các bước kiểm tra đạt. Đã xem M6, ĐH-1204 hiển thị đã thu 320 triệu và nợ quá hạn 320 triệu.

- M7 · 45 test và các bước kiểm tra đạt. Đã xem ảnh Bàn làm việc 1440 px. Chrome ngoại tuyến 104 lượt kiểm bố cục, không phát hiện tràn trang hoặc lỗi console.

- M8 · 48/48 test, lint, typecheck, preview và build đạt. Chrome chạy 208 lượt bố cục, 4 vai trò, nhập khách, dán bảng, ghi trùng phiên, tổng 4 KPI, nhãn in và kịch bản bàn phím trên hai bản. Xem ảnh webU2 và webproductslight390. Hai vòng tạo tĩnh cho cùng SHA-256. Xem docs/CRM_ACCEPTANCE.md.

## Sau M8, trước đợt 1B

Ngày 23/12/2026 · Nhánh `feature/crm-m8-links` từ `c108b6c`. Xem [bảng lỗi, kiểm chứng và quyết định còn chờ](CRM_M8_LINKS.md).

- [x] Viết test trước khi sửa tại `89592a3`. Trên M8 có 20 ca thất bại, 3 đối chứng đạt. Sau sửa có 29/29 ca mới đạt.
- [x] Kiểm tra luồng liên kết, bàn giao, phê duyệt nợ, ngừng theo dõi, thẻ chức năng, số liệu D1–D5 và kịch bản 28.512.000 đ. Đã chạy Chrome bản web và tệp tĩnh.
- [x] Lint, typecheck, tạo tĩnh hai lần và biên dịch Next.js riêng đạt.
- [x] Bổ sung theo quyết định chủ dự án. Kiểm thử tại `dd7a42d` có 5 ca thất bại và 1 đối chứng đạt trước sửa, sau sửa đạt 6/6. Cho Sale nhận khách lập lịch và ghi thu, giữ người tính doanh số. Chặn đơn mới và xác nhận nháp với mã ngừng bán, vẫn giao đơn đã xác nhận.
- [ ] Toàn bộ test và build. 82/83 đạt. T4 cũ xác nhận 1.080.000.000 đ khi hạn mức là 500.000.000 đ, thiếu bước QLKD duyệt ngoại lệ. Chủ dự án chốt giữ nguyên test và dữ liệu, báo xung đột. Quy tắc ghi doanh số M8 giữ nguyên.

## KD-QA31 · Kiểm tra liên thông bản thử ngày 31/12/2026

- Dùng cùng một hồ sơ trình duyệt trên cùng tên miền. Tạo nhu cầu ở Marketing, kiểm tra tỉnh thành và người nhận. Nếu thông tin liên hệ trỏ tới nhiều khách hoặc chưa có người phụ trách tương ứng, giữ phiếu để đối chiếu. Không tự gộp.
- Mở Khách hàng → Tiềm năng → Nhu cầu đã bàn giao. Tìm bằng email, điện thoại hoặc mã. Mở phiếu, nhận việc đúng vai trò, trở lại Kinh doanh và chọn Tiếp nhận vào Kinh doanh. Mã có tiền tố MKT-V10 phân biệt với tiềm năng nhập trực tiếp. Bấm lại mở hồ sơ đã nhận. Kiểm tra cuộc hẹn ở Hoạt động → Lịch gọi lại.
- Luồng MKT trên thanh tiến trình thể hiện các bước. Thẻ Marketing trong hồ sơ thể hiện nguồn và chiến dịch. Số cạnh Bán hàng gồm nhiều loại hồ sơ. Mở thẻ để kiểm tra từng số.
- Đơn chưa có hạn mức bán chịu lưu được nháp. Trước khi xác nhận cần Kế toán đặt hạn mức. Sale đề nghị hủy đơn đã xác nhận, người duyệt kiểm tra lý do. Trong khi chờ, tiếp tục giữ hàng và khóa xuất. Khi duyệt hủy, kiểm tra lại cơ hội nếu không còn đơn hiệu lực.
- Sale báo thu. Kế toán kiểm tra chứng từ, xác nhận thu và duyệt xuất. Kho thực hiện giao hàng. Kiểm tra từ chối khi nhập lại cùng chứng từ trên cùng đơn. Giám đốc không mặc định thay các vai trò này.
- Đối chiếu bằng `tests/kd-handoff.test.ts` và `tests/kd-audit.test.ts`. Giữ nguyên số liệu đầu kỳ, đánh dấu đơn ghi doanh số trước khi giao đủ. Ngưỡng duyệt của dữ liệu mẫu không dùng cho nghiệp vụ thật.
- Hai đồng hồ mẫu được ghi rõ ở bảng bàn giao. Chưa có khóa sự kiện chung cho các bộ dữ liệu web cũ. Không ghép hồ sơ chỉ dựa trên số thứ tự. Bộ thử không gửi ra ngoài, không thay thế phân quyền phía máy chủ.

### Kiểm tra lại thu tiền, xuất kho và bàn giao Marketing · 31/12/2026

- Đơn hàng → Thu & hoàn tiền → Báo đã thu. Khi một chứng từ trả nhiều đơn cùng khách, nhập tổng tiền chứng từ và số tiền phân bổ cho từng đơn. Ví dụ 500.000 đ chia 200.000 đ và 300.000 đ. Cả khoản chờ và khoản đã xác nhận đều giữ phần phân bổ. Kế toán kiểm tra lại khi ghi nhận. Phiếu cũ thiếu tổng tiền được coi là đã phân bổ đủ. Đối chiếu thủ công các trường hợp trùng đã ghi trước bản sửa.
- Nếu đảo khoản thu làm vượt hạn mức hoặc phát sinh nợ quá hạn chưa có ngoại lệ hợp lệ, đơn đang chờ giao vẫn giữ hàng. Kiểm tra lại ngoại lệ ở đơn hàng, sau đó Kế toán duyệt xuất lại. Kiểm tra cả giao trực tiếp và theo phiếu.
- Lập lịch thu chỉ dùng phần dư nợ chưa có lịch. Các lịch cũ giữ nguyên cách tính. Trên ĐH-1205, hẹn thêm 100 triệu ngày 19/12 thì ngày 20/12 còn 120 triệu. Tải lại để đối chiếu.
- Khi nhận một phiếu Marketing V10, kiểm tra tổ chức, công trình, phường xã và sản phẩm quan tâm. Tên người liên hệ và tên tổ chức lưu riêng. Không ghi đè khách cũ. Trả phiếu ở thẻ khác rồi thử chuyển khách. Chỉ tiếp tục sau khi nhận lại đúng người. Trường hợp đã chuyển mà nguồn không còn khớp cần đối chiếu, không tự xóa khách.
- Bộ thử dùng kho trình duyệt trên cùng nguồn trang. Không đồng bộ thiết bị hoặc ghi vào hệ thống thật. Dữ liệu đã mất trong lần nhập cũ cần đối chiếu phiếu gốc. Chạy `node_modules/.bin/tsx --test tests/kd-followup.test.ts`. Sau khi sinh trang tĩnh, chạy `node --test tests/browser/kd-followup.test.mjs` với Chrome và Playwright Core như bộ kiểm thử Marketing.
- Kiểm tra hai thẻ bằng cùng lệnh trình duyệt. Bài thử nhận phiếu ở Kinh doanh, mở hộp chuyển khách, trả phiếu ở thẻ Marketing rồi xác nhận ở thẻ đầu. Dữ liệu đã lưu phải giữ nguyên sau tải lại, cả danh sách lẫn hồ sơ đều phải báo chờ bổ sung. Trang và tài sản được đọc từ tệp cục bộ.
