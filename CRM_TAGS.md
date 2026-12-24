# VinaKIN CRM Kinh doanh

## Phần mở rộng VinaKIN Group

[Hướng dẫn nhóm và ma trận hub.*](VINAKIN_GROUP.md) mô tả bốn trang bổ sung, phân quyền theo dự án và luồng duyệt phiên bản. Thiết kế và Chat nằm ngoài registry. VINAKIN CHAT có trang riêng qua nút chuyển ứng dụng. Cổng đại lý và kho media vẫn mở từ Bàn làm việc. Đặc tả màu sáng bị cắt giữa câu. Cần chốt các token còn lại, danh sách menu theo vai trò, hạn bảo vệ, tuyến đại lý, quyền chia sẻ và quy trình duyệt trước khi phát hành. Không dùng vai trò demo làm bằng chứng chính sách thật.

## Bán hàng cục bộ trên 13 phân hệ

- Bấm thẻ tại **Tất cả** hoặc **Chức năng liên quan** để mở phân hệ, tab hoặc biểu mẫu tương ứng. URL Next.js dùng `/crm/products?view=SP-04`. Ngoại tuyến dùng `business.html#crm-products?view=SP-04`. Bộ lọc, tab và mã hồ sơ nằm trên URL. Không truyền mã bán hàng vào luồng công trình.
- Giữ 34 slug và thứ tự trong registry. CKTL, CKĐH và DOIDIEM mở bảng tính thử. Hàng hóa dùng hình SVG tại máy. Nhập bằng cách dán bảng vào Khách hàng hoặc Hàng hóa. Gợi ý dựa trên quy tắc, thao tác gửi chỉ ghi nhận trạng thái, gian hàng TMĐT chưa có nguồn dữ liệu.
- Giám đốc cấu hình và duyệt, QLKD phụ trách cả bốn nhân viên, Sale thao tác trên dữ liệu của Hoàng Anh và đọc danh mục, Đại lý nhận liên kết đến cổng riêng. Các quyền này chỉ dùng để diễn thử trong trình duyệt. Chúng không thay đổi ma trận máy chủ dưới đây.
- Thẻ **Báo cáo** gồm bảy nhóm. Công nợ theo đơn trong kỳ khác tổng nợ toàn công ty. Chọn kỳ năm để xem các khoản trước tháng 12. Nhập liệu không làm đổi năm trang Trình bày. [Kịch bản và kết quả](docs/CRM_ACCEPTANCE.md).

## Thẻ trong trang của đợt 2

Không thêm phân hệ hay tag. Các màn mới là thẻ trong trang có sẵn, mở bằng `?tab=`, nhóm con bằng `&mode=`, hồ sơ bằng `&view=MÃ`.

|Phân hệ|Thẻ|Mã hồ sơ|Ai mở được|
|---|---|---|---|
|crm-customers|Đại lý (Hồ sơ web, Chờ xét, Thông báo tháng)|KH-, HSW-, DK-, TB-|Sale: đại lý và hồ sơ của mình. Chờ xét: QLKD, Giám đốc|
|crm-customers|Kết nối web|SK-|QLKD, Giám đốc|
|crm-deals|Công trình|CT-|Theo người phụ trách|
|crm-products|Hàng đang về|LO-|Mọi vai trò nội bộ xem, QLKD và Giám đốc sửa|
|crm-pricing-policy|Hạng đại lý|KC-|Xem chung, Giám đốc sửa mức và chốt kỳ|
|crm-reports|Nguồn khách||Theo phạm vi của vai trò|

Màn live (`CRM_GROUP_MODE=authenticated`) chỉ có ở crm-customers: Tiềm năng, Hồ sơ web, Đại lý, Chờ xét, Kết nối web, Dữ liệu cá nhân. Thẻ nào hiện tùy quyền `web.*` đã duyệt của phiên.

## Tình trạng đối chiếu

Hợp đồng nội bộ lấy từ đặc tả người dùng ngày 18/12/2026 và mô tả 10 màn hình trong hội thoại. Ảnh cung cấp chỉ xác nhận vị trí nút trong Marketing. Không tìm thấy cấu trúc gốc, screenKey hay thứ tự slug được chứng thực trong repo hoặc Prompt-VinaKIN.md. Chưa xác minh tương thích MISA. Tất cả 34 slug có source null và nằm trong pendingEvidence để chờ chứng cứ. Metadata tự động hóa riêng có source custom_extension. Không dùng ảnh Marketing để gán nguồn tag.

CRM_SCREEN_MAP hiện là null. Bảng sau chỉ ghi số lượt mà đặc tả yêu cầu, chưa gán module. Bổ sung bản gốc theo mẫu `vị trí | screenKey | slug theo thứ tự | nguồn`, giữ nguyên hình dạng gốc và viết adapter ra OrderedScreens. Kiểm từng vị trí với fixture độc lập có nguồn, báo sai thứ tự và trùng trong cùng màn hình. Cho phép dùng lại qua màn hình và báo tag chưa dùng. Xác minh xong mới điền screenRef và mở lại gate phát hành qua PR.

|Vị trí|Số lượt|screenKey và thứ tự|
|---|---:|---|
|1|3|Chưa có nguồn|
|2|4|Chưa có nguồn|
|3|5|Chưa có nguồn|
|4|3|Chưa có nguồn|
|5|5|Chưa có nguồn|
|6|5|Chưa có nguồn|
|7|9|Chưa có nguồn|
|8|2|Chưa có nguồn|
|9|2|Chưa có nguồn|
|10|8|Chưa có nguồn|

## Danh mục 34 tag

Mỗi id bằng slug. Nhóm module dùng đường dẫn /crm/ cộng phần sau crm-. Action và subfeature mở chi tiết qua ?tag=slug trên từng module liên kết. Danh sách module dưới đây chỉ mô tả chức năng theo yêu cầu. Nghiệm thu bản xem trước bằng cách mở đúng trang, kiểm nhãn và mô tả, sao chép slug và kiểm liên kết. Quyền trong bảng là yêu cầu nghiệp vụ tương lai. Xem danh mục công khai không cấp quyền xử lý dữ liệu.

|Slug|Nhãn và alias|Loại|Module hoặc thứ tự và icon|Quyền|Mô tả|
|---|---|---|---|---|---|
|crm-workspace|Bàn làm việc|module|10 layout-dashboard|read|Theo dõi KPI cá nhân, đội nhóm và công việc.|
|crm-customers|Khách hàng|module|20 building-2|read|Quản lý hồ sơ doanh nghiệp và khách hàng.|
|crm-contacts|Liên hệ|module|30 contact|read|Tra cứu người phụ trách theo khách hàng.|
|crm-deals|Cơ hội bán hàng|module|40 target|read|Theo dõi các giai đoạn từ tiếp nhận đến chốt.|
|crm-quotes|Báo giá|module|50 file-text|read|Lập, gửi và theo dõi phiên bản báo giá.|
|crm-orders|Đơn hàng|module|60 shopping-cart|read|Theo dõi đơn, giao nhận và thanh toán.|
|crm-activities|Hoạt động|module|70 calendar-check|read|Ghi nhật ký chăm sóc khách hàng.|
|crm-products|Hàng hóa|module|80 package|read|Quản lý sản phẩm, dịch vụ và chiết khấu.|
|crm-product-categories|Loại hàng hóa|module|90 folders|read|Phân nhóm theo đặc tính, ngành hàng và xuất xứ.|
|crm-pricing-policy|Chính sách giá|module|100 tags|read|Áp dụng bảng giá theo thời gian, phân khúc và hàng hóa.|
|crm-reports|Báo cáo|module|110 chart-column|read|Tìm, chia sẻ và phân tích báo cáo. 88+ mẫu là mục tiêu dự kiến.|
|crm-ai-center|Trung tâm AI|module|120 sparkles|read, ai|Gợi ý hành động, tạo nội dung và báo cáo.|
|crm-all|Tất cả|module|130 grid-3x3|read|Tra cứu phân hệ và chức năng.|
|action-create|Thêm mới|action|crm-customers, crm-contacts, crm-deals, crm-quotes, crm-orders, crm-products, crm-product-categories, crm-pricing-policy|create|Mở biểu mẫu tạo bản ghi.|
|action-import|Nhập khẩu Excel|action|crm-customers, crm-contacts, crm-deals, crm-quotes, crm-orders, crm-products|create|Kiểm tra cột và dòng lỗi trước khi nhập.|
|action-convert-lead|Chuyển đổi tiềm năng|action|crm-deals|create, update|Tạo cơ hội từ khách tiềm năng.|
|action-from-customer|Sinh từ khách hàng|action|crm-deals, crm-orders|create|Liên kết hồ sơ khách đã chọn.|
|action-from-deal|Sinh từ cơ hội|action|crm-orders|create|Kế thừa mặt hàng của cơ hội.|
|action-filter|Bộ lọc|action|crm-products|read|Lọc theo tiêu chí hàng hóa.|
|action-search|Tìm kiếm|action|crm-contacts, crm-products, crm-reports|read|Tra cứu theo mã hoặc tên.|
|action-ai-ad-image|Tạo ảnh quảng cáo HH|action|crm-products|ai|Dựng ảnh từ thông tin hàng hóa.|
|action-ai-report|Tìm và tạo báo cáo AI|action|crm-reports|ai|Tìm báo cáo với AVA hoặc tạo bằng AI.|
|activity-task|Nhiệm vụ|subfeature|crm-activities|read|Giao việc và theo dõi hạn hoàn thành.|
|activity-meeting|Lịch hẹn|subfeature|crm-activities|read|Lên lịch gặp khách hàng.|
|activity-call|Cuộc gọi|subfeature|crm-activities|read|Ghi nhận kết quả gọi.|
|activity-route|Đi tuyến|subfeature|crm-activities|read|Ghi điểm ghé thăm với GPS và ảnh khi được phép.|
|product-discount-accumulated|Chiết khấu tích lũy · CKTL|subfeature|crm-products|read|Xem mức giảm theo doanh số tích lũy.|
|product-discount-order|Chiết khấu đơn hàng · CKĐH|subfeature|crm-products|read|Xem ưu đãi trên từng đơn.|
|product-points|Đổi điểm · DOIDIEM|subfeature|crm-products|read|Tra cứu chính sách quy đổi điểm.|
|report-debt|Công nợ|subfeature|crm-reports|read|Theo dõi khoản phải thu và quá hạn.|
|report-pipeline-pool|Ao cơ hội|subfeature|crm-reports|read|Tra cứu cơ hội chưa phân bổ.|
|report-promotion|Khuyến mại|subfeature|crm-reports|read|Đánh giá chương trình ưu đãi.|
|report-inventory|Tồn kho|subfeature|crm-reports|read|Xem số lượng hàng còn lại.|
|report-ecommerce|Gian hàng TMĐT|subfeature|crm-reports|read|Tổng hợp hiệu quả gian hàng trực tuyến.|

## Gắn thẻ

- Ticket nhập Excel dùng `crm-products, action-import`.
- SOP ghi cuộc gọi dùng `crm-activities, activity-call`.
- Ví dụ payload tài liệu `{"module":"crm-products","tags":["crm-products","product-points"]}`.
- parseTagString tách theo dấu phẩy, chấm phẩy hoặc xuống dòng, phân biệt hoa thường, chấp nhận CKTL, CKĐH, DOIDIEM. Không thêm dấu # vào dữ liệu lưu. formatBadgeTags giữ lần xuất hiện đầu và dùng dấu phẩy, khoảng trắng.
- getTagsByModule trả theo registry. getTagsByScreen báo thiếu cấu hình, chỉ trả [] cho key lạ khi đã có map. Fixture giả chỉ ở tests/catalog.test.ts.

## Ma trận quyền mặc định

Bảng áp dụng độc lập cho từng chức danh. D là từ chối. Mọi ô cần duyệt và cấp quyền rõ theo tenant, actor, resource, op trước khi dùng. Không tự ánh xạ admin, team, leader trong index.html vì vai trò demo điều khiển giao diện, chưa chứng minh tư cách thành viên CRM.

|Tài nguyên|Đọc|Tạo|Sửa|Xóa|Duyệt|Xuất|Giới hạn|
|---|---|---|---|---|---|---|---|
|project|D|D|D|D|D|D|Theo phạm vi bên dưới|
|deal|D|D|D|D|D|D|Theo phạm vi bên dưới|
|quote|D|D|D|D|D|D|Theo phạm vi bên dưới|
|order|D|D|D|D|D|D|Theo phạm vi bên dưới|
|khách hàng, liên hệ, hoạt động|D|D|D|D|D|D|Theo phạm vi bên dưới|
|hàng hóa, chính sách giá, báo cáo, AI|D|D|D|D|D|D|Theo phạm vi bên dưới|
|project_locks và yêu cầu chuyển|D|D|D|D|D|D|Theo phạm vi bên dưới|
|outbox, DLQ|D|D|D|D|D|D|Theo phạm vi bên dưới|
|web.lead, web.dossier, web.dealer, web.request, web.event, web.privacy|D|D|D|D|D|D|Sale chỉ đọc và sửa khách mình giữ. [Từng quyền](docs/WEB_INTAKE_API.md)|
|Giá vốn|D|D|D|D|D|D|Dịch vụ độc lập, Sale và Đại lý luôn cấm|
|Audit|D|D|D|D|D|D|Chỉ trigger ghi, xác minh riêng|

|Chức danh|Mã nội bộ|Phạm vi tối đa|
|---|---|---|
|Giám đốc|director|Tenant hiện tại|
|QLKD|manager|Nhóm được giao|
|Sale|sale|Bản ghi được giao|
|Đại lý|dealer|Chỉ dữ liệu được chia sẻ đích danh|

Thao tác khóa cần quyền read và protect riêng. Yêu cầu chuyển cần transfer. Phê duyệt cần approve và người khác yêu cầu. Giao hàng dùng export cùng quyền đọc. Replay yêu cầu replay. Chưa có quyền nghiệp vụ thật nào được seed. Chưa triển khai CRUD cho từng module. API mẫu GET /api/records và ?export=1 chỉ trả tối đa 100 bộ id, resource, version. Thiếu cấu hình trả 503. Không có đường ghi ngược từ kế toán.

## Chính sách thử nghiệm từ 004–008

Chỉ fixture tests/fixtures/roles.ts sử dụng bảng bên dưới. Không cấp tự động khi seed, nâng cấp hay đăng nhập. Trong từng ô, X là xem, T là tạo, S là sửa. Các quyền đều giới hạn theo phạm vi ở bảng trên.

|Tài nguyên|Giám đốc|QLKD|Sale|Đại lý|
|---|---|---|---|---|
|Khách, liên hệ, cơ hội, hoạt động|X T S|X T S|X T S|X phần chia sẻ|
|Công trình|X, yêu cầu chuyển|X, yêu cầu chuyển|X, bảo vệ|Cấm|
|Báo giá, đơn|X T S nháp|X T S nháp|X T S nháp|X bản đã phát hành được chia sẻ|
|Hàng hóa, loại hàng, chính sách giá bán|X|X|X phần áp dụng|X đã công bố và chia sẻ|
|Báo cáo|X|X|X|Cấm|
|Giá vốn, quản trị quyền, AI, import, export, xóa|Cấm|Cấm|Cấm|Cấm|

- Phiên có đúng một selected_role hợp lệ. Thiếu quyền đã duyệt hoặc ngữ cảnh hết hạn sẽ bị từ chối. API CRM không đọc schema vault. Service riêng đòi phê duyệt có hạn. Nếu tài khoản đồng thời có vai trò Sale hoặc Đại lý đang hoạt động trong tenant thì cấm giá vốn dù chọn vai trò khác.
- Thử duyệt dùng grant riêng, thử giao hàng dùng quyền export và replay riêng. QLKD cùng nhóm duyệt cấp 1, Giám đốc cùng tenant duyệt cấp 2. Hai người phải khác nhau và khác người gửi. Không đủ người thì chờ. Từ chối bắt buộc ghi lý do. Sửa bản đang chờ hoặc bị trả lại tạo version mới ở dạng nháp. Chỉ quyết định đúng version được tính. Đã phát hành thì không sửa.
- GET /api/records nhận id tùy chọn. POST cùng đường dẫn nhận op create, update, protect, transfer, submit hoặc approve. Ví dụ tạo thử `{"op":"create","resource":"quote","title":"Báo giá mẫu"}`. Không gửi tenant, người được giao hay role. Máy chủ lấy từ phiên. HTTP 400 dữ liệu sai, 401 chưa xác thực, 403 thiếu quyền, 404 ngoài phạm vi, 409 xung đột, 429 quá giới hạn, 503 thiếu cấu hình. Bản tĩnh không gọi nghiệp vụ.
- crm.lock_policy dùng giây. hold_seconds từ 1 đến 31.536.000, cooling_seconds từ 0 đến 31.536.000 và approval_seconds từ 1 đến hold_seconds. Đây là giới hạn kỹ thuật, không phải các giá trị đã được duyệt. Thiếu chính sách thì chặn cấp khóa.
- Lỗi CRM_MAP_UNCONFIGURED chỉ làm mất phần tra cứu màn hình. CRM_MAP_INVALID báo vị trí sai theo số bắt đầu từ 1. Chạy npm run release:verify để xem danh sách thiếu nguồn và quyết định chưa duyệt. CI kiểm mã tách khỏi job kiểm phát hành.

## Quy tắc, giới hạn và phần chờ duyệt

- Thời gian UTC. Khóa nghiệp vụ [starts, ends), sau đó cấm cả chủ cũ đến protected_until. Exclusion constraint chống chồng khoảng. Giờ giao dịch để kiểm tra do DB cung cấp. Yêu cầu chuyển có deadline và lý do khi từ chối. Chưa tự chuyển chủ khi duyệt, cần chốt thời hạn, thời gian chờ và người duyệt. Không nhầm khóa này với khóa dòng audit.
- Ứng viên trùng dùng tenant, resource, lower(btrim(title)) và version riêng cho báo giá. Khi tạo bản ghi, API trả danh sách ID ứng viên trong phạm vi cho phép. Không tự hợp nhất. Cần xác nhận trường nhận dạng trước khi gắn cảnh báo vào quy trình nhập.
- Tự động hóa chờ duyệt. Một ngày là 86.400.000 ms UTC. Tính lại từ lần vào giai đoạn báo giá, lần liên hệ mới hoặc hạn thanh toán cập nhật. Hơn 5 ngày mới cảnh báo báo giá. Im lặng từ 7 ngày và từ 15 ngày là hai mức riêng. Phản hồi, thanh toán đủ hoặc đổi giai đoạn dừng cảnh báo tương ứng. Khóa chống trùng gồm tenant, đối tượng, trigger, thời điểm bắt đầu chu kỳ. Email và thông báo tắt cho đến khi có ngưỡng, mẫu, cấp duyệt và người nhận đã chốt.
- GPS Google Maps và camera đang tắt. Chỉ xin quyền khi người dùng bắt đầu đi tuyến, nếu từ chối cho phép ghi chú chưa xác minh. Phải duyệt mục đích, phân quyền, thời hạn giữ và xóa trước khi lưu. Dữ liệu client không là bằng chứng tuyệt đối.
- Các điều kiện chặn phát hành gồm map, nguồn tag, ma trận quyền và mapping cũ, IdP, KMS, chính sách lưu giữ, kiểm thử Redis, Docker và bằng chứng vận hành. scripts/release.ts cố ý giữ các điều kiện chưa duyệt ở trạng thái đóng. Không thay bằng cờ bỏ qua.
