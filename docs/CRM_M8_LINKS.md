# Kiểm tra liên kết hồ sơ sau M8

Ngày 23/12/2026 · Nhánh `feature/crm-m8-links` tách tại `c108b6c`, trước đợt 1B. Phạm vi là bản Kinh doanh lưu cục bộ. Đợt 1B, Marketing, Chat, dữ liệu trình bày và quy tắc ghi doanh số của M8 được giữ nguyên.

## Từ lỗi đến kiểm chứng

Commit `89592a3` chỉ thêm kiểm thử. Chạy trên mã M8 có 20 ca thất bại và 3 ca đối chứng đạt. Sau sửa và bổ sung các ca biên, `tests/sales-links.test.ts` đạt 29/29. Các số trong cột kiểm thử là tiền tố tên ca trong tệp này. Kiểm tra giao diện dùng Chrome với dữ liệu giả định trong hồ sơ trình duyệt tách biệt.

Sau khi chủ dự án chốt quyền thu tiền và điều kiện ngừng bán, commit `dd7a42d` thêm `tests/sales-handover.test.ts`. Trước sửa có 5 ca thất bại và 1 đối chứng đạt. Sau sửa cả 6 ca đạt. Trên giao diện trước sửa, hai nút thu tiền đều vắng mặt và nút xác nhận vẫn cho chốt đơn nháp có mã đã ngừng bán.

| Lỗi | Nguyên nhân | Cách sửa | Kiểm thử và giao diện | Còn lại |
| --- | --- | --- | --- | --- |
| 1. Hủy đơn kẹt ở Thắng | Lệnh hủy chỉ cập nhật đơn | Khi hủy đơn xác nhận cuối cùng, ghi cả lý do và cơ hội mở bước 8 trong cùng lần lưu. Cho đặt lại từ báo giá còn hiệu lực | 01, 08. Hủy, đặt lại, xác nhận, kiểm tra trường hợp còn đơn khác | Giữ các điều kiện hủy của M8 |
| 2. Bàn giao rời hồ sơ | Dùng người trên đơn cho cả quyền xem và chỉ tiêu | Xem trước và bàn giao liên hệ, việc dở, cơ hội mở, báo giá chưa kết thúc và đơn nháp. Sale nhận khách được xem, lập lịch và ghi thu trên đơn đã xác nhận. Doanh số giữ người cũ | 02–02g. KH-104 sang Hoàng Anh có 4 đơn, 1 cơ hội mở, 6 việc, nợ 560.000.000 đ. Lập lịch 20 triệu, thu 10 triệu trên ĐH-1204 còn nợ 550 triệu toàn khách, doanh số vẫn của Đức Huy. Chuyển đi thu hồi quyền | Không cấp thêm quyền giao hàng, hủy thu hay sửa đơn lịch sử |
| 3. Vượt hạn mức | Lúc xác nhận thiếu kiểm tra tổng nợ | Hiện nợ hiện tại, sau đơn, hạn mức và quá hạn. Lưu số và lý do duyệt, QLKD duyệt hoặc Giám đốc duyệt đơn do QLKD lập. Kiểm tra lại lúc xác nhận | 03–03e, T4 bổ sung. Thử hạn mức trống, bằng, vượt, quá hạn, tự duyệt, sửa đơn và phát sinh thêm nợ. Trên giao diện nợ 560 triệu cộng 2.160.000 đ thành 562.160.000 đ | T4 cũ xung đột. Quyền sửa trường hạn mức trên hồ sơ khách vẫn theo M8 |
| 4. Ngừng theo dõi | Thiếu kiểm tra đơn, nợ và hàng chưa giao | Chặn ngừng khách còn nợ hoặc đơn dở. Sau khi quản lý xác nhận ngừng bán, kiểm tra mã và thành phần combo cả khi lưu lẫn lúc xác nhận | 04–04e, 02d. Ngừng SP-04 chặn đơn mới, đơn qua báo giá và xác nhận nháp, vẫn giao ĐH-1208. Kiểm tra SP-05 trong SP-36 | Đạt trong phạm vi kiểm tra |
| 5. Đóng thua vẫn chốt báo giá | Báo giá và cơ hội đổi trạng thái độc lập | Đóng báo giá với lý do “Cơ hội đã đóng”, loại khỏi hàng chờ. Mở lại cần phiên bản mới. Chặn tạo bản khi có đơn hiệu lực và nêu mã đơn | 05–05c. CH-243, BG-123, bản chờ duyệt và hồ sơ cũ | Đạt trong phạm vi kiểm tra |
| 6. Thiếu đường quay lại hồ sơ | Các màn hình chỉ in tên hoặc mã | Dùng RecordLink từ dữ liệu đã lọc theo vai trò. Liên kết theo URL và giữ lịch sử bộ lọc | 06, 06b. Kiểm tra đường dẫn web, tệp, quay lại, tìm kiếm và mở mã ngoài phạm vi | Vai trò trong trình duyệt chỉ phục vụ trình bày |
| 7. Việc không gắn hồ sơ | Dữ liệu mẫu chỉ có mã khách | Gắn hồ sơ cùng khách có trước hoặc cùng ngày, lọc lựa chọn theo khách. Gợi ý cơ hội mở đã phân công thiếu việc sắp tới | 07–07d. Kiểm tra 120 hoạt động, HD-001, HD-002, gắn sai khách và đặt việc mới | Giữ việc ở cấp khách khi thiếu hồ sơ phù hợp |
| 8. Thiếu bước kế | Người dùng phải quay về cơ hội | Hiện “Chuyển bước 8” và “Chuyển bước 9 và xác nhận” theo điều kiện. Nếu xác nhận thất bại thì không lưu bước 9 | 08, 08b, U2 bằng bàn phím. Kiểm tra trước khi bấm vẫn ở bước 7 và 8 | Đạt trong phạm vi kiểm tra |
| Thẻ mở sai chức năng | Đích cố định và mô tả vượt khả năng | Bảng chọn tạo, nhập và sinh từ khách theo quyền. Ghi rõ tính năng minh họa hoặc thiếu dữ liệu | Ba ca Thẻ, thử bộ chọn ở 390, 768, 1280, 1440 px | Nhập bằng cách dán từ Excel cho khách và hàng hóa theo quyền |

## Số liệu và lưu trữ

- D1–D5 đạt. Tháng 12 có doanh số 4.860.000.000 đ, đã thu 3.720.000.000 đ, còn 1.140.000.000 đ, quá hạn 320.000.000 đ. Dự báo 2.671.000.000 đ. Hoàng Anh 1.520.000.000 đ. Có 120 hoạt động.
- [Kịch bản cũ](../TRINH_BAY_CRM.md) chạy bằng lệnh và bàn phím trên web cùng tệp ngoại tuyến. Trước thuế 26.400.000 đ, thuế 2.112.000 đ, tổng 28.512.000 đ. Giao 4, thu 10.000.000 đ, còn 18.512.000 đ. Trước duyệt ghi doanh số, đã thu tháng 3.730.000.000 đ, nợ tháng 1.158.512.000 đ, nợ toàn công ty 1.818.512.000 đ. Sau duyệt ghi doanh số tháng là 4.888.512.000 đ. Trình bày vẫn 4,86 tỷ.
- Mở bản lưu cũ không cần trường duyệt mới. Đã thử bấm lặp và hai thẻ cùng sửa. Kiểm tra phiên bản chặn thẻ có bản lưu cũ. localStorage không cung cấp giao dịch đồng thời giữa nhiều khóa hoặc nhiều máy.

## Chạy lại

Chạy tại thư mục gốc nhánh này bằng PowerShell. Dùng hồ sơ trình duyệt thử riêng khi mở `business.html#crm-workspace` hoặc `/crm/workspace`.

| Lệnh | Kết quả |
| --- | --- |
| `npm.cmd run lint` | Đạt |
| `npm.cmd run typecheck` | Đạt |
| `.\node_modules\.bin\tsx.cmd --test tests/sales-links.test.ts` | 29 đạt |
| `.\node_modules\.bin\tsx.cmd --test tests/sales-handover.test.ts` | 6 đạt |
| `npm.cmd test` | 82/83 đạt, không bỏ qua. T4 thiếu hàng thất bại |
| `npm.cmd run preview:static` | Đạt hai lần với cùng SHA-256 của business.html |
| `npm.cmd run build` | Dừng tại T4 trong npm test |
| `.\node_modules\.bin\next.cmd build --webpack` | Biên dịch riêng đạt, tạo 8/8 trang. Kết quả này không thay thế lệnh build của dự án |

SHA-256 của business.html là `3DDD4EEB8F5122AEFF4D9A890C22E8967072395182FB7F86645D9D446AB36F20`.

## Xung đột được giữ lại theo quyết định của chủ dự án

Tại [T4 thiếu hàng](../tests/sales.test.ts#L342), Sale đặt 500 SP-04 cho KH-101. Tổng gồm thuế 1.080.000.000 đ, vượt hạn mức 500.000.000 đ. Sau khi bổ sung ngày dự kiến, test cũ xác nhận ngay. Quy tắc mới yêu cầu QLKD duyệt ngoại lệ. Ca T4 bổ sung xác minh sau duyệt chỉ giữ đúng lượng tồn thực, không giao quá tồn. Chủ dự án yêu cầu giữ nguyên dữ liệu và test cũ, báo cáo xung đột. Không bỏ qua T4 hoặc nới điều kiện xác nhận để chạy build.

Quyền thay đổi hạn mức của khách và cơ chế ghi doanh số vẫn theo M8. Không triển khai hay đẩy lên kho từ xa.
