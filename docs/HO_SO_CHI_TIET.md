# Trang chi tiết hồ sơ: ba cột có số liệu

Nhánh `feature/crm-record-pages`, tách từ `feature/crm-customer-360` (4327272). Áp dụng cho Khách hàng, Liên hệ, Cơ hội, Báo giá, Đơn hàng. Chủ dự án chốt ngày 22/12/2026.

## Bố cục

- Trái: tên, thẻ màu, nút Cuộc gọi, Nhiệm vụ, Lịch hẹn, Tin nhắn, rồi thông tin tóm tắt.
- Giữa: thẻ số liệu, biểu đồ, bảng. Phải: việc sắp tới, hoạt động, ghi chú.
- Menu ⋯ nằm ở góc phải đầu trang; Esc hoặc bấm ra ngoài thì đóng.
- Ngăn bên phải dùng cùng nội dung, xếp một cột.

## Số liệu (`lib/crm/record-figures.ts`)

- Đơn hàng và công nợ gắn với công ty. Trang Liên hệ hiện số của công ty dưới tiêu đề "Số liệu của …"; số riêng của người liên hệ là cuộc gọi, lịch hẹn, lần liên lạc gần nhất, việc sắp tới.
- Hoạt động mẫu chưa gắn người liên hệ nên số riêng ban đầu là 0; hoạt động ghi từ trang Liên hệ mới được tính.
- Cơ hội: dự báo = giá trị × xác suất của bước; số ngày ở bước so với mức trong cấu hình.
- Báo giá: chênh lệch so với phiên bản liền trước, chiết khấu thêm, số ngày còn hiệu lực.
- Đơn hàng: tiến độ giao tính theo giá trị dòng hàng, vì không cộng được số lượng khác đơn vị.

## Không làm

AI dự báo, Marketing, Trao đổi, đồng bộ công nợ với kế toán.

## Nền sáng (CRM, Marketing, Chat)

- Chủ dự án duyệt ngày 23/12/2026: menu trắng, màu tươi lấy từ xanh và đỏ của logo. Bố cục, nội dung và nền tối giữ nguyên. Bản này thay bảng Navy và đỏ ngày 22/12/2026.
- Biến chung ở `assets/crm/navigation.css`: `--vk-rail` khung trắng, `--vk-on` mục đang chọn, `--vk-hero` băng đầu trang, `--vk-cta-fill` nút chính đỏ, `--vk-fill-*` nền đậm của thẻ số liệu.
- CRM: `app/light.css`, chỉ áp dụng trên màn hình, không áp dụng khi in. Marketing: khối "Nền sáng 12/2026" trong `index.html`. Chat: phần cuối `app/chat-workspace.css`.
- Màu theo ý nghĩa: `--vk-base` quy mô, `--vk-good` đã thu hoặc xong, `--vk-wait` đang chờ hoặc còn nợ, `--vk-late` quá hạn. Mỗi màu có nền nhạt `-bg`.
- Biểu đồ: xanh là phần đạt được, đỏ là mục tiêu, kỳ trước hoặc phần cần chú ý.
- `lib/crm/tone.ts` chọn màu cho thẻ số liệu và nhãn trong bảng. Chỉ số bằng 0 không tô màu cảnh báo.
- `components/crm/Mark.tsx` vẽ biểu tượng tiêu đề và ảnh chữ cái của khách. Bản in không hiện các phần này. Đường xu hướng và mức so kỳ trước trên thẻ số liệu thuộc bảng điều hành, có ở cả hai nền.
- Đồng bộ ba ứng dụng (duyệt 23/12/2026, lấy CRM làm chuẩn): hình dạng dùng chung cho cả nền sáng và nền tối, chuyển nền chỉ đổi màu.
  - Biểu tượng Marketing là các ký hiệu `i-*`, `q-*` trong `index.html`, vẽ theo Lucide, nét 2. Logo mạng xã hội giữ nguyên. Hàm `markHeads()` tự thêm ô biểu tượng trước tiêu đề khối `.h3` theo bảng `MARKS`.
  - Cỡ chữ Marketing: nội dung 13 đến 14px, chú thích 12px, tiêu đề khối 15px, số lớn 26 đến 32px.
  - Biểu đồ Marketing: đường gấp khúc nét 3px có chấm rỗng, cột bo 7px, thanh ngang 11px. Màu nằm ở các biến `--sp*`, `--fn*`, `--heat`. Năm fanpage giữ màu thương hiệu trong `PAGES`.
- `tests/tone.test.ts` giữ tương phản tối thiểu 4,5:1 cho chữ trên nền trắng và chữ trắng trên các nền đậm.
