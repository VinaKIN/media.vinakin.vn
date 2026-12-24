# Bàn giao cho người làm web (gertio.com, romadio.com)

Hợp đồng đầy đủ: [WEB_INTAKE_API.md](WEB_INTAKE_API.md). **CRM đã có mã đầu nhận nhưng đang tắt**, chưa nối web nào.

## Mã mẫu

- Node: [samples/send.mjs](samples/send.mjs). Đã kiểm với logic đầu nhận trong bộ test.
- WordPress: [samples/vinakin-crm-bridge/](samples/vinakin-crm-bridge/vinakin-crm-bridge.php). Đã chạy bằng PHP 8.3 với WordPress giả lập, gửi vào mã đầu nhận trên máy. **Chưa chạy trên WordPress thật**, chưa cài lên web nào, không sửa plugin đang chạy. Thử trên bản staging trước.

## Quy tắc

- Ký bằng `hash_hmac` trên **đúng chuỗi body đã gửi**, gửi bằng `wp_remote_post`. Không encode lại sau khi ký.
- Khóa đặt trong `wp-config.php` hoặc biến môi trường. Không lưu trong bảng cài đặt, không đưa vào mã trình duyệt.
- Gửi nền, không làm chậm thao tác của đại lý.
- WP-Cron chỉ chạy khi có lượt truy cập. Nếu không đều, đặt `define('DISABLE_WP_CRON', true);` và gọi bằng cron của máy chủ mỗi phút:

```
* * * * * cd /duong-dan/wordpress && php wp-cron.php >/dev/null 2>&1
```

- Hàng chờ hồ sơ chỉ lưu mã hồ sơ và phiên bản; dữ liệu đọc lại từ cổng lúc gửi. Bộ lọc `vinakin_crm_dossier_data` phải trả cả `revision`, thiếu thì bị ghi lỗi `no_data`. Cổng chưa lưu xong phiên bản đó thì mẫu chờ lượt sau.
- Gửi lại sau 1, 5, 30 phút, 2 giờ, 12 giờ, cùng `event_id`, timestamp và chữ ký mới.
- Hàng chờ có dữ liệu liên hệ phải mã hóa và tự xóa sau tối đa 24 giờ. Hết lượt thì báo người phụ trách.
- Tắt plugin mẫu thì hàng chờ này bị xóa ngay, vì lịch dọn cũng dừng. Chờ hàng chờ trống rồi mới tắt hoặc nâng cấp.
- Chỉ báo "gửi thành công" cho khách khi CRM đã nhận hoặc hàng chờ đã lưu.
- **Nếu dùng hàng chờ, câu "không lưu trên máy chủ web" trong chính sách phải được sửa cho đúng.**

## Việc cần sửa trên web

1. Biểu mẫu đối tác thêm **loại đối tác** và **tỉnh**. Hợp đồng `dealer.requested` hiện chưa có hai trường này: gửi `lead.submitted` với `party` và `province`, hoặc thống nhất nâng `schema` trước khi làm.
2. Ô đồng ý `dealer_notice` và `marketing` tách riêng, không tích sẵn. Mỗi ô được tích gửi một `consent.changed`.
3. Mỗi lần sửa câu chữ đồng ý phải đổi `notice_id`.
4. romadio.com chưa có trang chính sách dữ liệu: cần công bố trước khi nối.

## Tên miền

`app/page.tsx` đang chuyển `gertio.com` sang cổng đại lý, trong khi tên miền này là website giới thiệu. Không trỏ tên miền chính vào CRM; dùng tên miền phụ cho cổng đại lý. Không tự sửa DNS.
