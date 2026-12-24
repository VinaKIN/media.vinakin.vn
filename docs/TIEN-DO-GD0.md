# Tiến độ giai đoạn 0

Nhánh `feature/gd0-dung-thu`, tách từ `xem-thu/2026-12-23` (e0c0cb3). Cập nhật 24/12/2026.

| Mốc                                     | Tình trạng | Bằng chứng                                                                        |
| --------------------------------------- | ---------- | --------------------------------------------------------------------------------- |
| Gộp `crm-m8-links` (99d20e1)            | Xong       | Không còn commit thiếu từ bốn nhánh; lint, typecheck, test đạt                    |
| Q43 bàn giao khách                      | Xong       | Một cách làm cho mọi lối vào, `tests/record.test.ts`, `tests/sales-links.test.ts` |
| Q62 Sale báo thu, Kế toán xác nhận      | Xong       | `tests/receipts.test.ts`; bấm thử ở 390 và 1280 px                                |
| Q121 test T4 có bước duyệt vượt hạn mức | Xong       | `tests/sales.test.ts`                                                             |
| Q61 mức duyệt theo 20% và 60 ngày       | Chưa       | Đang dùng mức của nhánh Codex: QLKD duyệt, đơn do QLKD lập thì Giám đốc duyệt     |
| Q04, Q30, Q34, Q37, Q38, Q60, Q70       | Chưa       | Việc 4 trong sổ việc                                                              |
| Dời thư mục theo Q120                   | Chưa       | Chờ hết việc trên `crm-web-dealer` và `crm-phone`                                 |

## Giả định

- Chưa có vai trò Kế toán. Giám đốc xác nhận khoản thu thay, màn hình ghi rõ.
- Khoản Sale báo được lưu riêng (`claims`), chỉ vào `payments` khi xác nhận, nên mọi phép tính nợ giữ nguyên.
- Ngày thu là ngày Sale báo tiền vào, không phải ngày xác nhận.
- Hủy khoản thu đã xác nhận vẫn theo quyền cũ: QLKD và Giám đốc.
- Đơn còn khoản chờ xác nhận thì không hủy được.
