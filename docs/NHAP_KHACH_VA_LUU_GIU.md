# Nhập khách hiện có, lưu giữ và xóa dữ liệu

**Trạng thái: đã có mã, mặc định tắt.** Chưa nhập khách thật nào. Đã chạy trên PostgreSQL 17.8 thật với 3.183 khách giả định (24/12/2026); chưa chạy với file khách thật. Phần sửa ở N8 (migration 013) cũng đã đạt trên PostgreSQL 17.8 thật.

## Chuẩn bị file

CSV UTF-8, phân cách bằng dấu phẩy, để **ngoài thư mục mã nguồn**. Mở bằng Excel rồi lưu lại có thể làm mất số 0 đầu mã, nên xuất thẳng từ nguồn.

| Cột | Bắt buộc | Ghi chú |
|---|---|---|
| `ma_khach` | Có | Giữ nguyên từng ký tự, tối đa 80. Lặp trong file thì mọi dòng mang mã đó bị từ chối |
| `ten` | Có | Tối đa 160 |
| `dien_thoai`, `email`, `tinh`, `nguon` | Cột phải có, giá trị có thể trống | Tối đa 60, 254, 80, 120. Ô điện thoại được ghi nhiều số, cách nhau bằng `/`, `;`, `,` hoặc xuống dòng: giữ nguyên cả ô, số đầu dùng để tìm trùng. Số dài hơn 16 chữ số thì bị từ chối (`bad_phone`) |
| `phu_trach` | Không | Trùng khớp tên hiển thị trong `crm.web_staff`. Không khớp hoặc hai người cùng tên thì khách chưa có người phụ trách, chỉ Giám đốc thấy |
| `dong_y_muc_dich`, `dong_y_luc`, `dong_y_nguon` | Không | Đủ cả ba mới ghi nhận đồng ý, thiếu thì để "chưa có". Mục đích: `contact`, `drawing`, `dealer_notice`, `marketing`. Ngày dạng `2026-03-01` |

## Chạy

Cần phiên của **Giám đốc** đã được duyệt quyền `customer:import` và `customer:create`. Phiên dài tối đa 10 phút. Cấp hai quyền này ngay trước khi nhập: sửa hồ sơ người dùng của Giám đốc ở trang Người dùng sẽ thu lại chúng.

| Biến | Nội dung |
|---|---|
| `CRM_OPERATOR_TOKEN`, `CRM_OPERATOR_CERT_HASH` | Token và dấu vân tay chứng chỉ của phiên, lấy từ hệ thống đăng nhập |
| `CRM_ISSUER`, `CRM_AUDIENCE`, `CRM_JWKS`, `CRM_DATABASE_URL` | Như ứng dụng web |
| `CRM_IMPORT=enabled` | Chỉ đặt khi ghi |

1. Sao lưu, xác nhận khôi phục được.
2. Chạy thử, không ghi gì: `npx --no-install tsx scripts/import-customers.ts <file.csv> --expect 3183`
3. Đọc báo cáo: `read` = `create` + `match` + số dòng `reject`. Báo cáo chỉ có số dòng và mã khách.
4. Ghi: thêm `--confirm <mã>` của lần chạy thử. File hoặc dữ liệu trong CRM đã đổi thì mã không còn dùng được, phải chạy thử lại.
5. Chạy thử lần nữa: mọi dòng phải là `match`.

Tất cả nằm trong một giao dịch: lỗi ở dòng nào cũng không ghi dòng nào. Khách đã có mã thì giữ nguyên, file không ghi đè. Trùng điện thoại chỉ được nêu (`samePhoneRows` trong file, `phoneInCrmRows` với CRM), không tự gộp. Dòng có nhiều số điện thoại nêu ở `manyPhoneRows`.

Nếu lệnh báo "Chưa xác nhận được kết quả", chạy thử lại: các dòng báo `match` nghĩa là lần trước đã ghi xong.

## Đối chiếu với Drive

Tải CSV từ Drive (`ma_ho_so,phien_ban,trang_thai,gia_tri,thoi_diem`), rồi chạy `npx --no-install tsx scripts/reconcile-dossiers.ts gertio <drive.csv>` (hoặc `romadio`) bằng phiên Giám đốc có quyền đọc `web.dossier`, `web.dealer` và `customer`; thiếu một quyền thì lệnh dừng, vì hồ sơ đã gắn đại lý sẽ bị ẩn và báo nhầm là thiếu. Lệnh báo thiếu ở CRM, thiếu ở Drive, lệch trạng thái, lệch giá trị và không sửa gì. Chưa có phiên thì so hai file CSV với nhau.

## Lưu giữ và xóa

Ở **Khách hàng › Dữ liệu cá nhân** của màn live.

| Mục | Mặc định | Tính từ |
|---|---|---|
| Khách tiềm năng, yêu cầu đại lý chưa duyệt, sự kiện lỗi | 12 tháng | Lần liên hệ cuối: nhận phiếu, nhân viên liên hệ, hoặc lần khách trả lời đồng ý |
| Mã tham chiếu bản vẽ | 30 ngày | Ngày nhận |
| Hạn xử lý yêu cầu xóa | 20 ngày | Ngày ghi yêu cầu |

Đổi mức bằng cách thêm một dòng vào `crm.web_retention` cho tenant. Hạn 20 ngày lấy theo [Nghị định 356/2025/NĐ-CP](https://luatvietnam.vn/dan-su/nghi-dinh-356-2025-nd-cp-quy-dinh-chi-tiet-luat-bao-ve-du-lieu-ca-nhan-422896-d1.html), Điều 5 khoản 4; nghị định còn yêu cầu phản hồi trong 2 ngày làm việc. **Cần người phụ trách pháp lý xác nhận trước khi dùng thật.**

- Đến hạn thì vào danh sách chờ, không tự xóa. Khách hàng và phiếu, yêu cầu đã thành khách hàng không bao giờ vào danh sách này.
- Sửa thông tin một phiếu đại lý thì yêu cầu mở tài khoản đi kèm sửa theo, và ngược lại. Yêu cầu đại lý cũng ghi được lời đồng ý hoặc rút đồng ý.
- Duyệt xóa một người thì xóa luôn nội dung sự kiện lỗi có cùng số điện thoại hoặc email, và ẩn tiêu đề mọi cơ hội tạo từ phiếu web của người đó.
- Khách yêu cầu: Sale ghi, Quản lý hoặc Giám đốc có `web.privacy` approve duyệt.
- Trong lúc chờ duyệt xóa, phiếu đó không chuyển thành khách hàng được. Phiếu đã thành khách hàng thì gửi yêu cầu xóa cho khách đó. Khách đã xóa không nhận thêm phiếu hay đại lý.
- CRM chưa nối đơn hàng và công nợ của phần mềm kế toán với hồ sơ khách. Người duyệt phải tự kiểm tra và tích xác nhận, thiếu xác nhận thì máy chủ từ chối.
- Xóa là thay tên, điện thoại, email, lời nhắn bằng "Đã ẩn danh". Giữ mã khách cũ, tỉnh, đơn, cơ hội, tổng số, lịch sử đồng ý. Không khôi phục được.
- Web gửi lại cùng mã phiếu, hoặc nhập lại file cũ, không đưa dữ liệu đã xóa trở lại.

## Giới hạn

- Ghi chú kèm lần đồng ý không sửa và không xóa được vì là bằng chứng. Không ghi tên hoặc số điện thoại vào đó.
- Bản sao lưu cũ còn dữ liệu đã xóa cho đến khi hết hạn giữ bản sao. Khôi phục thì phải xóa lại, xem [GO_LIVE.md](GO_LIVE.md).
- Dữ liệu ở Drive, Excel, phần mềm kế toán và hai trang web nằm ngoài CRM, phải xóa riêng.
- Người chỉ có trong một sự kiện lỗi thì tìm không ra. Xử lý lại sự kiện đó ở **Kết nối web** trước, rồi tìm lại.
- Sale sửa số điện thoại của khách mình giữ có thể thấy báo "có khách trùng" ngoài phạm vi, dù không thấy tên hay mã. Mỗi lần sửa đều nằm trong nhật ký kiểm toán.
- Khách tạo qua API cũ, chưa có hồ sơ liên hệ, không hiện ở màn này.
- Tên khách được gõ vào tên công trình hoặc tiêu đề đơn, báo giá thì không tự tìm ra. Chỉ tiêu đề cơ hội tạo từ phiếu web được ẩn danh.

## Sổ khách hàng trên bản thật

- **Khách hàng** ở bản đăng nhập có danh sách lưu trong cơ sở dữ liệu, ô tìm, **Thêm khách hàng mới** và **Nhập Excel**. Bản tĩnh không có màn này.
- Sale xem khách mình phụ trách, QLKD xem khách của đội, Kế toán và Giám đốc xem toàn bộ. Chỉ Sale và QLKD đã có đội được thêm khách. Quản trị không xem dữ liệu kinh doanh.
- Mỗi lượt nhập tối đa 5.000 dòng. Trùng mã, điện thoại, email hoặc mã số thuế thì không ghi. Gửi lại cùng một lượt không tạo thêm khách.
- QLKD ghi họ tên Sale cùng đội ở cột Phụ trách để giao khách. Hai người trùng tên thì dòng đó báo lỗi, không tự đoán.
- Cần `db/017_customer_excel.sql` và `db/022_holder_names.sql`. Chạy được sau 016 và 019 trên cơ sở dữ liệu đang có.
