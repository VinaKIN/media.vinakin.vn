# Hướng dẫn nối kênh cho chatbot-worker (21/11/2026)

> Kho này công khai: file này KHÔNG chứa khóa, token hay số điện thoại. Mọi khóa nhập bằng `dat-khoa-kenh.cmd` (ô ẩn).

Địa chỉ Worker: `https://vinakin-chatbot.vinakin.workers.dev`

## Trước khi bắt đầu

- Worker nhận tin nhưng **không trả lời ai** cho đến khi biến `CHANNELS_ENABLED` có tên kênh (mặc định trống). Bật ở bước cuối của `dat-khoa-kenh.cmd`.
- Chỉ bật sau khi anh Huy đã duyệt kịch bản và tự thử vài câu (gồm câu hỏi giá, bảo hành, cho số điện thoại).
- Kiểm trạng thái bất cứ lúc nào: mở `/health` (chỉ hiện đúng/sai, không lộ khóa).
- Tắt gấp: đặt `CHANNELS_ENABLED = ""` trong `wrangler.toml`, chạy lại `deploy.cmd`.

## 1. Messenger (Fanpage VinaKIN)

1. Vào developers.facebook.com, mở ứng dụng Meta, thêm sản phẩm **Messenger**.
2. **Webhook**: Callback URL `https://vinakin-chatbot.vinakin.workers.dev/webhook/messenger`. Verify token là chuỗi anh đặt (hoặc script tự tạo ở bước đặt khóa). Phải đặt khóa **trước** rồi mới bấm Verify, vì Worker kiểm mã này.
3. Đăng ký (subscribe) các trường: `messages` và `message_echoes` (echo giúp bot im lặng khi nhân viên trả lời tay). Gắn Trang VinaKIN vào ứng dụng.
4. Lấy **Page access token** của Trang và **App Secret** (Cài đặt, Cơ bản). Điền `META_APP_ID` (công khai) vào `wrangler.toml`.
5. Để khách ngoài trả lời được, ứng dụng cần chế độ Live và quyền nhắn tin (`pages_messaging`) được Meta duyệt; ở chế độ phát triển chỉ người có vai trò trong ứng dụng nhắn được.
6. Bot trả lời ngay trong cửa sổ 24 giờ của Messenger, nên không cần gắn thẻ.

## 2. Zalo OA (VinaKIN DOOR)

1. Vào developers.zalo.me, mở ứng dụng, liên kết OA đã xác minh.
2. **Webhook URL**: `https://vinakin-chatbot.vinakin.workers.dev/webhook/zalo`; bật sự kiện nhận tin nhắn văn bản của người dùng (`user_send_text`).
3. Lấy: App ID, khóa bí mật ứng dụng, **OA Secret key** (kiểm chữ ký webhook), access token và refresh token của OA. Worker tự làm mới token khi hết hạn và lưu token mới (refresh token của Zalo dùng một lần).
4. **Chưa kiểm với Zalo thật**: công thức chữ ký (`sha256(app_id + nội dung + timestamp + OA secret)`, tiêu đề `X-ZEvent-Signature`) và đường gửi tin theo tài liệu em đọc, cần thử một tin thật. Nếu webhook báo 401 thì gửi em đúng mã lỗi (không gửi khóa).
5. Giới hạn: khi nhân viên trả lời tay trong trang OA, bot chưa tự biết để im lặng (khác Messenger). Bot chỉ dừng khi nó đã chuyển người.

## 3. Telegram báo cho sale

Tạo bot bằng @BotFather, thêm bot vào nhóm sale, lấy id nhóm. Worker gửi: kênh, lý do, mã luồng rút gọn, câu hỏi (không kèm số điện thoại, email). Sale vào hộp thư Messenger hoặc Zalo OA để trả lời; bot dừng 30 phút ở luồng đó.

## 4. Widget trên website (vinakin.vn, romadio.vn, winboss)

1. Đặt `CHANNELS_ENABLED` có `web` (website được liệt kê ở `WIDGET_SITES` trong `wrangler.toml`: vinakin.vn, romadio.vn, winboss.vn, winboss.biz và bản www).
2. Dán **một dòng** vào phần đầu hoặc cuối trang (plugin Insert Headers and Footers hoặc theme):

```html
<script src="https://vinakin-chatbot.vinakin.workers.dev/widget.js" defer></script>
```

3. Widget là bong bóng "Hỏi trợ lý AI" góc phải dưới, có nút Nhắn Messenger và Gọi Hotline, chặn số điện thoại/email ngay ở trình duyệt, giới hạn 20 tin mỗi người mỗi giờ.
4. Muốn gỡ: xóa dòng script (bong bóng biến mất ngay) hoặc bỏ `web` khỏi `CHANNELS_ENABLED`.

## 5. Thử từng bước

1. `dat-khoa-kenh.cmd`, đặt khóa, **chưa bật**; mở `/health` thấy kênh `configured: true`.
2. Đăng ký webhook ở Meta, Zalo (bấm Verify thành công).
3. Bật **một kênh** (bắt đầu `web` hoặc `messenger`), tự nhắn thử: hỏi mã sản phẩm, hỏi giá, gửi số điện thoại, bảo "gặp tư vấn viên". Kiểm Telegram nhận cảnh báo và bot dừng.
4. Theo dõi một tuần: danh sách câu chưa trả lời (`/admin/unanswered` với `ADMIN_TOKEN`, hoặc Telegram), bổ sung catalog.

## Quyền riêng tư và giới hạn

- Số điện thoại, email, chuỗi giống khóa trong tin của khách không được gửi tới AI và không được lưu; bot báo đã chuyển tư vấn viên.
- Mỗi người một luồng: nhớ tối đa 6 lượt, quên sau 30 phút, xóa hẳn sau 2 giờ; tối đa 30 tin mỗi giờ.
- Nhật ký câu chưa trả lời (tối đa 200) chỉ có câu hỏi, kênh, giờ, mã luồng rút gọn; đọc cần `ADMIN_TOKEN`.
- Bot trả lời 24/7. Câu đầu tiên của mỗi luồng có "Em là trợ lý AI của VinaKIN DOOR."
