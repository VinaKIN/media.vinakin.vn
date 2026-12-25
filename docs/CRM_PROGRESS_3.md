# CRM đợt 3: nhập liệu, nhập Excel và trung tâm Thiết lập

Bản mô phỏng trên trình duyệt, dữ liệu giả. Không gọi dịch vụ ngoài, không thêm thư viện, không sửa `db/`, `app/api/`, `chatbot-worker/`, `lib/web/` và lớp bảo mật. Dữ liệu nhập vào nằm riêng trên từng máy, người khác mở trang không thấy.

Mở Thiết lập: nút bánh răng, hoặc `business.html#crm-all?tab=Thiết lập`.

## Mốc

| Mốc | Nội dung                                                                                              | Kết quả |
| --- | ----------------------------------------------------------------------------------------------------- | ------- |
| T0  | Đối chiếu, thêm `modules`, `shared` vào `eslint` và `.dockerignore`                                   | Xong    |
| T1  | Ô chọn có tìm kiếm, thêm nhanh khách, giữ nháp, báo lỗi tại ô, cảnh báo trùng                         | Xong    |
| T2  | Khung Thiết lập 28 trang trong 8 nhóm, 18 danh mục                                                    | Xong    |
| T3  | Biểu mẫu 8 loại, dòng hàng, ảnh hàng hóa, phiếu kho nhiều dòng                                        | Xong    |
| T4  | Nhập Excel 8 loại, lịch sử, hoàn tác                                                                  | Xong    |
| T5  | Trường tự thêm, trường hiển thị, 5 mẫu in, chấm điểm, chống trùng, giữ hàng, nhắc việc, luật hẹn ngày | Xong    |
| T6  | Thùng rác, nhật ký, sao lưu, chất lượng dữ liệu                                                       | Xong    |
| T7  | Nghiệm thu N1–N20, tài liệu                                                                           | Xong    |

## Phân hệ và chức năng đã thêm

| Phân hệ        | Đã thêm                                                                                                                                                                           |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bàn làm việc   | Dòng "Dữ liệu cần bổ sung": thiếu điện thoại, thiếu mã số thuế, chưa có người phụ trách. Bấm mở danh sách đã lọc                                                                  |
| Khách hàng     | Biểu mẫu chia nhóm, tối đa 5 địa chỉ giao, liên hệ chính nhập cùng lúc. Chọn nhiều dòng để giao người, gắn thẻ, đổi nhóm. Nhập từ tệp                                             |
| Tiềm năng      | Loại công trình, hệ cửa, diện tích, ngân sách, thời điểm cần hàng. Điểm Nóng, Ấm, Lạnh có giải thích. "Không phù hợp" bắt buộc lý do. Nhập từ tệp                                 |
| Đại lý         | Quy tắc hạng mở từ Thiết lập, giữ liên kết tại chỗ                                                                                                                                |
| Liên hệ        | Xưng hô, chức danh, Zalo, kênh ưu tiên, không gọi, không gửi email. Nhập từ tệp                                                                                                   |
| Cơ hội         | Liên hệ, nguồn, chiến dịch, loại hàng quan tâm. Lý do thua lấy từ danh mục. Nhập từ tệp                                                                                           |
| Báo giá        | Người nhận, cơ hội, công trình, điều khoản, giao hàng, dòng cước, ghi chú nội bộ. Sao chép báo giá. Dán dòng hàng từ Excel                                                        |
| Đơn hàng       | Tạo từ báo giá, cơ hội hoặc đơn cũ (giá và tồn hôm nay). Thông tin hóa đơn, giao hàng. In xác nhận đơn, phiếu giao hàng, đề nghị thanh toán                                       |
| Hoạt động      | Mẫu nội dung có sẵn, kết quả cuộc gọi từ danh mục, chọn điểm đến theo tỉnh                                                                                                        |
| Hàng hóa       | Ảnh, ô chọn đơn vị, thương hiệu, màu, xuất xứ. Cách tính theo m², mét, cây. Phiếu kho nhiều dòng, xem trước tồn. Nhập từ tệp đủ cột                                               |
| Loại hàng hóa  | Mã, mô tả, thuế và đơn vị mặc định, thứ tự hiển thị                                                                                                                               |
| Chính sách giá | Cảnh báo hai chính sách chồng nhau, sao chép, số mã và số khách bị tác động                                                                                                       |
| Báo cáo        | "Chất lượng dữ liệu", "Các lần nhập tệp"                                                                                                                                          |
| Trung tâm AI   | Gợi ý bổ sung dữ liệu thiếu, tiềm năng nóng chưa liên hệ. Không gọi AI                                                                                                            |
| Tất cả         | Thẻ "Nhập khẩu Excel" mở màn nhập của đúng phân hệ                                                                                                                                |
| Thiết lập      | Công ty, showroom và kho, danh mục, mã chứng từ, trường, mẫu in, quy trình, ngưỡng, giữ hàng, mục tiêu, hạng, chia khách, chấm điểm, quyền, bàn giao, nhắc việc, dữ liệu, kết nối |

## Quyền

| Việc                                                        | Giám đốc | QLKD  | Sale                   | Đại lý |
| ----------------------------------------------------------- | -------- | ----- | ---------------------- | ------ |
| Công ty, ngưỡng, quy trình, mẫu in, trường                  | Sửa      | Xem   | Không                  | Không  |
| Danh mục, chia khách, chấm điểm, hạn chăm sóc, bàn giao     | Sửa      | Sửa   | Không                  | Không  |
| Sao lưu, xóa vĩnh viễn                                      | Có       | Không | Không                  | Không  |
| Nhật ký, chất lượng dữ liệu, Thùng rác chung                | Có       | Có    | Không                  | Không  |
| Thông báo, giao diện của mình                               | Có       | Có    | Có                     | Không  |
| Nhập khách, tiềm năng, liên hệ, cơ hội, báo giá, đơn từ tệp | Có       | Có    | Chỉ cho khách của mình | Không  |
| Nhập hàng hóa, tồn kho từ tệp                               | Có       | Có    | Không                  | Không  |

Lệnh ghi tự kiểm quyền, không chỉ ẩn nút.

## Nghiệm thu N1–N20 (25/12/2026)

"Test" là bài kiểm tự động trong `tests/`. "Bấm thử" là chạy `business.html` thật trong trình duyệt. "Edge" là Microsoft Edge với hồ sơ trắng, mở tệp thẳng từ ổ đĩa.

| Mã  | Kết quả | Bằng chứng                                                                                                                                                                                                                         |
| --- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1  | Đạt     | Bấm thử: chữ trên 5 trang Trình bày giống hệt bản `main` trước khi ghép; còn 4.860, 3.720, 1.140, 320 triệu và 40 khách. Danh sách đơn hiện 152 vì đợt 2 đã thêm 2 đơn vào 150 đơn gốc. Test cũ khóa số liệu không sửa dòng nào    |
| N2  | Đạt     | Bấm thử với 3.183 khách giả: ô chọn khách ra kết quả sau 2–13 ms, 20 dòng và nút "Thêm khách mới". Tìm ở danh sách khách 32–55 ms                                                                                                  |
| N3  | Đạt     | Bấm thử, chỉ dùng bàn phím: báo giá 3 dòng SP-05, SP-06, SP-07, thêm khách mới tại chỗ; khách được chọn, 3 dòng còn nguyên                                                                                                         |
| N4  | Đạt     | Test `data-rules`                                                                                                                                                                                                                  |
| N5  | Đạt     | Test `import-sheet`: 940 + 40 + 5 + 15 = 1.000, ghi 980, tệp lỗi 20 dòng. Bấm thử thêm với tệp 998 dòng: kiểm 0,4 giây, ghi 0,4 giây                                                                                               |
| N6  | Đạt     | Test `import-sheet`: 937 vào Thùng rác, 3 giữ lại, 40 về giá trị cũ. Bấm thử hoàn tác tệp 998 dòng: 0,4 giây                                                                                                                       |
| N7  | Đạt     | Test `import-options`                                                                                                                                                                                                              |
| N8  | Đạt     | Test `import-sheet`                                                                                                                                                                                                                |
| N9  | Đạt     | Test `data-rules`                                                                                                                                                                                                                  |
| N10 | Đạt     | Test `settings-pages`. Bấm thử: gộp Facebook vào Zalo, 21 + 3 thành 24 hồ sơ, không còn dòng Facebook                                                                                                                              |
| N11 | Đạt     | Test `data-rules`                                                                                                                                                                                                                  |
| N12 | Đạt     | Test `data-rules`: 55 điểm, đủ bốn dòng giải thích                                                                                                                                                                                 |
| N13 | Đạt     | Test `data-rules`. Bấm thử: KH-101 có đơn bị chặn và liệt kê chứng từ; khách mới vào Thùng rác rồi khôi phục đúng                                                                                                                  |
| N14 | Đạt     | Test `data-rules`, `settings-render`. Bấm thử vai trò Sale: 10 khách của mình, tệp CSV không có tên người khác, chỉ thấy Thông báo và Giao diện                                                                                    |
| N15 | Đạt     | Test `settings-render`, `import-sheet`. Bấm thử vai trò Đại lý: mọi địa chỉ, kể cả Thiết lập và nhập tệp, chỉ hiện Cổng đại lý                                                                                                     |
| N16 | Đạt     | Test `data-rules`: bộ nhớ đầy thì báo rõ, dữ liệu cũ còn nguyên. Màn nhập đo chỗ trống trước khi ghi                                                                                                                               |
| N17 | Đạt     | Test `data-rules`: thẻ sau bị từ chối, không ghi đè. Chưa bấm thử bằng hai thẻ thật                                                                                                                                                |
| N18 | Đạt     | Quét 62 màn ở 390, 768, 1280, 1440px, nền sáng và tối: không tràn ngang, không lỗi console, nút nào cũng có tên. Edge: bấm 342 loại nút trên 40 màn, không nút chết, không lỗi. Chỉ giả lập khổ màn hình, chưa thử điện thoại thật |
| N19 | Đạt     | Edge in ra PDF 5 mẫu, mỗi mẫu 3 dòng và 45 dòng: khổ A4, 1–2 trang, không trang trắng, không cắt dòng, đầu bảng lặp lại, không có ghi chú nội bộ. Chưa thử máy in thật                                                             |
| N20 | Đạt     | Edge mở từ ổ đĩa, in và mở các màn mới: 0 yêu cầu ra ngoài ổ đĩa, 0 lỗi                                                                                                                                                            |

Kiểm mã trên bản đã ghép `main`: 524/524 bài đạt, `typecheck`, `lint`, `build` đạt, `preview:static` hai lần giống nhau. `npm run integration` chưa chạy trên máy vì cần PostgreSQL và Redis thử; đợt này không đụng `db/`. Lần mở hạn chăm sóc cho QLKD (25/12/2026, sau khi đăng `b4ae02e`): 526/526 bài đạt, bấm thử đủ bốn vai trò.

### Số đo

| Việc                                        | Thời gian           |
| ------------------------------------------- | ------------------- |
| Kiểm 2.000 dòng khách (đặc tả: dưới 3 giây) | 1,6 giây            |
| Ghi 2.000 dòng khách                        | 1,8 giây            |
| Mở biểu mẫu đơn khi có 3.183 khách          | 0,6 giây, trước 6,5 |
| Mở Chất lượng dữ liệu khi có 3.183 khách    | 0,4 giây, trước 3,6 |
| Mở Trung tâm AI khi có 3.183 khách          | 0,4 giây, trước 2,6 |

## Mười bước bấm thử

1. Mở Kinh doanh, bấm bánh răng: trung tâm Thiết lập có 8 nhóm. Gõ "nguồn" ở ô tìm.
2. Thiết lập › Danh mục › Nguồn khách: thêm "Hội chợ", rồi mở Khách hàng › Thêm, thấy "Hội chợ" trong ô Nguồn.
3. Cũng trang đó, bấm "Đổi tên, gộp" ở Facebook, gộp vào Zalo. Mở Nhật ký thay đổi, xem dòng vừa ghi.
4. Lập báo giá: gõ `SP-05`, Enter, `SP-06`, Enter. Ở ô Khách hàng gõ một tên mới, chọn "Thêm khách mới", lưu. Hai dòng hàng còn nguyên.
5. Đang nhập dở thì tải lại trang (F5): có dòng "Khôi phục nội dung đang nhập?".
6. Khách hàng › Nhập từ Excel: tải tệp mẫu, điền ba dòng, để một dòng sai số điện thoại. Xem lỗi, sửa tại ô, nhập.
7. Thiết lập › Nhập dữ liệu: bấm Hoàn tác lần vừa nhập. Mở Thùng rác, khôi phục một khách.
8. Thiết lập › Trường tự thêm: thêm "Khu vực giao" cho Khách hàng. Mở biểu mẫu khách, danh sách khách và tệp mẫu, trường mới có ở cả ba.
9. Mở một đơn, bấm In: chuyển qua Xác nhận đơn hàng, Phiếu giao hàng, Đề nghị thanh toán.
10. Đổi Vai trò sang Sale: Thiết lập chỉ còn Thông báo và Giao diện. Đổi sang Đại lý: chỉ còn Cổng đại lý.

Xong thì vào Thiết lập › Sao lưu để về dữ liệu mẫu.

## Giả định, chủ dự án đổi được

**Số ví dụ.** Mọi ngưỡng duyệt, 45 ngày không chăm sóc, điểm và mức Nóng, Ấm trong kho đều là số ví dụ, khác số thật của công ty. Số thật nhập ở Thiết lập của bản dùng nội bộ.

**Quyền**

- Ngưỡng duyệt và quy trình chỉ Giám đốc sửa, theo quyền đang có. Hạn chăm sóc: chủ dự án chốt ngày 25/12/2026 "Cả QLKD", nên Giám đốc và QLKD cùng sửa; chỉ mở đúng mục này.
- Sale mở Thùng rác của mình từ danh sách khách và liên hệ.

**Biểu mẫu và tiền**

- Danh sách từ 12 mục trở xuống dùng ô chọn thường, dài hơn mới có ô tìm.
- "Là cá nhân" là loại hình "Cá nhân".
- Hàng tặng là giảm 100% dòng đó: vẫn trừ tồn và vẫn tính vào ngưỡng duyệt.
- Đặt lại từ đơn cũ không chép mức giảm và hàng tặng.
- Cước hiện ở dòng riêng, không cộng vào tổng. Lịch thu dự kiến chưa ghi công nợ.
- Giá đã gồm thuế được quy về trước thuế khi lưu.
- Bộ cửa chờ quyết định C03, chưa có công thức bóc tách.
- Điện thoại, email, Zalo không đặt được giá trị mặc định.

**Danh mục và thiết lập**

- Đổi tên hoặc gộp một giá trị sửa cả hồ sơ đã đóng, để báo cáo còn một dòng. Tiền và trạng thái không đổi.
- `m²`, năm thương hiệu và hai nguồn web không đổi tên được vì phần tính toán đọc đúng các chữ này.
- Showroom, kho và mã chứng từ chỉ xem.
- Đơn xác nhận trước khi có luật giữ hàng dùng hạn mặc định ban đầu.
- Chia khách nhập tay hoặc từ tệp là tùy chọn, mặc định tắt.

**Nhập tệp**

- Tệp không nhận cột "đồng ý liên hệ" và "liên hệ chính"; hai việc này làm trên màn hình.
- Nguồn và thẻ gán chung chỉ áp cho hồ sơ thêm mới.
- Có hai công cụ: "Nhập từ Excel" của đợt này có lịch sử và hoàn tác; "Nhập Excel" trên từng thẻ (việc 19) ghi thẳng, không hoàn tác được. Chủ dự án chốt ngày 25/12/2026: giữ cả hai.

**Xóa**

- Khách có đơn, báo giá, cơ hội hoặc hoạt động thì không xóa được, dùng "Ngừng theo dõi".
- Khách từ web xóa qua "Xóa dữ liệu cá nhân", không vào Thùng rác.
- Bản sao trước khi nạp chỉ giữ trong lần mở trang đó, kèm một tệp tự tải về máy.

## Việc con người phải làm

- Bấm thử mười bước trên, nhất là trên điện thoại Android và iPhone thật.
- In thử một báo giá và một phiếu giao hàng bằng máy in của công ty.
- Nhập tên, địa chỉ, mã số thuế, logo và tài khoản nhận tiền ở Thiết lập › Công ty. Chưa nhập thì mẫu in ghi "Chưa khai báo".
- Chốt C03 (cách bóc tách bộ cửa).

## Chưa làm

Tạo người dùng và đổi quyền (cần đăng nhập thật), thêm showroom hoặc kho mới, đổi tiền tố mã chứng từ, gửi email, Zalo, SMS, nối web và MISA. Dữ liệu chưa dùng chung giữa các máy.
