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

## Màu nền sáng (CRM, Marketing, Chat)

- Biến chung ở `assets/crm/navigation.css`: `--vk-rail` thanh bên navy, `--vk-band` thanh tiêu đề xanh, `--vk-cta` nút chính đỏ.
- Màu theo ý nghĩa: `--vk-base` quy mô, `--vk-good` đã thu hoặc xong, `--vk-wait` đang chờ hoặc còn nợ, `--vk-late` quá hạn. Mỗi màu có nền nhạt `-bg`.
- `lib/crm/tone.ts` chọn màu cho thẻ số liệu và nhãn trong bảng. Chỉ số bằng 0 không tô màu cảnh báo.
- Chủ dự án chốt ngày 22/12/2026 áp dụng cho cả ba ứng dụng, chỉ đổi màu nền sáng. Nền tối giữ nguyên bảng màu.
- `tests/tone.test.ts` giữ tương phản tối thiểu 4,5:1 cho các biến trên.
