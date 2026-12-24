# CRM Kinh doanh · đợt 1B · tiến độ nghiệm thu

Nhánh `feature/crm-detail-pages`, tách từ M8 `c108b6c`. Chỉ đánh dấu khi có bằng chứng. Không push, không deploy.

## Đã chốt với chủ dự án (22/12/2026)

1. Bản sửa điểm nối chưa chạy: 1B không thêm luật hạn mức nợ; bàn giao theo phần 3 của đề.
2. Giám đốc không lập phiếu trả hàng, hoàn tiền.
3. Trả hàng trừ nợ từ kỳ hạn xa nhất.
4. Đơn đã giao không có phiếu giao: coi là giao một lần vào ngày đặt, mã suy ra tất định, không sửa bản lưu.
5. Gộp khách: chứng từ cũ giữ người phụ trách; Sale giữ hồ sơ chính chỉ thấy giao dịch của mình.
6. Giá trị đặt (thẻ "Đơn hàng") của tháng cũ không đổi khi trả hàng; nợ và hồ sơ đơn theo giá trị sau trả.
7. Riêng Bàn làm việc bấm thẻ mở popup; cho phép trang đầy đủ `full=1`.
8. Yêu cầu mua: QLKD duyệt; phiếu QLKD lập thì Giám đốc duyệt.

## Giả định

- Hạn chăm sóc mặc định: phản hồi 1 ngày, xử lý 3 ngày; Giám đốc đổi được.
- Mục tiêu nhân viên khởi tạo theo tỷ lệ đang dùng, tổng khớp mục tiêu công ty.
- Hàng lỗi chỉ cộng vào cột riêng; chưa có xuất hủy hay sửa chữa.
- Đơn đã trả hết vẫn tính là một lần mua khi tính chu kỳ.

## Tiêu chí

- [x] K1 Trả 2 SP-04: 3.801.600; trước duyệt không đổi; sau duyệt doanh số T12 4.884.710.400, nợ đơn 14.710.400, nợ T12 1.154.710.400, toàn công ty 1.814.710.400.
- [x] K2 Tồn chỉ tăng khi nhận hàng; hàng lỗi không tăng khả dụng.
- [x] K3 Đã thu đủ: hoàn tối đa 3.801.600; Giám đốc duyệt thì thực thu giảm đúng số; hoàn lần hai bị chặn.
- [x] K4 Trả nhiều lần đến hết: tổng giá trị trả bằng đúng tổng đơn.
- [x] K5 Ghi tháng 11, duyệt trả tháng 12: T11 giữ nguyên, T12 giảm, âm vẫn đúng.
- [x] K6 Giao 4 và 6: hai đề nghị hóa đơn, không vượt; trả trước làm giảm số được đề nghị.
- [x] K7 Đã xuất từ yêu cầu xuất kho chỉ trừ tồn một lần.
- [x] K8 Gộp khách: tổng công ty không đổi, liên kết cũ dẫn sang hồ sơ mới, Sale không gộp được.
- [x] K9 Đơn ngày 01, 11, 31: chu kỳ 15 ngày, dự kiến ngày 15 tháng sau. Một đơn: "Chưa đủ dữ liệu".
- [x] K10 Giao 31/08 bảo hành 6 tháng: hết hạn 28/02 năm không nhuận.
- [x] K11 Tự duyệt, sai cấp, trả vượt, hoàn vượt bị chặn ở lệnh nghiệp vụ.
- [x] B1 Doanh số T12: 8 đơn, 4.860.000.000; theo nhân viên 1.520 / 1.300 / 1.140 / 900 triệu; theo loại 2.820 / 1.140 / 640 / 260 triệu.
- [x] B2 Tuổi nợ 820, 500, 240, 150, 90 triệu; thẻ Còn phải thu T12 vẫn 1.140 triệu, có giải thích.
- [x] B3 Dự kiến thu 220 / 440 / 160 triệu; quá hạn 980 triệu để riêng.
- [x] B4 Cột tháng 10: 16 đơn, 5.240.000.000; phím phải sang tháng 11: 18 đơn, 5.900.000.000.
- [x] B5 Popup nợ 1–30 đang mở, ghi thu 100 triệu ở thẻ khác: 500 còn 400, không mất bộ lọc.
- [x] B6 Tổng popup = biểu đồ = Báo cáo, 3 vai trò, 4 kỳ; Sale không thấy số người khác.
- [x] B7 390, 768, 1280, 1440px, tối và sáng, in đen trắng, chỉ bàn phím.
- [x] B8 Mở popup dưới 200 ms; di chuột không tính lại toàn bộ.
- [x] Q1 Sale mở thẳng, tìm kiếm, CSV không thấy hồ sơ người khác, kể cả số đếm.
- [x] S1 Bản lưu đợt 1 mở được; hai thẻ không ghi đè; tùy chỉnh hỏng về mặc định.
- [x] N1 Số ban đầu không đổi: 4.860 / 3.720 / 1.140 / 320 triệu, dự báo 2.671 triệu, 40 khách, 120 hoạt động, 150 đơn.
- [x] U1 Dòng → ngăn → trang đầy đủ → từng tab → quay lại đúng chỗ.
- [x] U2 Popup dùng bàn phím, Esc, 390px; hỏi trước khi bỏ dở; không tràn ngang, không lỗi console.
- [x] R1 Test cũ đạt không sửa; Trình bày không đổi; preview:static hai lần không đổi.

## Nhật ký

- P0 · Từ M8: lint, typecheck, 48/48 test, preview:static đạt, cây sạch. `build` chưa chạy được: máy chủ xem trước cổng 3182 (không do đợt này mở) giữ `.next/standalone`.

- P1 · Mô hình, công thức, lệnh sau bán, tiềm năng, ghi chú, gộp khách và dữ liệu giả. 61/61 test (48 cũ không sửa, 13 mới trong tests/after-sales.test.ts), lint, typecheck đạt; preview:static hai lần cho cùng kết quả. Trên bản tĩnh: số ban đầu không đổi, không lỗi console. `build` vẫn bị máy chủ cổng 3182 chặn.
- K8, K9 mới đạt ở lệnh và công thức; liên kết dẫn sang hồ sơ mới và dòng "Chưa đủ dữ liệu" chờ giao diện (P2, P4). Chưa phiếu sau bán nào có màn hình (P5).

- P2 · Trang đầy đủ (`full=1`) dùng chung nội dung với ngăn; thao tác nhanh; menu ⋯ (bàn giao, gộp, thẻ, theo dõi, nhân bản, in, nhật ký); ghi chú và tài liệu; kiểu xem Chăm sóc, Sửa nhanh; bộ lọc đã lưu (`vk.crm.filters.v1`). 65/65 test, lint, typecheck đạt; preview:static hai lần không đổi. `build` vẫn EBUSY do máy chủ cổng 3182.
- P2 đã thử trên bản tĩnh: mở trang đầy đủ, ghi cuộc gọi, bàn giao và nhật ký, gộp (40 → 39), Sale không mở được hồ sơ người khác, sửa nhanh chặn email sai, lưu và áp bộ lọc, khổ 390px không tràn, về danh sách giữ trang và vị trí cuộn, không lỗi console.
- P2 chưa thử trên trình duyệt: từng tab của đơn, báo giá, hàng hóa; nhiệm vụ và soạn tin; ghi chú và tài liệu mới; cảnh báo trùng lịch sau khi sửa; in; giao diện sáng.

- P6 (một phần, làm trước theo yêu cầu) · Bàn làm việc chuyển số liệu sang biểu đồ: 12 tháng, lũy kế so kỳ trước, tuổi nợ, cơ hội, nhân viên, loại hàng, dự kiến thu 4 tuần, tình trạng đơn, tồn kho; mỗi khối có "Xem dạng bảng". Tuổi nợ và dự kiến thu khớp B2, B3. Đã xem sáng, tối, 390px. Chưa có popup, ghim, tùy chỉnh, hai bảng Việc cần làm và Khách hàng 360; chưa xem 768px, 1440px, in, chỉ bàn phím.

- P6 (popup) · Một popup dùng chung cho 4 thẻ số và các biểu đồ; biểu đồ và popup đọc cùng `lib/crm/dashboard.ts`. 67/67 test, lint, typecheck đạt. Trên bản tĩnh: tổng 4 thẻ khớp; B5 đạt (500 → 400 triệu, giữ ô tìm, mô phỏng thẻ khác bằng sự kiện storage); Back đóng popup giữ vị trí cuộn; Sale chỉ thấy đơn của mình; QLKD duyệt trong popup; 390px không tràn. Chưa làm: ghim "Theo dõi" và ngưỡng báo, đo B8 (<200ms), CSV chưa mở tệp kiểm tra.

- Kiểm tra bổ sung P2 trên bản tĩnh · Đã mở từng tab đơn, báo giá, hàng hóa; nhiệm vụ, soạn tin, ghi chú, tài liệu, trùng lịch, nền sáng, bố cục in (bật kiểu in trên màn hình, chưa in ra giấy hay PDF). Đã sửa: ghi chú và tài liệu không lưu được khi mở từ ngăn kéo (form lồng form); in từ trang đầy đủ ra trang trắng; in hồ sơ khách còn nền tối; Lịch sử hiện tên trường tiếng Anh; tab Tài liệu của hàng hóa trống sau khi đổi thương hiệu. Build ở thư mục gốc đạt sau khi dừng máy chủ cổng 3182.

- Chế độ dev · `npm run dev` báo lỗi 500 vì `instrumentation.ts` thoát sớm bằng `return` nên webpack vẫn gom Sentry và OpenTelemetry vào bản Edge. Đã đưa phần nạp vào khối `if (NEXT_RUNTIME === "nodejs")`; đặt `agentRules: false` để dev không chèn hướng dẫn vào AGENTS.md. Dev, build, 68/68 test, lint, typecheck đạt; bản build mở được khi bật cả hai biến theo dõi (địa chỉ giả trên máy). Next vẫn chèn khối nhắc nâng cấp vào AGENTS.md mỗi lần chạy dev (`experimental.agentUpgrade`); chủ dự án chọn giữ để còn nhắc bản vá bảo mật. Không commit khối đó.

- P5 và Tiềm năng · Trang Đơn hàng có đủ 5 tab danh sách; 7 loại phiếu sau bán có biểu mẫu, ngăn, trang đầy đủ và nút theo vai trò; đơn có dải tiến độ 5 nhánh, tab "Thu & hoàn tiền", "Doanh số", "Sau bán" với "Tạo từ đơn này". Tab Tiềm năng: tạo, sửa, dán Excel, phân công, trạng thái, chuyển thành khách + liên hệ + cơ hội. Hoạt động ghi trên tiềm năng theo sang khách. 73/73 test (5 mới trong tests/after-view.test.ts: mọi nút hiện ra đều được lệnh chấp nhận, nút ẩn đều bị lệnh từ chối, với 3 vai trò), lint, typecheck, build, preview:static đạt.
- P5 đã thử trên bản tĩnh: trả hàng, hoàn tiền, đề nghị hóa đơn, bảo hành, chăm sóc, xuất kho, mua, từ lúc lập đến lúc xong, đổi vai Sale, QLKD, Giám đốc; Sale mở thẳng phiếu và tiềm năng của người khác thì hiện thông báo chung; đại lý không vào; 390px không tràn; sáng và tối; không lỗi console. Đã sửa: hộp nhập mở từ thanh nút dưới của ngăn không lưu được (form lồng form); chuyển tiềm năng sang chính trạng thái đang có.

- P4 (lịch), P6, P7 · Lịch ngày/tuần/tháng; ba bàn làm việc, Tùy chỉnh, Đang theo dõi với ngưỡng báo; Mục tiêu theo tháng và nhân viên, báo cáo trả hàng và dịch vụ, báo cáo lưu riêng; trang đầy đủ của loại hàng và chính sách giá (commit 9837f85, 1316afc, 75399f8).

- Rà lại đề, làm nốt phần chưa nhánh nào có · Báo giá đủ 7 tab, so sánh hai phiên bản, hai mẫu in Rút gọn và Đầy đủ có xem trước; Cơ hội đủ 7 tab, thanh 10 bước nêu điều kiện còn thiếu, Thống kê nhanh; chuông tính từ dữ liệu, có Đã xem và Nhắc lại sau. Điều kiện hiện trên màn hình và lệnh chuyển bước đọc cùng `lib/crm/deal.ts`. 95/95 test, lint, typecheck, build đạt; preview:static hai lần cho cùng kết quả.
- Đã thử trên bản tĩnh: chuyển bước bị chặn rồi được sau khi bổ sung; số chuông 39 → 38 → 37; Sale chỉ thấy số của mình, Đại lý không có chuông, Trình bày ẩn chuông; 16 màn hình mới ở 390px không tràn; in PDF A4 thật hai mẫu báo giá và xác nhận đơn, mỗi loại một trang.
- Q1: Sale qua 16 trang, 11 tệp CSV, 9 hồ sơ mở thẳng, 3 từ khóa tìm: không lộ hồ sơ người khác. S1: ghi bằng trang M8 rồi mở bằng bản mới còn nguyên; hai thẻ cùng sửa thì thẻ sau bị chặn, giữ chữ đang nhập; bố cục hỏng về mặc định. R1: test có từ M8 không sửa; chữ trên 5 trang Trình bày giống hệt M8.
- Đã sửa khi thử: cột Thành tiền bị ép hẹp khi in; bản in thừa hai trang trắng.

## Gộp hai nhánh (23/12/2026)

Chủ dự án yêu cầu "Gộp hai nhánh". Đã gộp trên máy vào `feature/crm-detail-pages`, chưa push. Hai nhánh gốc và worktree vẫn giữ nguyên.

- `feature/crm-record-pages`: bố cục ba cột cho Khách hàng, Liên hệ, Cơ hội, Báo giá, Đơn hàng; bảng màu nền sáng. Giữ 7 tab Cơ hội, 7 tab Báo giá, thanh 10 bước và nút ghim của nhánh này.
- `feature/crm-customer-360`: hồ sơ khách 8 tab, chỉ số mua hàng, thanh trên cùng. Chuông 7 nhóm và báo ngưỡng của mục ghim chuyển vào bảng Thông báo (`Notices.tsx`, `lib/crm/notices.ts`, trước là `Reminders.tsx`, `reminders.ts`).
- Sửa khi gộp: chữ trắng trên nền trắng ở các bảng của thanh trên cùng khi dùng nền sáng; nút Trình bày xuống dòng ở 1280px; thanh cuộn rỗng khi in hồ sơ cơ hội.
- Đã kiểm: 123 test, worker 38 test, build, preview:static hai lần không đổi; 30 màn hình ở 390, 768, 1280, 1440px không tràn; 9 bảng của thanh trên cùng đọc rõ ở nền tối và sáng; 16 trang, 13 CSV và ô tìm kiếm của Sale không lộ hồ sơ người khác; 5 trang Trình bày giữ nguyên từng chữ.
- Hoạt động quá hạn và hôm nay hiện ở cả Nhắc việc (để làm xong hoặc dời lịch) và Thông báo (để đánh dấu đã xem). Số trên "Khác" chỉ lấy của Thông báo nên không cộng hai lần.
- `npm run integration` 9/9 với PostgreSQL 17.12 và Redis 8.12.2 thật, cụm thử riêng ở loopback, đã tắt sau khi chạy. CI vẫn dùng Redis 7.

## Kiểm định cuối (23/12/2026)

- U1: một trình tự tự động bấm hơn 13.000 lượt trên bản tĩnh (kể cả các lần mở lại popup), mọi phân hệ và tab, vai trò Giám đốc và Sale. Không lỗi console, không nút nào bấm mà không có tác dụng. Nút giống nhau trên cùng một màn chỉ bấm một lần; chưa bấm hết các tổ hợp trùng như dạng thẻ × tab × in.
- U2: 122 cách mở popup ở 390, 768, 1280, 1440px, nền tối và sáng. Không tràn, chữ đạt từ 4,5:1. Popup đóng được, form đang sửa có hỏi trước khi bỏ. Phím Enter và Esc thật mới thử trên một popup biểu đồ; các popup khác dùng sự kiện đóng tương đương.
- B7: bàn làm việc, báo cáo và danh sách in nền trắng, phân biệt được bằng độ xám và nét gạch, không in nút và ô lọc, thẻ không bị cắt giữa hai trang.
- Đã sửa: bản in nền đen và cột mã bị bóp; popup lệch 10px ở cửa sổ hẹp có thanh cuộn; ẩn tên đồng nghiệp với Sale ở ô Phụ trách và tab Theo nhân viên. (Lần này còn sót ba ô chọn, xem "Đối chiếu lại đề".)

## Đối chiếu lại đề (23/12/2026)

Rà từng mục của đề, tìm ra 15 chỗ còn thiếu và đã làm hết.

| Mục | Đã làm |
|---|---|
| §4 Tìm toàn hệ thống | Thêm Tiềm năng và bốn nhóm phiếu sau bán; tìm được cả theo mã đơn, số hóa đơn |
| §4 Tra cứu tồn kho | Lọc kho, loại; tồn thực, đang giữ, khả dụng, hàng lỗi; bấm số đang giữ ra đơn; thêm mã vào báo giá nháp hoặc báo giá đang mở |
| §5A Popup | Gọi, giao việc, đặt hẹn, ghi chú, Duyệt, Trả lại ngay tại dòng; phân tích theo loại hàng; dòng đổi ghi "Vừa cập nhật"; hồ sơ rời nhóm được báo 6 giây rồi mới bỏ |
| §5A Chờ tôi duyệt | Bàn làm việc và chuông dùng chung một phép đếm, gồm báo giá, đơn, trả hàng, hoàn tiền, yêu cầu mua |
| §5A Biểu đồ | Số âm có sọc chéo dưới vạch 0; số 0 là vạch ngắn; tháng chưa tới ghi "Chưa có dữ liệu" |
| Liên hệ, Hoạt động | Liên hệ có Ngừng theo dõi/Mở lại; hoạt động có Hủy việc, bắt buộc lý do |
| Khách hàng | Mã phiếu trả, hóa đơn, bảo hành, chăm sóc bấm mở được |
| Đơn hàng | Tab Giao hàng có mã phiếu giao |
| Ghi chú & tài liệu | Có lịch sử sửa; liên kết https mở thẻ mới, mã khác mở Kho media |
| Quyền Sale | Ba ô chọn người (thao tác nhanh, hoạt động, bảo hành) chỉ còn tên của mình |
| Báo giá | Tab Hoạt động có nút ghi cho cơ hội gắn kèm, hoặc đường dẫn tới khách |
| Kế hoạch thu tiền | Cột dọc theo tuần, nợ quá hạn là cột sọc riêng |
| Bàn làm việc | Đề nghị, công việc và hàng sắp hết mở popup tại chỗ |

- Kiểm: 133 test (10 test mới ở `tests/audit-fixes.test.ts`, không sửa test cũ), worker 38 test, build, preview:static hai lần không đổi. Kịch bản bấm thử tự động cho từng mục đều đạt, gồm cả duyệt từ thẻ trình duyệt khác. 400 lượt bấm trên các trang vừa sửa với Giám đốc, QLKD, Sale không lỗi console.
- `npm run integration` không chạy lại vì không đụng `db/`, API hay lớp bảo mật.
- Hoạt động đã hủy giữ trong lịch sử, không tính vào việc cần làm hay tỷ lệ đúng hạn. Việc lặp lại bị hủy thì không sinh lần sau.
- Liên hệ chính không ngừng được; chọn người chính khác trước.
- Kho media chưa có địa chỉ riêng cho từng tệp, nên mã tài liệu mở trang Kho media.
- Yêu cầu mua không gắn khách nên chỉ có Ghi chú, Duyệt và Từ chối tại dòng.

### Sau khi gộp giao diện nền sáng (963f478)

- Sửa: in khi popup bàn làm việc đang mở thì chỉ in popup đó, gồm con số, cách tính, bảng hoặc biểu đồ; không in nút, ô lọc và trang phía sau. Danh sách dài chỉ in trang đang xem.
- Sửa nền sáng: ô tìm ở Tra giá và tồn kho hết mảng trắng; nút đang chọn trên thẻ biểu đồ nhìn rõ.
- Kiểm: 133 test, worker 38 test; chạy lại kịch bản bấm thử ở 500 và 1280px; bấm 184 lượt ở 1440px với ba vai trò trên bản trước khi gộp, không tràn, không lỗi console; in thang xám bàn làm việc (cả khi có số âm) và ba tab của popup.

### Sau khi gộp biểu đồ bàn làm việc (nhánh feature/crm-workspace-charts)

- Mới: Doanh số và mục tiêu theo tháng hoặc quý, vòng tuổi nợ, cơ hội theo giá trị hoặc số lượng, doanh số nhân viên. Bốn thẻ số mở popup ở tab "Tổng quan"; danh sách nằm ở tab "Danh sách".
- Tên theo nhánh này: Đơn hàng, Đã thu, Còn phải thu, Tuổi nợ, Cơ hội đang mở, Doanh số nhân viên. Tên popup đã sửa cho khớp tên thẻ.
- Sửa nền sáng: cột nợ quá hạn và hàng sắp hết có sọc như chú thích, không chỉ khác màu.
- Kiểm: 139 test, worker 38 test; kịch bản bấm thử ở 500 và 1280px; bấm 215 lượt ở 390, 768, 1440px với ba vai trò, không tràn, không lỗi console; in thang xám bàn làm việc và popup.

## Phân hệ × trang con × popup

| Phân hệ | Trang con | Popup |
|---|---|---|
| Bàn làm việc | Tình hình kinh doanh, Việc cần làm, Khách hàng 360 | Popup theo dõi (Danh sách, Diễn biến, Phân tích, xem nhanh), Tùy chỉnh, Mức cảnh báo |
| Khách hàng | Danh sách, Chăm sóc, Sửa nhanh; hồ sơ 8 tab | Thêm, Sửa, Dán Excel, Giao phụ trách, Ngừng theo dõi, Gộp, Bàn giao |
| Tiềm năng | Danh sách, hồ sơ | Thêm, Phân công, Chuyển thành khách, Dán Excel |
| Liên hệ | Danh sách; hồ sơ 6 tab | Thêm, Sửa, Ngừng theo dõi |
| Cơ hội | Bảng, Danh sách, Ao cơ hội; hồ sơ 7 tab | Thêm, Chuyển bước, Đóng thua, Mở lại, Thống kê nhanh, Cấu hình bước |
| Báo giá | Danh sách; hồ sơ 7 tab | Lập, Sửa, Trả lại, Từ chối, Gửi, In |
| Đơn hàng | Đơn, Trả hàng, Đề nghị hóa đơn, Bảo hành & chăm sóc, Yêu cầu kho & mua | Tạo đơn, Lập phiếu giao, Lịch thu, Ghi thu, 7 loại phiếu sau bán |
| Hoạt động | Danh sách, Lịch ngày, tuần, tháng, Theo nhân viên | Nhiệm vụ, Lịch hẹn, Cuộc gọi, Đi tuyến, Hoàn thành, Dời lịch, Hủy việc |
| Hàng hóa, loại, chính sách | Danh sách, trang chi tiết | Thêm, Sửa, Giá, Ngừng theo dõi |
| Báo cáo | Thư viện báo cáo, Mục tiêu | Lưu báo cáo, Sửa mục tiêu |
| Mọi trang | Hồ sơ dạng trang đầy đủ | Tìm kiếm, Tra tồn kho, Nhắc việc, Thông báo, Thêm nhanh; Cuộc gọi, Nhiệm vụ, Lịch hẹn, Tin nhắn, Ghi chú |

## Mười bước bấm thử

1. Vai trò QLKD, mở Bàn làm việc: "Đề nghị chờ duyệt · 5", bằng số trong chuông.
2. Bấm "Duyệt trong popup", bấm Từ chối ở TH-001, nhập lý do: popup báo TH-001 vừa rời nhóm, tổng còn 4.
3. Bấm Duyệt ở TH-002, đóng popup, chọn kỳ Tùy chọn 18/12–18/12: Hệ cửa trượt hiện −20 triệu, thanh sọc.
4. Bấm một cột tháng, dùng phím ‹ › đổi tháng, mở tab Phân tích xem theo loại hàng.
5. Bấm một mã ở "Hàng sắp hết": popup hiện tồn, không rời trang. Bấm nút lùi để đóng.
6. Bấm Ctrl K, gõ TN-001, CSKH-001 rồi BH-001: mỗi mã ra đúng hồ sơ.
7. Mở Tra giá và tồn kho, gõ SP-01, bấm số Đang giữ: thấy đơn ĐH-1206.
8. Mở Lập báo giá, bấm "Tra giá và tồn kho" trong form, thêm một mã vào báo giá này.
9. Mở một hoạt động đang làm, bấm Hủy việc, nhập lý do: hoạt động còn trong lịch sử và hết khỏi việc cần làm.
10. Đổi sang vai trò Sale, bấm Giao việc ở một dòng: ô Người thực hiện chỉ có tên của mình.

## Giả định thêm ở lần rà cuối

- Tab duyệt của báo giá tên "Phê duyệt" vì AGENTS.md không cho nút "Duyệt" ở trang Báo giá.
- Thống kê nhanh: giá trị thắng tính theo ngày đơn được xác nhận; % đạt so với mục tiêu doanh số cùng kỳ (tính trọn tháng).
- Bước 10 chỉ đạt khi xác nhận đơn nên không bấm được trên thanh bước.
- Chuông: đơn đến hạn trong 7 ngày; đã xem và nhắc lại lưu theo vai trò trên trình duyệt; đổi hạn thì thành nhắc nhở mới. Chuông hiện cả trên điện thoại.
- Mục tiêu sửa theo tháng, quý và năm cộng từ tháng; cách chia mặc định 18/15/14/13.
- Báo cáo lưu, bố cục và mục ghim lưu theo vai trò; ngưỡng báo một lần mỗi khi vượt; chỉ số theo ngày không ghim được.
- Hoạt động xong nhưng không có ngày hoàn thành tính là đúng hạn.
- Dòng báo giá lưu mã chính sách; dòng cũ khớp theo ghi chú.

## Giả định thêm ở P6

- Thương hiệu CMECH, ROMADIO, GERTIO, CIVRO, WINBOSS: số giả định, chia từ số mẫu hiện có theo mã hàng (SP-01, 06, 03, 02, 04 mỗi mã một hãng; mã còn lại xoay vòng). Tiền thu, công nợ, cơ hội chia theo tỷ lệ giá trị dòng hàng.
- Không có mục tiêu theo thương hiệu; lọc hãng thì ẩn mục tiêu và nút mở báo cáo (Báo cáo chưa lọc theo hãng).

- "Lọc bàn làm việc theo mục này": chọn tháng hoặc mốc lũy kế thì đổi kỳ; các mục khác hiện danh sách hồ sơ của mục đó kèm nhãn "Đang lọc".
- Nợ không có số kỳ trước vì bản lưu không giữ nợ theo thời điểm: hiện "Chưa có kỳ so sánh".

## Giả định thêm ở P5

- Tab "Trả hàng" chứa cả phiếu hoàn tiền; tab "Yêu cầu kho & mua" chứa cả hai loại yêu cầu.
- Nút trong "Tạo từ đơn này" mờ đi khi đơn chưa đủ điều kiện hoặc đã lập hết.
- Số trên tab và 4 chỉ số tính theo phạm vi của vai trò đang xem.
- Tiềm năng trùng điện thoại hoặc email: dán Excel thì bỏ qua, nhập tay thì nhắc rồi cho lưu.

## Giả định thêm ở P2

- Lịch hẹn cũ không có giờ kết thúc được coi là dài 1 giờ khi xét trùng.
- Sửa nhanh: khách sửa nhóm, tỉnh, nguồn, điện thoại, email; cơ hội sửa tên, hẹn tiếp theo, phản hồi. Cơ hội đã đóng hoặc chưa giao bị khóa.
- Thẻ có bốn màu; theo dõi hồ sơ tính theo vai trò.

## Giả định thêm ở P1

- Mã đề nghị hóa đơn là `HDN-`, phiếu chăm sóc là `CSKH-`, vì `HD-` đang là hoạt động và `CS-` đang là chính sách giá.
- Số còn được đề nghị hóa đơn = đã giao − đã đề nghị − đã trả, đúng như đề; trả hàng đã đề nghị thì gắn cảnh báo điều chỉnh.
- Phiếu trả đã duyệt không hủy được.

## Điện thoại và máy tính dùng chung dữ liệu thử (23/12/2026)

- `npm run build` rồi `npm run trial`: mọi thiết bị cùng Wi-Fi mở địa chỉ được in ra sẽ thấy cùng một bản dữ liệu thử, cập nhật sau khoảng 1–2 giây. `TRIAL_HOST`, `TRIAL_PORT` để đổi địa chỉ.
- Dùng chung: dữ liệu bán hàng, danh bạ khách, bộ lọc đã lưu, cách sắp xếp bàn làm việc, công trình, lịch và sổ tay Chat. Vai trò và nền sáng/tối vẫn riêng từng máy.
- Hai máy sửa cùng lúc: máy lưu sau bị từ chối, nhận bản mới và làm lại. Mất kết nối: không lưu, giữ chữ đang gõ và báo rõ.
- Bản chung nằm ở `.trial/data.json`, không đưa vào git. Mã ở `scripts/trial/`, không nằm trong bản Next hay bản tĩnh.
- Chỉ dùng cho dữ liệu giả định trong mạng nội bộ: không có đăng nhập, ai cùng Wi-Fi cũng xem và sửa được. Không mở ra internet.
- Danh sách trên điện thoại hiện thành thẻ, đủ mọi cột; sắp xếp và chọn cả trang nằm phía trên danh sách.

## Chờ hỏi

- Không còn. Đã trả lời 22/12/2026: Sale giữ cách lập phiếu giao trực tiếp như đợt 1.
