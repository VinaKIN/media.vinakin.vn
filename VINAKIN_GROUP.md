# VinaKIN Group · Hướng dẫn chạy thử

Mở [Bàn làm việc](business.html#crm-workspace). Nút chín ô mở CRM Marketing, CRM Kinh doanh và VINAKIN CHAT. Cổng đại lý và Kho media nằm trong Bàn làm việc. Mười ba mục gốc giữ nguyên thứ tự. Thiết kế & Thẩm mỹ vẫn nằm trong CRM Kinh doanh. [VINAKIN CHAT](chat.html) là ứng dụng có giao diện riêng ở /crm/chat hoặc tệp chat.html. Chỉ nút chín ô dùng để chuyển ứng dụng. Không thêm slug vào 34 thẻ.

## Giao diện sáng và tối

Dùng nút mặt trời hoặc mặt trăng trên thanh trên cùng. Khi mở cùng địa chỉ máy chủ trong cùng hồ sơ trình duyệt, CRM Marketing, CRM Kinh doanh và VINAKIN CHAT ghi nhớ lựa chọn và cập nhật giữa các thẻ. Khi chưa có lựa chọn, toàn bộ CRM Kinh doanh dùng nền xanh navy của Bàn làm việc, kể cả trang nhập liệu và các thẻ chức năng. Chat mặc định dùng nền xanh đậm. Chế độ trình bày luôn dùng nền navy và giữ nguyên lựa chọn trước đó khi thoát.

Khi mở trực tiếp các tệp HTML, trình duyệt có thể lưu tùy chọn riêng cho từng tệp. Để trình diễn đồng bộ, nên mở ba ứng dụng từ cùng máy chủ qua nút chín ô.

## VINAKIN CHAT · Nhóm và người ngoài

Chỉ có ở bản mô phỏng và bản dùng thử. Chế độ xác thực giữ hộp thư cũ, chưa có nhóm.

- Chọn mình là ai ở góc phải trên. Nhân viên tạo được nhóm và chat riêng; đại lý thì không.
- Người tạo là trưởng nhóm. Trưởng nhóm và phó nhóm thêm người, tạo mã QR, duyệt, xóa, chặn. Phòng công trình do Sale phụ trách làm trưởng nhóm.
- **Mã QR**: chọn hạn và số người được vào. Người ngoài quét bằng Zalo hoặc camera, điền tên, chờ duyệt, rồi chỉ vào đúng phòng đó. Họ không thấy tin Nội bộ và tin gửi trước lúc được duyệt.
- Mời người ngoài từ phòng công trình sẽ tạo một nhóm riêng gắn với công trình, để hồ sơ và lịch sử duyệt không lộ ra.
- Thẻ khách, báo giá, đơn, hàng hóa chỉ gửi ở phạm vi Nội bộ. Người không có quyền xem hồ sơ thì thấy "Bạn không có quyền xem hồ sơ này".
- Trên điện thoại, nút Quay lại đóng lớp đang mở trước, về danh sách, rồi mới rời Chat.
- **Ảnh, tệp, ghi âm** gửi được ở mọi phòng, kể cả trang người ngoài. Mỗi tin tối đa 9 tệp, mỗi tệp 10 MB, ghi âm 2 phút. Ảnh được thu nhỏ và bỏ thông tin vị trí của máy trước khi gửi. Không nhận tệp chạy được như HTML, SVG, EXE.
- Bản HTML tĩnh giữ tệp trong trình duyệt đang dùng (IndexedDB `vk.chat.files.v1`), người ở máy khác không thấy. Bản `npm run trial` giữ ở `.trial/tep` trên máy chủ thử, mọi máy cùng xem. Thu hồi tin là xóa luôn tệp.
- **Danh thiếp**, **Vị trí công trình** (địa chỉ từ hồ sơ, không dùng GPS) và **Phiếu đo ô cửa** gửi được cả hai ngăn. Phiếu đo chỉ để trao đổi, không đổi báo giá.
- **Giao việc có hạn** và **Xin duyệt nhanh** luôn ở phạm vi Nội bộ. Xin duyệt nhanh không thay bước duyệt giá, công nợ trong CRM, chỉ người được hỏi trả lời, từ chối phải có lý do, đã trả lời thì không thu hồi được.
- Khuôn dữ liệu của các loại này ở `lib/group/chat-parts.ts`. Loại mới muốn ra tới người ngoài phải thêm tay vào `guestPart`.
- Quy tắc và quyền nằm ở `lib/group/chat-rooms.ts` (`applyRoom`). Màn hình, trang người ngoài và máy chủ thử cùng gọi hàm này. Nhóm lưu ở `vk.chat.rooms.v1`, tùy chọn từng người ở `vk.chat.prefs.v1.<người>`, nháp ở `vk.chat.device.v1`.

### Khi chạy `npm run trial`

- Mỗi máy của nhân viên nhập mã một lần. Mã nằm ở `.trial/ma-nhan-vien.txt` trên máy chủ thử, không vào kho mã. Đổi nội dung tệp rồi chạy lại thì mọi máy phải nhập mã mới.
- Người chưa nhập mã chỉ mở được `/crm/moi`. Trang này lấy tin qua `/__sync/guest`, máy chủ chỉ trả một phòng, không trả dữ liệu chung.
- Phải tạo mã QR khi đang mở Chat bằng địa chỉ Wi-Fi. Người ngoài mạng Wi-Fi chưa vào được cho tới khi có tên miền và máy chủ.
- Chưa có: Zalo OA, thông báo đẩy, gọi thật, đăng nhập từng người.

## VINAKIN CHAT 2.4 · Thông tin hội thoại

Mở [Villa Hồ Tây](chat.html?view=00000000-0000-4000-9000-000000000001&panel=details) trong bản ngoại tuyến. Với Next.js, dùng `/crm/chat?view=00000000-0000-4000-9000-000000000001&panel=details`. Từ Trang chủ cũng có thể chọn Tin nhắn, mở phòng và bấm biểu tượng thông tin. Trên màn hình rộng, kéo mép trái hoặc dùng phím mũi tên trên đường phân cách để điều chỉnh chiều rộng.

### Trình diễn trong phòng

1. Ở vai trò Giám đốc, mở thẻ **Sức khỏe công trình** để xem từng khoản trừ từ 100. Việc trễ hạn, mẫu chờ duyệt, bản vẽ bị thay thế, yêu cầu đối chiếu và hạn bảo vệ dựa trên dữ liệu mô phỏng. Số việc phụ thuộc vào vai trò đang dùng.
2. Vào **Trợ lý AI** để xem diễn biến kể từ mốc đã đánh dấu. Bấm một dòng tóm tắt để về tin nguồn. Chọn **Theo dõi yêu cầu** để chép tin của đại lý vào danh sách riêng. Đánh dấu hoàn thành hoặc tạo việc. Đây là bản tóm tắt theo quy tắc, không gọi AI bên ngoài.
3. Mở **Thiết kế**, chọn hình mẫu để so sánh, phóng to, xem sơ đồ mặt đứng hoặc đánh dấu một vị trí và lưu ghi chú. Phương án A lấy thông số của mẫu đã trình. B là phối cảnh minh họa để đối chiếu, không có hiệu lực duyệt. Sơ đồ không phải bản vẽ sản xuất. Khi có thêm lần trình mẫu, bảng so sánh hiển thị thông số hai lần gần nhất.
4. **Xem và duyệt** kiểm tra vai trò, cấp duyệt, hạn bảo vệ và phiên bản. Chỉ Duyệt mẫu và Trả mẫu thay đổi luồng phê duyệt. Lý do trả mẫu thuộc lịch sử công trình có đại lý xem. Bốn lựa chọn còn lại ghi ý kiến vào luồng nội bộ, không tự cấp quyền, duyệt mẫu hoặc gửi lịch hẹn. Nếu chỉ trình diễn, đóng cửa sổ trước khi xác nhận để giữ trạng thái ban đầu.
5. Trong **Công việc** có thể giao việc, mở lịch họp, cập nhật hoặc đánh dấu xong. Mở Maison Đà Nẵng để xem tab **Tài chính**. Lịch thanh toán minh họa được tính theo giai đoạn đơn hàng với ba đợt 40%, 40%, 20%. Đại lý không thấy lịch thu tiền nội bộ. Không sử dụng số liệu này làm chứng từ.
6. **Tài liệu** liệt kê phiên bản đã chia sẻ và thông tin tệp được phép xem. **Thành viên** hiển thị vai trò, tên giả định và sơ đồ phối hợp. **Lịch sử** lọc các quyết định hoặc tin đã lưu. Nút mở rộng cho phép xem báo cáo và mở hộp thoại in của trình duyệt để lưu PDF.

### Thao tác trong hội thoại

- Chọn dấu ba chấm cạnh tin (điện thoại: chạm vào tin) để thả cảm xúc, trả lời, sửa, thu hồi, ghim, chuyển tiếp, giao việc, nhắc hẹn hoặc chốt quyết định. Trả lời một tin nội bộ luôn giữ phạm vi nội bộ.
- Gõ `/` trong ô soạn để xem 10 lệnh. Thử `/tomtat`, `/ruiro`, `/viec Đối chiếu màu khung`, `/duyet`, `/lich`, `/hop`, `/banve`, `/baogia`, `/congno`, `/baocao`.
- Cuộc gọi là mô phỏng. Ghi âm cần trình duyệt cho phép micro và địa chỉ https; khi thiếu, chọn tệp ghi âm có sẵn. Ảnh, tệp, ghi âm không gửi ra dịch vụ bên ngoài. Trình duyệt có thể chặn quyền thiết bị hoặc lưu trữ khi mở tệp trực tiếp.
- Sổ tay `vk.chat.hub.v1.<mã phòng>.<vai trò>` lưu dấu trang, ghim, biểu cảm, yêu cầu và ghi chú riêng trên trình duyệt demo. Không dùng cho dữ liệu thật. Các thao tác mới không mở quyền API cho người chưa xác thực.

## VINAKIN CHAT · Không gian làm việc

Mở [Chat](chat.html) hoặc đường dẫn `/crm/chat`. Trang chủ lấy các số đếm trực tiếp từ bốn công trình mẫu, quyết định phê duyệt và lịch theo vai trò. Khi mở từ đường dẫn có tham số `?view=<mã công trình>`, Chat vào ngay hộp thư. Dùng **Tất cả** để mở danh mục, kể cả trên điện thoại. Mười lăm mục của Chat độc lập với menu và thẻ CRM.

- **Trang chủ**, **Trợ lý AI** và **Điều hành** giúp xem việc ưu tiên, tiến độ, các báo giá đã phát hành và công việc trễ hạn. Mục Điều hành dành cho Giám đốc và QLKD trong demo. Trợ lý tra cứu tại chỗ theo từ khóa và chỉ dẫn về hồ sơ nguồn. Ví dụ hãy thử “Dự án tuần này có gì đáng lo?”, “Mẫu nào cần duyệt?” hoặc “Báo giá Maison Đà Nẵng”. Câu trả lời cập nhật theo dữ liệu đang hiển thị. Không gọi mô hình AI bên ngoài.
- **Tin nhắn**, **Công trình**, **Phê duyệt** và **Hộp thư** dùng chung các sự kiện. Hộp thư tổng hợp những gì người dùng có thể xem trong Chat. Chưa kết nối mạng xã hội hay email. Hộp thoại xác nhận cho phép xem lại nội dung trước khi gửi cùng đại lý. Sau khi gửi thành công, nhân viên được chuyển về phạm vi Nội bộ.
- **Công việc**, **Lịch làm việc** và **Cuộc họp** dùng chung lịch tại trình duyệt. Mốc demo cố định lúc 15 giờ 30 ngày 18/12/2026 theo giờ Việt Nam. Khi quá thời hạn, việc chưa hoàn thành chuyển sang Quá hạn. Lịch họp không gửi lời mời và chưa có gọi video.
- **Kho tri thức**, **Tệp tài liệu**, **Địa điểm**, **Danh bạ** và **Cài đặt** cho phép tra quy trình, xem thông tin phiên bản, lọc địa chỉ công trình, tìm thành viên theo vai trò và đổi giao diện. Không lấy GPS, không có bản đồ trực tuyến hay tệp kỹ thuật thật.

### Kịch bản trình diễn trong hai phút

1. Chọn Giám đốc. Hỏi “Mẫu nào cần duyệt?” rồi mở Villa Hồ Tây. Đối chiếu màu Champagne, ánh sáng 3000K và bản vẽ. Duyệt mẫu hoặc ghi lý do khi trả. Nếu đã duyệt trước đó, số liệu sẽ phản ánh quyết định đã lưu.
2. Trong Tin nhắn, bấm biểu tượng tạo việc cạnh người gửi. Chỉnh nội dung, chọn Sale, đặt hạn và xác nhận. Dùng Ctrl + K hoặc ⌘ + K để tìm theo tên công trình, nội dung tin, tài liệu hay công việc.
3. Chuyển vai trò Sale, mở Công việc và đánh dấu hoàn thành. Khi chuyển sang Đại lý, các việc nội bộ không có trong danh sách. Mỗi vai trò đại diện cho một người dùng giả định.
4. Mở Điều hành bằng vai trò Giám đốc để đối chiếu lại số việc trễ hạn và mẫu chờ duyệt.

Dữ liệu lịch mẫu lưu riêng tại `vk.chat.agenda.v1`, hội thoại dùng `vk.group.demo.v1`. Các vai trò chung trình duyệt chỉ dùng để minh họa, không phải ranh giới bảo mật. Không nhập thông tin thật. Chế độ xác thực tiếp tục dùng hộp thư và API có kiểm tra quyền hiện hữu, chưa bật các chức năng mô phỏng của bản 2.0.

## Hộp thư riêng

Chọn cuộc trò chuyện ở cột trái, soạn tin ở giữa và xem thông tin, phê duyệt cùng tài sản đã chia sẻ ở cột phải. Trên màn hình hẹp, chọn biểu tượng thông tin để mở bảng bên phải. Nhấn Enter để gửi và Shift + Enter để xuống dòng. Nút @ nhắc tên theo vai trò. Hãy kiểm tra phạm vi Nội bộ hoặc Cùng đại lý trước khi gửi.

Chat dùng lựa chọn vai trò demo riêng trong từng thẻ. Mở cùng origin trên máy chủ để dùng chung dữ liệu được phép xem, gồm tin nhắn và quyết định duyệt mẫu. Mở trực tiếp bằng file có thể tạo vùng lưu khác cho từng tệp tùy trình duyệt.

## Kịch bản demo nhóm

1. Dùng bốn thẻ cùng địa chỉ gốc, ví dụ http://127.0.0.1:3182/crm/workspace. Chọn vai trò demo riêng cho từng thẻ. Mở Cổng đại lý sẽ chọn vai Đại lý trong thẻ đó. Sau khi quay về Bàn làm việc có thể đổi lại. Mọi tên dự án, giao dịch, địa chỉ và tài sản đều giả định. Demo dùng giờ mẫu ngày 18/12/2026 và thời hạn minh họa 30 ngày.
2. Đại lý Winboss vào **Cổng đại lý → Đăng ký công trình**. Nhập tên và địa chỉ mẫu, chọn đối tác và thương hiệu. Thử cùng địa chỉ để thấy cảnh báo. Chọn **Yêu cầu báo giá**. Hồ sơ gắn phiên bản bản vẽ hiện hành.
3. Trong **VINAKIN CHAT**, chọn vai Đại lý, mở cuộc trò chuyện và nhắc `@Sale`. Chọn công trình tương ứng trên thẻ Sale. Vào **Thiết kế & Thẩm mỹ**, đối chiếu Graphite và Champagne ở 3000K, 4000K hoặc 6500K. Chọn **Trình mẫu**. Hình SVG chỉ minh họa màu và ánh sáng, không dùng để thi công.
4. QLKD xem hồ sơ và duyệt hoặc trả mẫu kèm lý do. Giám đốc duyệt cuối trong Chat hoặc màn hình thiết kế. Giá bán được nhập ở màn hình thiết kế. Duyệt chỉ áp dụng cho mẫu đã trình. Nếu đang xem thử thông số khác, khôi phục mẫu trước khi duyệt.
5. Đại lý xem báo giá và phiên bản bản vẽ trên hồ sơ rồi đặt hàng. Sale chuyển đơn sang sản xuất và đã giao. Báo giá và Đơn hàng có bảng công trình riêng. Số liệu KPI tháng 12 cũ được giữ cố định cho kịch bản trình bày.
6. Giám đốc vào **Kho media**, chọn thương hiệu, thêm phiên bản và xác nhận. Bản vẽ mới khóa bản trước cùng thương hiệu. Hồ sơ chưa đặt hàng cần trình mẫu lại. Không sửa lịch sử của đơn đã đặt.
7. Trong chat, chọn Nội bộ hoặc Cùng đại lý. Lời nhắc theo vai trò xuất hiện trong bộ lọc Nhắc tôi của Chat, không tự cấp quyền, không gửi thông báo ra ngoài. Chỉ người có quyền chia sẻ được đính kèm tham chiếu tài sản hiện hành đúng thương hiệu. Mỗi thẻ trình duyệt dùng sessionStorage cho vai trò, dữ liệu demo dùng localStorage cùng origin. Bản file cục bộ tùy chính sách trình duyệt. Nên dùng máy chủ cục bộ để trình bày nhiều thẻ.

## Hai chế độ dữ liệu

**Mặc định** chạy mô phỏng ngoại tuyến. Công trình, phiên bản và trao đổi cùng dùng `vk.group.demo.v1`. Không nhập dữ liệu thật. Dữ liệu trên trình duyệt có thể bị người dùng máy thay đổi. Nhật ký trên giao diện demo là lịch sử minh họa. Các mục Khách hàng, Liên hệ và Marketing có vùng dữ liệu demo trước đó riêng, chưa đồng bộ bản ghi cá nhân với PostgreSQL.

**Tích hợp xác thực** dùng `CRM_GROUP_MODE=authenticated` trên Next.js cho Bàn làm việc, thiết kế, chat, cổng đại lý, media, bảng báo giá và đơn hàng công trình. Không dùng tham số trên URL để chọn vai trò. Không tự chuyển sang dữ liệu mẫu khi thiếu phiên. Tải lại sau mỗi thay đổi, khi trở lại thẻ và sau 30 giây khi thẻ đang hiển thị. Đây là cơ chế lấy trạng thái định kỳ. Các trang mẫu gốc ngoài phạm vi này vẫn là bản demo. Cô lập các trang đó tại ingress trước khi dùng môi trường dữ liệu thật.

Chỉ dùng chung backend và PostgreSQL đã cấu hình sau proxy tin cậy. Mỗi origin gọi API cùng nguồn gốc, không dùng cookie chia sẻ chéo tên miền. Cần cấp bearer JWT ngắn hạn từ luồng đăng nhập đã duyệt và ràng buộc thiết bị ở proxy theo CLAUDE.md. Proxy phải chặn truy cập thẳng và loại bỏ header giả. Không tự tạo bearer từ cookie khi chưa có CSRF và thiết kế phiên được duyệt. Các cấu hình IdP, proxy, DNS, TLS và KMS chưa được bật. Tên miền chỉ định trang vào, không cấp quyền. Host gertio.com mở /crm/dealer. Với media.vinakin.vn, đặt CRM_MEDIA_ENTRY=library để mở /crm/media. Mặc định giữ trang Marketing.

## Quyền dự kiến và lược đồ

Áp dụng `db/009_group.sql` sau 008 trên DB thử. Không có seed quyền. Xác minh trước các role, owner và tên bảng. Migration chỉ tạo bảng, policy, hàm và trigger mới trong giao dịch, không backfill từ CRM cũ. Đối chiếu dự án và xung đột địa chỉ trước khi chuyển dữ liệu cũ. Nếu cần quay lui sau commit, tắt luồng ứng dụng mới, giữ dữ liệu và audit, diễn tập khôi phục sang DB tạm trước khi chuyển kết nối. Không reset cơ sở dữ liệu.

Bảng dưới là trần thao tác trong mã và cần phê duyệt. Mỗi mục phải có grant đúng tenant, actor, position, resource, op và reviewed=true. Chức danh riêng lẻ không kích hoạt quyền. Dùng crm.hub_routes để gán một đại lý cho team và nhân viên Sale còn hiệu lực trong tenant. crm.lock_policy.hold_seconds đặt hạn theo giờ DB. Địa chỉ chuẩn hóa NFC, bỏ khoảng trắng dư, so không phân biệt chữ hoa/thường theo collation của DB và chống đăng ký lại trong tenant, kể cả khi hết hạn. Chuyển chủ, gia hạn và quy tắc xử lý một địa chỉ có nhiều công trình cần quyết định riêng. Chưa tự động đồng nhất với crm.project_locks cũ.

| Tài nguyên                           | Thao tác | Giới hạn trên                                                                        |
| ------------------------------------ | -------- | ------------------------------------------------------------------------------------ |
| hub.read                             | read     | Giám đốc trong tenant, QLKD đúng nhóm, Sale được giao, Đại lý đúng mã đã đăng ký     |
| hub.media                            | read     | Tham chiếu chuẩn cấp tenant đã được duyệt. Cần cùng hub.read để xem luồng công trình |
| hub.internal                         | read     | Nội bộ trong phạm vi dự án, loại Đại lý                                              |
| hub.register, hub.request, hub.order | create   | Đại lý có tuyến đã duyệt                                                             |
| hub.sample                           | create   | Sale được giao                                                                       |
| hub.review                           | approve  | QLKD trước, Giám đốc sau. Ba người trình và duyệt khác nhau                          |
| hub.quote                            | approve  | Giám đốc sau duyệt mẫu                                                               |
| hub.advance                          | update   | Sale xác nhận sản xuất và giao                                                       |
| hub.message                          | create   | Các bên được đọc công trình. Trao đổi nội bộ cần thêm hub.internal                   |
| hub.share                            | export   | Giám đốc hoặc QLKD có quyền gửi tin                                                  |
| hub.publish                          | create   | Giám đốc có quyền đọc media                                                          |

GET /api/group trả dự án, sự kiện, quyền và tham chiếu media theo phiên. POST /api/group nhận register hoặc append. Thao tác tiến trình yêu cầu revision hiện tại. GET /api/media chỉ trả id, brand, kind, version và at. POST /api/media chỉ nhận publish, brand, kind, previous và objectId là UUID do kho đã kiểm duyệt cung cấp. Không lưu giá vốn, URL, file hoặc trường mở trong bảng media. Mỗi thương hiệu có một chuỗi phiên bản cho từng loại tài sản. Ảnh và video trong giao diện là minh họa. Chưa có bộ kết nối tải tệp, trình phát, xác thực nguồn UUID hay dịch vụ phát URL có thời hạn. Chỉ cho phép tài sản được phép chia sẻ cấp tenant trong kho này. Tài liệu mật riêng của dự án cần ACL tệp riêng trước khi tích hợp. Không nhập thông tin nhạy cảm vào ô văn bản tự do.

RLS áp dụng cho dự án, phiên bản và sự kiện. Quyền cấu hình tuyến chỉ dành cho vận hành. Các API dùng khóa giao dịch theo tenant để kiểm tra phiên bản và trạng thái tuần tự, FK ghép tenant, trigger audit cùng giao dịch và verifier từ 001. Trình tự nghiệp vụ kiểm tra ở lớp API. Không cấp tài khoản DB dịch vụ cho người dùng cuối. Log chuỗi ghi ID và loại thay đổi, không ghi nội dung chat. Chưa neo checkpoint ngoài DB. Cần phân trang, thử tải, kiểm tra bộ nhớ, rà soát IAM và chính sách lưu chat trước khi vận hành.

Tham chiếu [PostgreSQL RLS](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) và [khóa giao dịch PostgreSQL](https://www.postgresql.org/docs/current/explicit-locking.html).

## Kiểm tra

Chạy tại thư mục chứa package.json bằng PowerShell.

```powershell
npm.cmd run preview:static
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run integration
npm.cmd run build
npm.cmd run release:verify
docker compose -f docker-compose.staging.yml config -q
docker build -t vinakin-crm:local .
```

Integration cần TEST_PG_URL và TEST_REDIS_URL trỏ vào dịch vụ dùng riêng cho thử nghiệm ở loopback. Bộ test không tự tạo quyền cho dữ liệu thật. Kiểm tra phát hành vẫn chặn khi thiếu bằng chứng theo CRM_TAGS.md. Không tự triển khai.
