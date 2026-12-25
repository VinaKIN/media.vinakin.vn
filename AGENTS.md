Nếu có thư mục `.agents/` trên máy: đọc `.agents/README.md` và `.agents/rules/vinakin.md` trước mọi việc. Tài liệu thiết kế ở `docs/thiet-ke/`, bắt đầu từ `QUYET-DINH.md`; khi mâu thuẫn với tệp này thì theo `QUYET-DINH.md`. Hai thư mục này không đưa lên GitHub.

# VinaKIN CRM Kinh doanh

Đọc docs/CRM_PROGRESS.md để tiếp tục. Chỉ commit trên nhánh tính năng sau khi kiểm tra tệp, đẩy lên `main` theo quy trình phát hành, không viết đè lịch sử. Các nguyên tắc dưới đây áp dụng cho luồng bán hàng chạy trong trình duyệt. Không thay đổi các trang Marketing và Chat.

# 2. RÀNG BUỘC KHÔNG ĐƯỢC PHÁ

1. business.html và chat.html là file SINH TỰ ĐỘNG từ npm run preview:static. Không sửa tay. Trong index.html chỉ lệnh này được thay hai vùng crm-picker và crm-launcher.
2. Mọi trang chạy được ở cả Next.js (/crm/products) và bản tĩnh (business.html#crm-products), kể cả mở trực tiếp từ ổ đĩa, không cần mạng.
3. Giữ nguyên 13 phân hệ và 34 thẻ: không thêm, bớt, đổi tên, đổi thứ tự. Chức năng mới nằm trong tab, ngăn chi tiết hoặc hộp thoại của phân hệ sẵn có.
4. Giữ nguyên số liệu xuất ra từ lib/crm/presentation.ts. Chế độ "Trình bày" 5 trang luôn dùng số cố định đó, không đọc dữ liệu người dùng nhập.
5. Khi live = true: không tạo, đọc hoặc hiện dữ liệu demo.
6. Không đổi định dạng các khóa vk.crm.demo.customers.v1, vk.group.demo.v1, vk.group.position. Luồng công trình/đại lý trong lib/group là luồng riêng, không gộp vào cơ hội hay đơn hàng.
7. Không sửa db/, app/api/, chatbot-worker/, lib/crm/security.ts, guard.ts, records.ts, delivery.ts, release.ts. Ngoại lệ chủ dự án duyệt 24/12/2026 cho đăng nhập web: migration 015, app/api/auth và riêng nhánh phiên web trong guard.ts.
8. Không gọi dịch vụ ngoài, không gửi email/Zalo/SMS, không gọi AI, không xin GPS hay camera. Không thêm thư viện.
9. Mọi tên, giá, khách, số điện thoại, đơn hàng đều phải là giả định. Không chép dữ liệu từ AMIS. Email dùng @example.test. Không hiện giá vốn, giá mua, lãi gộp ở bất cứ đâu.
10. Ràng buộc từ test hiện có, tính trên HTML render lần đầu:
    - Mỗi trang trong 13 phân hệ có đúng 4 phần tử class="panel metric". Chỉ số khác dùng class khác.
    - Trừ crm-workspace và crm-all, mỗi trang có <table>.
    - crm-quotes không có <button> mang nhãn Duyệt, Xuất, Xóa, Thêm mới. Dùng "Lập báo giá". Nút duyệt chỉ render trong hộp thoại đã mở.
    - crm-workspace có "4,86 tỷ" và "320 triệu".
    Giữ nguyên test cũ trừ kiểm tra nhãn trong group.test.ts và presentation.test.ts đã được chủ dự án cho phép sửa. Không hiện chữ “demo” ở các màn hình, tooltip, nhãn truy cập hoặc bản in Kinh doanh. Dùng “Vai trò”.

# 3. GIAO DIỆN CHUNG

Giữ ngôn ngữ thiết kế hiện tại: nền navy, viền mảnh, số nhấn vàng, có nền sáng. Dùng lại SalesMetrics, DataTable, biến màu, dialog sẵn có; mở rộng thay vì viết bộ mới. Mỗi trang theo bố cục:

- Ngoại lệ đợt 1B (chủ dự án duyệt 22/12/2026): riêng Bàn làm việc bấm thẻ thì mở popup theo dõi thay vì lọc; hồ sơ được có trang đầy đủ `?view=MÃ&full=1` trên cùng phân hệ.
- Phần đầu trang gọn: tên, một câu tóm tắt có số, nhãn "Dữ liệu giả định" chỉ ở chân trang và bản in, không đặt trên banner, nút hành động chính bên phải.
- 4 thẻ chỉ số; bấm vào thì lọc danh sách bên dưới.
- Thanh công cụ: tìm không dấu, bộ lọc, chọn cột, đổi kiểu xem, đếm kết quả, nút "Bỏ lọc".
- Bảng: sắp xếp, 20 dòng/trang, cột số căn phải, cột đầu cố định khi cuộn ngang, chọn nhiều dòng khi có thao tác hàng loạt.
- Bấm dòng mở ngăn chi tiết bên phải rộng khoảng 520–640px, có tab. Trên điện thoại là toàn màn hình. Biểu mẫu dài dùng hộp thoại, chia nhóm trường, nút lưu luôn nhìn thấy.
- Trạng thái dùng chữ kèm màu, không chỉ dùng màu. Có trạng thái trống kèm hướng dẫn, trạng thái lỗi, trạng thái không có quyền.
- Lưu xong có thông báo. Đóng biểu mẫu đang sửa dở thì hỏi trong giao diện, không dùng alert/confirm của trình duyệt.
- Bộ lọc và tab nằm trong URL. Mở hồ sơ bằng ?view=MÃ, tạo mới bằng ?view=new. Ở crm-orders và crm-quotes, view còn được truyền cho GroupWorkspace dưới dạng UUID công trình: chỉ truyền UUID sang đó.
- Tiền hiện đủ đồng trong hồ sơ (28.512.000 đ), rút gọn trên thẻ (4,86 tỷ). Ngày dạng 18/12/2026, giờ Việt Nam.
- Dùng tốt ở 390, 768, 1280, 1440px. Trên điện thoại bảng chuyển thành danh sách thẻ hoặc cuộn ngang có cột đầu cố định; trang không tràn ngang.
- Dùng được bằng bàn phím: thứ tự focus đúng, Esc đóng, focus trở về nút đã mở, ô nhập có nhãn, lỗi gắn với ô, vùng bấm tối thiểu 40px trên điện thoại, tương phản đạt WCAG AA, tôn trọng prefers-reduced-motion.
