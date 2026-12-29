# Tiến độ giai đoạn 0

## Mười bước bấm thử

Dùng `npm run trial`, mở hai trình duyệt: một bên chọn vai trò QLKD, một bên Giám đốc.

1. QLKD mở **Đơn hàng**, chọn ĐH-1209, bấm **Xác nhận đơn**. Màn hình báo còn thiếu người nhận, địa chỉ, hạn thu và kho.
2. Bấm **Sửa**, điền đủ bốn mục, lưu, rồi **Xác nhận đơn**.
3. Mở tab **Giao hàng**. Chưa có nút lập phiếu giao. Bấm **Đề nghị xuất kho**.
4. Giám đốc mở cùng đơn, tab **Giao hàng**, bấm **Duyệt xuất kho**.
5. Bên QLKD tự hiện **Lập phiếu giao**. Giao 1 trên 2.
6. Mở tab **Doanh số**: chưa đề nghị ghi được vì chưa giao đủ.
7. Giao nốt 1, quay lại **Doanh số**, bấm **Đề nghị ghi doanh số**. QLKD không tự duyệt được.
8. Giám đốc bấm **Duyệt ghi doanh số**. Nút biến mất, đơn có ngày ghi.
9. QLKD mở **Thu & hoàn tiền**, bấm **Báo đã thu**. Số còn phải thu chưa đổi.
10. Giám đốc bấm **Xác nhận tiền đã vào**: số còn phải thu giảm đúng một lần. Báo thêm một khoản rồi bấm **Trả lại**: số không đổi, có hiện lý do.

## Hồ sơ liên kết và sinh đơn từ cơ hội

Trong CRM Kinh doanh, sáu màn hình dùng chung liên kết hồ sơ, tìm kiếm và bộ lọc theo phân khúc, hãng, chứng từ và cảnh báo. Có thể tạo khách ngay khi thêm cơ hội. Mở cơ hội có hàng hóa, chọn **Sinh đơn hàng**, kiểm tra số lượng và VAT rồi lưu nháp. Chọn **Xem tại Đơn hàng** để mở đơn được đánh dấu hoặc **Ở lại Cơ hội** để xem các chứng từ liên kết.

Đơn trực tiếp phải trình duyệt theo ngưỡng đang cấu hình. Nếu thay số lượng hoặc VAT của báo giá đã đồng ý, đơn giữ mã tham khảo và được duyệt riêng. Quy trình vẫn có mười bước, cần phản hồi khách và bước 9 trước khi xác nhận. Nháp chưa giữ hàng hay ghi công nợ. Đơn bổ sung sau khi Thắng tạo cơ hội tiếp nối và giữ nguyên hồ sơ gốc.

Phạm vi là bản xem thử trên trình duyệt với dữ liệu mẫu. Liên kết chia sẻ mang mã bộ lọc, dữ liệu nhập thêm nằm trong trình duyệt đã tạo. Kiểm thử nghiệp vụ ở `tests/relations.test.ts`.

## Các mốc trước

Nhánh `feature/gd0-dung-thu`, tách từ `xem-thu/2026-12-23` (e0c0cb3). Cập nhật 24/12/2026.

| Mốc                                                                  | Tình trạng         | Bằng chứng                                                                                                                            |
| -------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Gộp bốn nhánh, tới 24/12/2026 (đợt 2 tới N8, điện thoại tới 0a6b978) | Xong               | Không còn commit thiếu; lint, typecheck, test, build đạt. `npm run integration` đạt 67/67 trên bản gộp (78c807b), do phiên đợt 2 chạy |
| Q04 Đà Nẵng không phải kho                                           | Xong, còn chỗ lệch | `tests/decisions.test.ts`                                                                                                             |
| Q30 ghi doanh số khi giao đủ                                         | Xong, còn chỗ lệch | `tests/decisions.test.ts`, `tests/sales.test.ts`                                                                                      |
| Q34 ngưỡng chiết khấu                                                | Xong               | `tests/decisions.test.ts`; form báo giá hiện ai duyệt                                                                                 |
| Q37 hạng tách theo thương hiệu                                       | Xong               | `tests/decisions.test.ts`, `tests/sites-lots-ranks.test.ts`                                                                           |
| Q38 báo giá hiệu lực có hạn                                          | Xong               | `tests/decisions.test.ts`                                                                                                             |
| Q43 bàn giao khách                                                   | Xong               | `tests/record.test.ts`, `tests/sales-links.test.ts`                                                                                   |
| Q60 duyệt xuất kho                                                   | Xong               | `tests/decisions.test.ts`, `tests/after-sales.test.ts`                                                                                |
| Q61 cấp duyệt công nợ                                                | Xong               | `tests/decisions.test.ts`                                                                                                             |
| Q62 Sale báo thu, Kế toán xác nhận                                   | Xong               | `tests/receipts.test.ts`                                                                                                              |
| Q70 nghỉ chiều thứ Bảy                                               | Xong               | `tests/decisions.test.ts`, `tests/web-rules.test.ts`                                                                                  |
| Q121 test T4 có bước duyệt                                           | Xong               | `tests/sales.test.ts`                                                                                                                 |
| 0.3 Bản dùng thử chung                                               | Xong               | `tests/trial-sync.test.ts`, `tests/trial-policy.test.ts`; bấm thử ở 1280 và 390 px                                                    |
| 0.5 Hướng dẫn mở qua Tunnel                                          | Xong phần viết     | `docs/HUONG-DAN-TUNNEL.md`; phần Cloudflare chưa ai thử trên tài khoản thật                                                           |
| Dời thư mục theo Q120                                                | Chưa               | Chờ xong phần Thiết lập, nhập liệu và phần Chat đang làm                                                           |

## Chat nhóm và mã QR

Làm trên `feature/chat-nhom`, đã gộp vào `feature/gd0-dung-thu` ngày 24/12/2026, cùng `main` tới 846f74b và bản sửa ô chọn trên điện thoại (21ffcc1). Khung ba cột gọn, tạo nhóm, 50 tính năng, trang người ngoài, nút Quay lại trên Android.

- Test: `tests/chat-rooms.test.ts`, `tests/trial-guest.test.ts`, `tests/back-steps.test.ts`. Toàn bộ 362/362 trên bản gộp, chatbot 38/38; lint, typecheck, build đạt. Bấm thử bằng Edge ở 1600, 1280, 1100, 390, 360 px, gồm hai trình duyệt riêng cho nhân viên và người ngoài.
- Chưa kiểm: quét bằng Zalo trên điện thoại thật; nút Quay lại trên máy Android thật.
- Chờ đưa vào `QUYET-DINH.md`: trưởng nhóm tự duyệt người ngoài; người ngoài vào phòng chat trên web, không qua Zalo OA (chủ dự án chọn ngày 24/12/2026).

## Ngưỡng duyệt

Mã nguồn và trang công khai chỉ có số mẫu. Bản dùng thử đọc số của công ty từ `.trial/chinh-sach.json`, tệp này không vào kho mã. Đã đổi trong bản thử thì giữ số đang dùng. Mẫu tệp (số ví dụ):

```json
{
  "limits": { "manager": 4, "director": 9 },
  "creditTier": { "over": 12, "late": 40 }
}
```

`limits`: chiết khấu vượt mức nào thì QLKD, Giám đốc duyệt (%). `creditTier`: QLKD được duyệt vượt hạn mức nợ tới bao nhiêu %, nợ quá hạn tới bao nhiêu ngày. Để trống thì mọi ngoại lệ công nợ do Giám đốc duyệt.

## Chỗ lệch trong dữ liệu mẫu

- ĐH-1206, ĐH-1207, ĐH-1208 đã ghi doanh số nhưng chưa giao đủ, trái Q30. Sửa thành đã giao thì số đơn "đã giao" và tồn kho đổi, lệch chế độ Trình bày. Chờ chủ dự án chọn. Luật mới vẫn áp dụng cho mọi thao tác từ nay.
- Kho Đà Nẵng còn tồn mẫu. Chỉ chuyển đi được, không nhập, không xuất đơn mới từ đó.

## Giả định

- Chưa có vai trò Kế toán. Giám đốc xác nhận khoản thu và duyệt xuất kho thay, màn hình ghi rõ.
- Khoản Sale báo được lưu riêng (`claims`), chỉ vào `payments` khi xác nhận. Ngày thu là ngày Sale báo tiền vào.
- Hủy khoản thu đã xác nhận vẫn theo quyền cũ: QLKD và Giám đốc. Đơn còn khoản chờ xác nhận thì không hủy được.
- Công nợ được kiểm hai lần: khi xác nhận đơn và khi duyệt xuất kho. Nợ xấu đi sau lần duyệt trước thì phải duyệt lại.
- Mỗi đơn duyệt xuất một lần, giao nhiều đợt không phải duyệt lại. Đơn đang giao từ trước coi như đã duyệt.
- Chiết khấu vượt ngưỡng Giám đốc thì QLKD duyệt trước, Giám đốc duyệt sau. Người lập không tự duyệt, kể cả QLKD.
- Khách chưa đặt hạn mức vẫn coi là không giới hạn ở bản mô phỏng; bản thật phải chặn theo `DATA-SCHEMA.md`.

### 29/12/2026 · Gói thử web trên Linux

- Đóng gói riêng các trang và tài nguyên dùng dữ liệu mẫu trong `deploy/tenten`. Có kiểm tra nội dung qua HTTP, khởi động lại Docker và hướng dẫn quay lại bản trước.
- Workflow cảnh báo các dòng nhập giống nhau để người dùng tự chọn. Giữ nguyên cổng nghiệm thu dữ liệu thật và cách xuất bản trang hiện hành.
