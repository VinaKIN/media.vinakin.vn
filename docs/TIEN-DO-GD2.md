# Nhân sự và Chấm công

Mở `hr.html` trong thư mục gốc hoặc `/hr` khi chạy Next.js. Bản dùng thử lưu dữ liệu giả trên trình duyệt đang dùng. Bấm ảnh đại diện trên thanh đầu để đổi người dùng mẫu. Tài khoản đầu tiên là Nhân sự. Chưa có đăng nhập nhân viên, dữ liệu dùng chung, gửi thư hoặc chuyển lương thật. Chế độ nội bộ có xác thực không mở bản mẫu.

## Ba trang dùng thử liên kết với nhau

Từ nút chín ô, trong **Nhân sự & công việc**, chọn **Thông tin nhân sự**, **Workflow** hoặc **Bảng lương**. Các trang tĩnh lần lượt là `people.html`, `workflow.html`, `payroll.html`. Trong Next.js, mở `/people`, `/workflow`, `/payroll`. Chế độ nội bộ có xác thực chưa mở các trang thử.

Menu chín ô dùng chung có ô tìm kiếm không dấu. Chọn **Chỉnh ghim**, chọn ứng dụng để thêm hoặc bỏ, rồi chọn **Xong**. Có tối đa bốn ô. Kéo thả để đổi thứ tự trên máy tính. Trên điện thoại, kéo trong lúc chỉnh hoặc dùng nút mũi tên. Khi dùng bàn phím, đặt tiêu điểm vào ô đã ghim trong lúc chỉnh và nhấn mũi tên trái hoặc phải. Thứ tự được lưu tại trình duyệt theo địa chỉ trang web, chỉ dùng liên kết đang có sẵn trong menu. Nếu trình duyệt chặn lưu, thay đổi chỉ còn trên trang đang mở.

Để thử liên trang, mở cả ba trên cùng địa chỉ và cùng trình duyệt. Chỉ dùng dữ liệu giả định. Ba trang dùng chung sổ mẫu riêng trên thiết bị, không ghi vào Chấm công hoặc Kinh doanh. Khi mở tệp trực tiếp, trình duyệt có thể tách vùng lưu theo từng tệp. Tải lại trang nếu vừa lưu ở tab khác. Chuyển vai trò ở góc trên là thao tác mô phỏng.

1. Vào **Thông tin nhân sự → Thêm nhân viên**. Nhập mã, họ tên, chức danh, kiểm tra bộ phận, ca và ngày vào làm. Mở hồ sơ vừa lưu, xác minh rồi hoàn tất bàn giao. Có thể kéo thẻ trong **Tiếp nhận** để mở bước kiểm tra. Thiết lập cho phép chọn mặc định và bước bàn giao.
2. Vào **Workflow → Thêm nhiệm vụ** bằng vai trò Quản lý. Nhập mã báo giá mẫu, chọn kỹ thuật vừa tiếp nhận, kinh doanh, hạn và điểm. Kéo thẻ sang cột kế bên hoặc mở thẻ bằng bàn phím. Nhập diện tích, kiểm tra người nhận và xác nhận lần lượt tới khi hoàn thành. Không gửi báo giá thật.
3. Tại **Mục tiêu và KPI**, kiểm tra điểm tháng của kỹ thuật. Làm lại vẫn tính điểm gốc một lần. Chuyển sang nhân viên kỹ thuật để đề nghị phát sinh, sau đó chuyển sang Quản lý để duyệt cộng một điểm. Thiết lập cho phép đổi mục tiêu, hạn và số cấp duyệt hủy nhiệm vụ. Không thay đổi trạng thái đơn hàng, kho hoặc tiền.
4. Trong **Bảng lương**, Kế toán thêm dòng theo người và kỳ, kiểm tra công thức, mở **Đối soát nguồn** để kiểm tra bảy tổng mẫu. KPI lấy từ Workflow, các số còn lại do nhập thử. Khi đủ bảy nguồn, đổi sang Giám đốc và chốt phiếu mẫu. Chuyển sang nhân viên để xem phiếu của chính họ. Phiếu đã chốt giữ nguyên khi đổi hệ số. Đây là mô phỏng, không chuyển tiền hoặc phát hành chứng từ.
5. **Nhập dữ liệu** trên từng trang cho phép tải mẫu Excel, đọc XLSX, CSV hoặc dán bảng, ghép cột, xem lỗi và xác nhận. Giới hạn 10 MB, 500 dòng. Không lưu lô có lỗi. Một mã hồ sơ, một nhiệm vụ cho mỗi mã báo giá và một dòng lương cho mỗi người trong một kỳ.
6. **Thiết lập → Bảng lương** dùng công thức mẫu theo thứ tự nhân viên, chức danh, bộ phận. Hiệu suất bằng tỷ lệ lương theo công cộng đơn giá mỗi điểm KPI. Mọi giá trị chỉ dùng để thử. Các nguồn thay đổi cần được kiểm lại trước khi chốt.

## Thử chấm công và duyệt đơn

1. Bấm nút chín ô **Chuyển ứng dụng → Nhân sự** từ Kinh doanh, Chat hoặc Marketing. Mở **Chấm công**. Trên điện thoại, trang này được chọn khi mở Nhân sự lần đầu. Trên máy tính, nút Chấm công nằm ở Tổng quan.
2. Xem bản đồ minh họa, chọn **Công ty** hoặc **Công tác**, bấm **Chấm VÀO**. Khi xác nhận, thử đo lại, xem bán kính, chụp ảnh mẫu. Có thể đổi điểm trước khi **Chấm RA**. Các chấm trên sơ đồ chỉ biểu diễn khoảng cách giả định. Sơ đồ không dùng nền bản đồ địa lý và không hiển thị vị trí trực tiếp của nhân viên.
3. Đổi sang Công tác và nhập một mã công trình phát sinh, ghi lý do rồi gửi. Quản lý vào **Theo dõi trên bản đồ** để lọc theo ngày, đơn vị, điểm và trạng thái. Chọn nhân viên để xem mốc gần nhất, bấm từng mốc để đối chiếu. Ngày chưa chấm sẽ không có vị trí thực hiện. Mỗi ngày chỉ có một cặp Vào/Ra. Phân bổ giờ theo hạng mục riêng trong nhật ký.
4. Mở **Nhóm đề xuất** hoặc **Đơn từ → Tạo đơn** để tra cứu, dùng lại nhóm gần đây, xem phép năm và gửi đơn. Đơn phép năm, không lương và kết hôn có nhắc báo trước hai ngày làm việc. Thông báo muộn vẫn được tiếp nhận. Khi nghỉ từ một ngày có phân công, chọn người nhận và việc bàn giao. Thông tin chứng từ chỉ dùng tên hoặc mã mẫu. Nghỉ kết hôn tối đa ba ngày và con kết hôn tối đa một ngày được tính riêng với phép năm.
5. Chọn **Xin đi trễ** hoặc **Xin về sớm** và nhập giờ dự kiến. Chỉ phần giờ được duyệt mới dùng để đối chiếu. Ví dụ được duyệt đến 08:30, vào lúc 08:45, dung sai bằng 0 thì còn 15 phút cần xem. Ứng dụng không tự phạt tiền.
6. Trưởng bộ phận mở **Phê duyệt**. Bấm **Yêu cầu bổ sung** kèm ghi chú để trả đơn về nháp. Nhân viên chỉnh và gửi lại. Quản lý xin nghỉ chuyển Giám đốc. Đơn nghỉ của nhân viên từ ba ngày làm việc qua hai cấp. Khi trưởng bộ phận vắng, vào **Cá nhân** đặt thời hạn ủy quyền cho Giám đốc xử lý đơn một cấp. Đơn một cấp quá 24 giờ chuyển lên Giám đốc, Nhân sự xem nhắc việc qua chuông. Đơn nhiều cấp vẫn giữ từng người xác nhận. Công chỉ thay đổi khi hoàn tất các bước. Đối với kết hôn, việc xác nhận phục vụ ghi nhận công, có thể yêu cầu bổ sung thông tin.
7. Trong **Báo cáo → Phân tích chấm công**, chọn một trong mười góc xem rồi chọn từng dòng hoặc ô lịch để truy về dữ liệu ngày công. Đếm mốc tại địa điểm và đếm lượt có mặt theo ngày là hai chỉ tiêu riêng.

## Thiết lập nhân sự

Với vai trò Nhân sự hoặc Giám đốc, bấm **bánh răng** giữa chuông và ảnh đại diện trên thanh trên cùng để mở `hr.html#settings`. Trên điện thoại, chọn một mục rồi bấm **Tất cả thiết lập** để quay lại. Tìm theo tên hoặc từ khóa như “GPS”, “tăng ca”, “đi muộn”. Từng mục có đường dẫn riêng, ví dụ `hr.html#settings?section=attendance`. Mở **Hệ thống** để tới Thiết bị hoặc Nhật ký. Trên màn hình dưới 430 px có bánh răng, nút tìm kiếm chung chuyển vào **Menu**.

- **Chấm công, làm thêm, nghỉ, đi trễ và về sớm, làm đơn** dùng chung dữ liệu với chấm công, đơn từ và báo cáo. Nhân sự chọn **Điều chỉnh → Xem tác động → Xác nhận áp dụng**. Kiểm tra số người và ngày cần đối chiếu, đơn làm thêm liên quan, kỳ khóa và giá trị trước, sau. Giám đốc chỉ xem quy định. Hệ thống ghi phiên bản, người sửa, thời điểm áp dụng ngay và nguồn thay đổi, kể cả khi nhập hoặc hoàn tác Excel. Không thay đổi quy định khi có kỳ đang chờ xác nhận.
- **Chấm công** có ba bán kính cho văn phòng, kho/xưởng và thị trường/công trình. Điểm có bán kính riêng dùng giá trị tại điểm. Đổi bán kính, sai số và cờ ngoài giờ chỉ áp dụng cho mốc mới. **Đi trễ và về sớm** cho thử phần phút cần đối chiếu. Thay đổi phép mặc định không cấp lại phép cho hồ sơ cũ. Các cấp duyệt, thời hạn nhắc và điều kiện chụp ảnh giữ nguyên.
- **Biểu mẫu** có mẫu tổng hợp, tải và nhập theo nghiệp vụ được phép. Trang QUY_DINH phân biệt ngày nghỉ lễ với hệ số ngày lễ. Điền hệ số theo phần trăm, bán kính và sai số theo mét. Dùng “Có” hoặc “Không” cho ngoài giờ và làm từ xa. Mỗi ngày lễ một dòng. Nhập chỉ thêm ngày lễ, bỏ ngày ở màn hình Điều chỉnh khi kỳ còn mở. Không dùng Excel để đổi quyền.
- **Người dùng** tra hồ sơ và máy đã đăng ký. **Vai trò** xem phạm vi của năm vai trò mẫu. **Kết nối** đối chiếu mã công trình và mở mục Kết nối ngoài hiện có bên CRM Kinh doanh theo quyền tại đó. **Hệ thống** xem trạng thái dữ liệu, thiết bị, nhật ký, lịch sử nhập và bảng màu. Không tạo tài khoản hay kết nối dịch vụ thật.
- **Nhắc nhở thông minh** áp dụng riêng cho từng người tại chuông. Có thể bật tắt nhắc thiếu mốc Ra, bàn giao, tiến độ đơn cá nhân và thiếu nhật ký hạng mục sau khi ra ca. Nhắc bắt buộc về duyệt đơn, kiểm tra mốc và xác nhận công vẫn hiển thị. Không gửi tin ra bên ngoài.
- **Thùng rác** chỉ nhận đơn nháp của chính người dùng chưa gửi xét duyệt. Chuyển nháp có xác nhận và khôi phục lại trong Đơn từ, không xóa vĩnh viễn. Đơn trả về để bổ sung, đơn đã gửi, mốc công và hồ sơ không có thao tác này. Mọi vai trò nhân viên có thể dùng hai mục cá nhân từ **Cá nhân**.

## Giao diện dùng chung với CRM

Bấm tên hoặc mũi tên của **Quản lý đơn**, **Ca làm việc**, **Chấm công** hoặc **Báo cáo** để mở và thu danh sách con. Mở nhóm khác sẽ thu nhóm trước, giữ nguyên trang, bộ lọc và từ khóa tìm kiếm. Chọn mục con để chuyển trang. Khi thanh bên đang thu gọn, bấm biểu tượng nhóm để mở rộng. Trên điện thoại, mở **Menu** rồi chọn nhóm và mục con. Mục chỉ có một trang được phép xem sẽ mở thẳng trang đó.

Nhân sự dùng cùng màu sắc, phông chữ, thanh điều hướng và thẻ số liệu với **CRM Kinh doanh → Cơ hội bán hàng**. Lần đầu mở Nhân sự dùng nền sáng nếu chưa chọn giao diện. Trên cùng địa chỉ web và hồ sơ trình duyệt, bấm biểu tượng trăng hoặc mặt trời để đổi giao diện cho cả hai ứng dụng. Tùy chọn thu gọn thanh bên cũng dùng chung. **Trình bày** tạm dùng nền tối, nhấn Esc để trở lại.

Trên máy tính, nhấn **Ctrl K** hoặc **⌘ K** để tìm nhân viên và đơn. Trên điện thoại, bấm **Bộ lọc** để mở hoặc thu gọn điều kiện tìm kiếm. Các thẻ lọc đang áp dụng vẫn hiển thị. Bấm **Chấm công** ở thanh dưới để vào ca hoặc ra ca.

## Nhập Excel theo chức năng

Từ mỗi màn hình, chọn **Nhập Excel** hoặc **Excel** trên điện thoại. Mở **Tải mẫu tổng hợp** để lấy `VinaKIN_HR_Master.xlsx`. Tệp có một trang hướng dẫn và 15 trang dữ liệu. Sáu dòng mẫu nối ca KS01, nhân viên NV900, tổ TO01, công trình CT900, lịch ngày mai và phân công PC900. Có thể thử nguyên tệp này trên hồ sơ mẫu mới. Khi nhập tệp riêng, xóa các dòng ví dụ.

1. Chọn, kéo thả tệp XLSX, CSV hoặc TSV, hoặc dán bảng có tiêu đề từ Excel. Dùng UTF-8 với tệp văn bản. Mỗi lô tối đa 10 MB và 2.000 dòng dữ liệu. Chọn những trang cần nhập. Chỉ dùng dữ liệu giả và không đưa tài liệu nội bộ vào bản xem thử.
2. Kiểm tra nguồn từng trang và cột đã ghép. Có thể sửa ô, chọn chỉ thêm, chỉ sửa hoặc cả hai. Sau khi nhập, trình duyệt ghi nhớ cách ghép cho bộ tiêu đề tương ứng. Để mã ở dạng văn bản, nhập giờ HH:mm và ngày dd/mm/yyyy. Lịch phân ca nhận cả bảng ngang có cột đầu là mã nhân viên, mỗi cột tiếp theo là ngày, từng ô là mã ca.
3. Kiểm tra số dòng thêm, sửa, bỏ qua và lỗi. Có thể tải tệp lỗi hoặc bấm số dòng để quay lại sửa. Chỉ ghi khi người dùng xác nhận và cả lô hợp lệ. Nếu dữ liệu thay đổi từ lúc kiểm tra, cần kiểm tra lại. Các bản ghi giống nhau được bỏ qua. Không ghi đè lịch phân ca đã dùng hoặc kỳ công đã khóa.
4. Vào **Lịch sử nhập** để xem kết quả. Người nhập được hoàn tác lô gần nhất trong 7 ngày khi chưa phát sinh thay đổi tiếp theo. Lịch sử và mốc công gốc vẫn được giữ. Tệp nguồn không được tải lên máy chủ. Bản xem thử chỉ ghi các trường được nhập vào trình duyệt.

| Trang tính | Cách xử lý |
|---|---|
| NHAN_VIEN, PHONG_BAN, CA_LAM_VIEC, CONG_TRINH | Nhân sự quản lý hồ sơ, tổ đội thuộc ba nhóm đơn vị mẫu, thêm ca và điểm. Ca đã có cần mã mới khi đổi giờ. |
| PHAN_CA, PHAN_CONG | Nhân sự và trưởng bộ phận trong phạm vi được giao. Phân ca từ hôm nay. Giờ kế hoạch tính theo giờ thập phân. |
| NGHI_PHEP, CONG_TAC, LAM_THEM | Tạo nháp cho chính mình. Chỉ gửi loại đã có quy trình duyệt. Nhân sự nhập số dư phép bằng dòng riêng trên NGHI_PHEP. |
| PHAN_BO_GIO | Nhân viên nhập giờ của mình hoặc Nhân sự nhập theo phân công. Chỉ ghi sau khi đủ mốc hợp lệ, tách giờ nghỉ và không trùng khoảng. |
| CHAM_CONG, DOI_CHIEU | Chỉ so giờ theo nhân viên và ngày. Dùng mã nhân viên hoặc mã chấm công. Nếu có cả hai, phải khớp. Không sinh mốc, ảnh, GPS, công hoặc xác nhận. |
| THIET_BI, QUY_DINH, LICH_BAO_CAO | Đối chiếu trạng thái thiết bị, nhập tham số mẫu hoặc ngày lễ theo quyền, lưu lịch báo cáo thử. Không cấp thiết bị hay gửi thư. |

**Xuất dữ liệu nguồn** lấy bảng đang chọn theo quyền. Phần chấm công chỉ xuất nguồn Excel đối chiếu. Để xuất bảng công đã khóa, dùng quy trình riêng trong Bảng công tổng hợp.

## Công trình và báo cáo

- Trong **Công trình**, mở danh mục, tổ đội và phân bổ. Nhân sự khai báo điểm, QR mẫu, bán kính, thời hạn và tổ. Dùng mã hồ sơ CRM ở hai trường khách và đơn để mở hồ sơ tương ứng nếu đã có. Mã này không tự tạo khách hay đơn hàng.
- Ở **Chấm công → Nhật ký và giờ làm**, chọn ngày đã có đủ hai mốc, chọn hạng mục, ghi khoảng giờ và kết quả. Có thể tách thời gian đo ô cửa, bóc tách, giao hàng, chờ bàn giao hoặc bảo hành. Không nhân đôi ngày công, không tự tính phụ cấp. Ví dụ có thể dùng nhân viên Nhân sự và ngày làm việc liền trước hôm nay trên bộ mẫu mới.
- Chọn **Đối chiếu** để lọc cảnh báo, dữ liệu Excel và giờ chưa phân bổ. Bấm tên để xem công gốc, chọn xác minh hoặc giải trình theo vai trò. Thời gian khác Excel chỉ là tín hiệu kiểm tra. Chi tiết giờ theo công trình nằm trong **Báo cáo → Nguồn lực công trình**.
- Tỷ lệ có mặt hiển thị theo lịch, chỗ trống biểu đồ là ngày không có lịch. Tổng quan có các chế độ 7 ngày, 30 ngày, từ đầu tháng đến ngày cuối đang xem và dạng bảng. Vòng trên đồng hồ là thời gian ca đã trôi qua. Xem 20 mẫu chuyển sắc trong **Thiết lập → Quy định**.

## Thử theo vai trò

1. **Nhân sự** mở **Nhân sự → Nhập Excel**. Tải tệp mẫu, giữ mã dạng văn bản, chọn trang tính, ghép trường rồi kiểm tra. Mã nhân viên đã có sẽ cập nhật. Kiểm tra kỹ số dòng thêm và sửa. Tệp có lỗi chưa được ghi. Chỉ dùng dữ liệu giả.
2. **Ca làm việc** có ca hành chính, kho và khảo sát. Thử khai báo ca mới rồi phân cho một hoặc nhiều người vào ngày mai. Bấm **Bảng phân ca** để đối chiếu theo tuần. Mỗi người có một ca mặc định. Ngày đã có mốc hoặc đã phân công cần được đối chiếu trước khi đổi.
3. **Chấm công** trên điện thoại mở lịch cá nhân, hiển thị Vào và Ra riêng. Chọn địa điểm, mã công trình khi cần, thử GPS hoặc quét mã mẫu, chụp ảnh mẫu và xác nhận. Bản công khai không xin quyền cảm biến, không xác thực danh tính hoặc nhận diện khuôn mặt. QR chỉ bổ sung thông tin điểm. Check-in ở CRM không sinh công.
4. **Ngoại tuyến** trên HTTPS hoặc localhost cần mở trang tĩnh khi có mạng lần đầu. Bản ghi chờ trên trình duyệt được mã hóa, có mã chống trùng. Khi có mạng, mốc đưa vào dữ liệu mẫu để quản lý xem. Nút gửi lại chỉ đồng bộ trong trình duyệt. Mất dữ liệu trình duyệt sẽ mất cả bản chờ.
5. **Đơn từ** hiển thị số phép trước và sau khi gửi. Thử nghỉ từ thứ Năm đến hết sáng thứ Bảy trong tuần không có lễ. Phép khả dụng giảm 2,5 ngày ngay khi chờ duyệt. Thử rút hoặc từ chối để hoàn phép. Từ ba ngày làm việc cần thêm Giám đốc. Đơn nháp chưa giữ phép.
6. **Duyệt** bằng vai trò Trưởng bộ phận ở **Quản lý đơn → Phê duyệt**. Kiểm tra mốc ngoài vùng, GPS yếu, thiếu ảnh, chưa đúng thiết bị hoặc ngoại tuyến. Trao đổi trước khi quyết định. Không tự duyệt. Đề nghị công tác dùng ngưỡng tiền minh họa riêng. Kế toán và Giám đốc kiểm tra theo cấp. Công tác hoàn tất có thể nhập thực chi và mã chứng từ mẫu.
7. **Bảng công tổng hợp** chọn kỳ trước để thử ngay. Nhân sự gửi xác nhận kỳ đã kết thúc khi đủ mốc, đã giải quyết các mục chờ. Đổi sang từng người trong kỳ, chọn lại kỳ trước và xác nhận công cá nhân. Trở về Nhân sự để chốt. Nhân sự và Giám đốc xuất tệp có đánh dấu người xuất. Kế toán xem số công đã chốt. Tệp không gồm số lương.
8. **Báo cáo** cho phép xem theo ngày và đơn vị, người thiếu mốc, đi muộn, về sớm, nghỉ và vắng liên tiếp. Lịch gửi chỉ được lưu thử. **Thiết lập** có chính sách mẫu, máy chấm công và nhật ký hành động. Bấm chỉ số hoặc nhãn đơn vị, ca để xem nguồn.

## Phạm vi và giả định

- Dữ liệu mẫu có một đội quản lý và ba nhóm địa điểm, theo giờ Việt Nam. Số liệu dùng thử gồm giờ nghỉ trưa, phép, dung sai, hệ số và bán kính. Không dùng các số này làm chính sách thật. Cấu hình còn thiếu trên máy chủ sẽ cần báo “Chưa cấu hình”.
- Ảnh, GPS, máy đăng ký và QR chỉ mô phỏng. Mã động mẫu hết hạn sau một phút. Chưa thu ảnh hoặc vị trí thật, chưa có tác vụ lưu giữ và xóa bằng chứng thật.
- Số công minh họa theo số phút hợp lệ trong ca sau khi trừ thời gian nghỉ trưa, cộng phép năm và các ngày kết hôn đã xác nhận. Ngày nghỉ và hệ số cần được Nhân sự chốt trước khi dùng thật. Giờ làm thêm tách theo ngày thường, ngày nghỉ và lễ.
- Dữ liệu trên máy có thể bị thay đổi bởi người quản lý trình duyệt. Nhật ký chỉ thêm qua ứng dụng không thay thế sổ kiểm toán máy chủ. Không nhập hồ sơ thật hoặc dùng tệp xuất để trả lương.
- Bản cài web sử dụng `hr.webmanifest` và `hr-sw.js` riêng cho trang công khai `hr.html`. Tệp tĩnh do `npm run preview:static` tạo. Không lưu các trang CRM, Chat hoặc API vào bộ nhớ dùng khi ngoại tuyến của Nhân sự.

# Đi tuyến và công tác

Trong Kinh doanh, mở **Đi tuyến** (biểu tượng đường nối hai điểm). Quản lý vào thẳng **Theo dõi tuyến**. Sale bắt đầu ở **Tuyến hôm nay**. Vào **Khác** để xem bản đồ, lịch sử, công tác phí hoặc lịch hẹn, cuộc gọi và nhiệm vụ. Trên điện thoại, chọn mục bằng danh sách cạnh nút **Lập tuyến**. Bản xem thử chỉ lưu dữ liệu giả trên trình duyệt và không xin quyền camera hay GPS.

## Tuyến hôm nay

- **Quản lý** mở **Theo nhân viên** để xem mỗi người trên một dòng. Tỷ lệ là số điểm hẹn hợp lệ trên số điểm kế hoạch cả ngày của người đó. Điểm phát sinh hiện riêng, không tăng mẫu số. Bấm tên để xem toàn tuyến hoặc chọn một điểm để mở chi tiết. **Theo giờ** đối chiếu giờ hẹn với giờ đến và rời thực tế.
- **Sale** thấy lịch của mình. Lượt đang gặp đứng đầu, tiếp theo là lịch sắp đến và các điểm đã quá giờ. Bấm **Check-in** khi đến, **Check-out và báo cáo** khi rời. Nếu còn lượt mở từ hôm trước, dùng nút **Mở để Check-out** trước khi bắt đầu lượt mới. Lượt cũ không tính vào chỉ số hôm nay.
- Tìm theo tên khách, điểm ghé, tên nhân viên hoặc tên tuyến, có thể gõ không dấu. Lọc theo khu vực và người phụ trách. Bấm một trong bốn chỉ số để xem những điểm tương ứng, bấm **Bỏ lọc** để trở lại. Danh sách chia 20 dòng mỗi trang. Từ khóa tìm kiếm chỉ giữ trên màn hình hiện tại.
- **Cần xử lý** ưu tiên lượt chờ xác minh, lượt chưa Check-out cần đối chiếu, trùng giờ, thiếu báo cáo, quá giờ hẹn và lịch nhiều tỉnh. Giờ tính theo Việt Nam. Chỉ nhắc quá giờ khi đã qua phút hẹn mà chưa có Check-in. Nhắc Check-out khi có vấn đề bằng chứng, đã đến giờ hẹn kế tiếp hoặc lượt còn mở khác ngày. Cần kiểm tra đồng bộ với nhân viên trước khi kết luận.
- Khi lập và duyệt, hệ thống đối chiếu các tuyến đã duyệt của cùng người. Hai điểm khác tuyến cùng ngày giờ hoặc lịch nhiều tỉnh cần xem lại. Mỗi nhóm giờ trùng và mỗi lịch nhiều tỉnh tính một việc, có thể cùng xuất hiện với cảnh báo của từng điểm. Cảnh báo không tự sửa lịch, duyệt, từ chối hay trừ KPI.
- **Lượt ghé** hiển thị báo cáo, các mốc và bằng chứng theo quyền. Quản lý không tự xác minh tuyến mình tạo hoặc phụ trách. **Khách & bán hàng** mở hồ sơ, cho sao chép địa chỉ để dán vào bản đồ và đối chiếu công nợ nếu có dữ liệu. Tại bản xem thử có thể mở cơ hội, báo giá, lập đơn qua cơ hội hoặc hẹn lại. Bấm **Về lượt ghé** để quay lại đúng điểm trong ngày. Chỉ gắn hồ sơ cùng khách sau khi đã hoàn tất báo cáo. Một hồ sơ chỉ gắn với một lượt ghé.
- **Chi phí** tổng hợp cho cả tuyến. Chỉ nhập mỗi khoản một lần. Có thể thêm chứng từ và mở công tác phí để đối chiếu. Các khoản này không tự ghi lương hay thanh toán.

Bản công khai dùng ngày mẫu và giờ Việt Nam hiện tại, mô phỏng GPS và ảnh. Bản nội bộ dùng dữ liệu được cấp theo phiên, không đọc dữ liệu mẫu. Khi chưa được cấp thông tin công nợ, màn hình báo chưa có dữ liệu. Màn hình không theo dõi vị trí nền và không gửi địa chỉ sang dịch vụ bản đồ.

## Nhập Excel và nối hồ sơ

1. Mở **Tất cả**. Trên mỗi thẻ, bấm tên nguồn để xem dữ liệu hoặc chọn **Nhập Excel**. Các số cạnh tên nguồn là số hồ sơ trong phạm vi được xem. Thẻ báo cáo và gợi ý dùng chung nguồn với các nghiệp vụ. Nhập đơn không tự ghi doanh số, công nợ hoặc khoản thu.
2. Tải mẫu một nguồn hoặc **Mẫu liên kết**. Thay các dòng ví dụ bằng số liệu giả định. Giữ mã và điện thoại ở dạng văn bản. Quản lý có thể nhập chung 11 trang tính gồm loại hàng, hàng hóa, khách hàng, liên hệ, tiềm năng, chính sách giá, phiếu kho, cơ hội, báo giá, đơn hàng và lịch chăm sóc. Sale nhập khách, liên hệ và tiềm năng trong phạm vi cá nhân.
3. Chọn tệp .xlsx, .csv hoặc dán bảng. Giới hạn 10 MB và 2.000 dòng. Kiểm tra các trang đã chọn, tên cột, chế độ thêm hoặc cập nhật. Cần mã riêng cho từng hồ sơ. Ô trống giữ giá trị đã lưu. Lặp mã chứng từ khi có nhiều dòng hàng. Khi thay đổi hàng phải nhập đủ danh sách mới.
4. Bấm **Kiểm tra dữ liệu**. Nếu một dòng lỗi thì cả lần nhập chưa ghi. Có thể tải danh sách lỗi để sửa trong tệp gốc. Kiểm tra giá trị cũ và mới rồi xác nhận. Bấm mã trong kết quả để mở hồ sơ. Nếu dữ liệu đã thay đổi trong lúc kiểm tra, cần kiểm tra lại.
5. Kiểm tra liên kết tại hồ sơ khách và cơ hội. Báo giá và đơn chỉ lưu Nháp. Đơn tạo từ cơ hội có mã do CRM cấp và giữ mã nhập để đối chiếu lần sau. Phiếu kho đã ghi không được ghi đè. Muốn điều chỉnh tồn cần mã phiếu khác, lượng tăng hoặc giảm và lý do.
6. Với **Đi tuyến**, tải mẫu riêng sau khi nhập khách. Một dòng cho một điểm hẹn, dùng chung mã kế hoạch nếu cùng tuyến tuần. Chỉ sửa kế hoạch của mình ở trạng thái Nháp hoặc Trả lại. Khi sửa phải nhập đủ các điểm. Mở kế hoạch để trình duyệt. Excel không thay bằng chứng GPS, ảnh, kết quả ghé hay phê duyệt.

**Giả định**. Mỗi lần nhập thuộc một trong hai nhóm dữ liệu là hồ sơ kinh doanh hoặc kế hoạch đi tuyến. Hai nhóm dùng chung mã khách nhưng lưu riêng để tránh trường hợp chỉ ghi được một phần. Bản xem thử không đồng bộ giữa thiết bị và không dùng dữ liệu thật.

## Theo dõi nhân viên

Chọn ngày hẹn, khu vực và nhân viên. Tìm theo tên không dấu hoặc mã hiển thị. Bảng **Danh sách** cho biết trạng thái, số điểm đã đến trên tổng số hẹn, số lượt hợp lệ và mốc gần nhất. Trên điện thoại, mỗi người một thẻ. Chọn một người để mở lộ trình. Các bộ lọc tách người đang gặp khách, có lượt cần kiểm tra, đã rời điểm và chưa ghé. Nhân viên chưa được giao tuyến có nhãn riêng trong danh sách.

- **Lộ trình** hiển thị các điểm thuộc tuyến đã duyệt hoặc đã kết thúc. Mở điểm để xem hồ sơ, đối chiếu giải trình và xác minh theo quyền.
- **Sơ đồ** hiển thị mốc gần nhất hoặc lịch hẹn đầu tiên trên sơ đồ minh họa ở bản công khai. Bản nội bộ cần chọn nhân viên và nhập lý do mới mở được các mốc đã ghi. Mỗi lần mở đều ghi nhật ký. Chế độ này không tải ảnh kèm tọa độ. Các đường nối chỉ cho biết thứ tự các mốc.
- **Hình ảnh** tập hợp ảnh đến và ảnh rời theo bộ lọc. Mở bằng chứng cần lý do và quyền riêng. Mỗi điểm đã check-in tính một lần vào số đã đến. Chỉ tính hợp lệ sau khi check-out, có báo cáo và đã xử lý ngoại lệ nếu cần.

## Thử quy trình đi tuyến

1. Lập tuyến tuần, chọn khách và điểm hẹn, lưu và trình. Đổi sang quản lý khác người lập để duyệt hoặc trả lại kèm lý do.
2. Quay lại người đi tuyến. Chọn **Check-in** ở điểm đã duyệt và ghi ảnh mẫu. Chọn **Check-out và báo cáo**, ghi ảnh rời điểm và kết quả làm việc.
3. Thử tình huống GPS yếu hoặc thiếu quyền. Nhập lý do, hoàn tất báo cáo rồi chuyển sang quản lý để xác minh. Lượt chờ và lượt bị từ chối không tính vào kết quả.
4. Từ lịch sử ghé thăm, gắn hồ sơ cùng khách. Tạo đơn vẫn đi qua quy trình của cơ hội. Thêm chi phí và chứng từ trên tuyến, hoàn tất báo cáo cuối chuyến.
5. Đối chiếu số liệu theo tuần, nhân viên và khu vực. Sơ đồ nối theo giờ hẹn của từng tuyến. Không có lịch sử di chuyển liên tục.

## Bản nội bộ

Mã nội bộ mặc định tắt. Migration `014_visits.sql` bổ sung cấu trúc mới, không thay đổi chấm công và không cấp quyền cho nhân viên. Chỉ triển khai sau khi chốt thông báo, thời hạn lưu, quyền theo vai trò và quy trình xử lý dữ liệu. Phải cài lịch dọn bằng chứng hết hạn. Chi phí chốt tuyến tạo yêu cầu đối chiếu, không tự chi tiền. Tạo và đối chiếu giao dịch kinh doanh phụ thuộc dữ liệu liên kết CRM có thẩm quyền.

Đã có kiểm thử quy tắc tại `tests/visits.test.ts` và kiểm thử PostgreSQL tại `tests/visits.integration.ts`. Trước vận hành cần thử trên thiết bị thật, bao gồm mất mạng, thu hồi quyền và chụp tại điểm hẹn.
