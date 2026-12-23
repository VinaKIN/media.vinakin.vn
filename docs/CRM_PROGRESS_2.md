# CRM đợt 2 · tiến độ

Nhánh `feature/crm-web-dealer`, worktree `vk-crm-web-dealer`, tách từ M8 (`c108b6c`). Không push, không deploy.

Phần A (N0–N5, bản trình diễn trên trình duyệt) đã xong. Phần B (N6, bước ghi của N7) chưa làm. Chưa nối gertio.com và romadio.com, chưa nhận dữ liệu thật.

## Các mốc

| Mốc | Trạng thái |
|---|---|
| N0, N1 Hợp đồng, chữ ký, hàm nghiệp vụ, công cụ chạy thử | Xong 22/12/2026 |
| N2 Dữ liệu giả, nhận khách từ web, khối Web & Đại lý, báo cáo Nguồn khách | Xong 23/12/2026 |
| N3 Công trình | Xong 23/12/2026. Chưa liên kết đọc sang công trình của VinaKIN Group (đề bài ghi "có thể") |
| N4 Hàng đang về | Xong 23/12/2026 |
| N5 Hạng đại lý, thông báo tháng | Xong 23/12/2026 |
| N6 Migration 010, role crm_intake, API, màn live | Chưa làm. AGENTS.md đang cấm sửa `db/` và `app/api/`, cần chủ dự án cho ngoại lệ |
| N7 Nhập khách, đối chiếu, lưu giữ | Chạy thử và đối chiếu đã có. Bước ghi chờ N6 |
| N8 Rà soát, tài liệu | Làm sau N6, N7 |

## Màn hình mới

| Phân hệ | Thẻ | Mã nguồn |
|---|---|---|
| crm-customers | Tiềm năng (thêm nguồn web), Đại lý, Kết nối web | `components/crm/after/Leads.tsx`, `components/crm/web/` |
| crm-deals | Công trình | `components/crm/web/Sites.tsx` |
| crm-products | Hàng đang về | `components/crm/web/Lots.tsx` |
| crm-pricing-policy | Hạng đại lý | `components/crm/web/Ranks.tsx` |
| crm-reports | Nguồn khách | `lib/crm/lead-report.ts` |
| crm-workspace | Khối Web & Đại lý | `components/crm/web/WebBlock.tsx`, `lib/crm/web-board.ts` |

Quy tắc ghi nằm ở `lib/crm/sales-web.ts`, đọc và tính ở `dealers.ts`, `lots.ts`, `web-view.ts`. Dữ liệu giả ở `sales-seed-web.ts`; `sales-seed.ts` của đợt 1 giữ nguyên.

## Bấm thử 10 bước

Mở `business.html`, vai trò Giám đốc.

1. Khách hàng, thẻ **Kết nối web**: bấm **Khách gửi biểu mẫu**, rồi **Gửi trùng**. Số Đã nhận tăng 1, Trùng tăng 1, chỉ có một khách mới.
2. Thẻ **Tiềm năng**, lọc nguồn Từ web, mở khách vừa tạo: thấy thời gian còn lại để phản hồi. Bấm **Đang liên hệ** thì đồng hồ dừng.
3. Bấm **Chuyển thành khách**: có khách, liên hệ và cơ hội ở bước 1. Bấm lần hai không tạo thêm.
4. Thẻ **Kết nối web**, bấm **Đại lý chưa gắn**, mở hồ sơ ở **Đại lý › Hồ sơ web** và gắn vào một đại lý.
5. **Đại lý › Chờ xét**: nhận hoặc từ chối một yêu cầu. Từ chối phải có lý do.
6. Cơ hội, thẻ **Công trình**, mở CT-001: xem cảnh báo trùng và bấm **Giao cho CT-001**. Đổi sang Sale, mở lại: chỉ thấy lý do trùng, không thấy bên kia.
7. Đơn hàng, thẻ **Yêu cầu kho & mua**, mở YM-003, bấm **Tạo lô nhập**, lưu, rồi **Nhập kho** đủ 20. Yêu cầu mua tự chuyển Đã nhận.
8. Hàng hóa, thẻ **Hàng đang về**, mở LO-003, **Đổi ngày về** kèm lý do: có lịch sử ngày và việc báo khách cho đơn đang giữ hàng (dữ liệu mẫu chưa có đơn nào giữ).
9. Chính sách giá, thẻ **Hạng đại lý**, bấm **Chốt hạng tháng 11/2026** và duyệt.
10. **Đại lý › Thông báo tháng**, mở Gia Hòa: soạn nháp, duyệt, chép nội dung. Hải Vân bị loại vì chưa đồng ý nhận. Không có nút gửi.

Muốn làm lại từ đầu: phân hệ Tất cả, **Khôi phục dữ liệu mẫu**.

## Tiêu chí nghiệm thu

Đánh dấu khi đạt đủ. "Bản trình diễn" là phần chạy trên trình duyệt, chưa phải máy chủ và PostgreSQL.

| Mã | Kết quả | Bằng chứng, phần còn thiếu |
|---|---|---|
| W1 | Đạt | `web-contract.test.ts` |
| W2 | Một phần | 10 lần đồng thời với kho trong bộ nhớ; bản trình diễn gửi 10 lần tạo 1 khách, khác nội dung báo xung đột. Chưa kiểm trên PostgreSQL |
| W3 | Một phần | Bản 3 đến trước bản 2 vẫn giữ 3. Chưa kiểm DB lỗi giữa chừng |
| W4 | Chưa làm | Chờ N6 |
| W5 | Một phần | Đầu nhận và công cụ nhập không in dữ liệu. Chưa rà phía DB, API |
| W6 | Một phần | Thiếu cấu hình trả 503 ở logic, chưa có route. Bản tĩnh: không ghi nhận yêu cầu mạng, không chứa khóa, chỉ có số 0900 000 xxx |
| W7 | Đạt ở bản trình diễn | `web-contract.test.ts`, `web-intake.test.ts`. Chưa kiểm với DB |
| C1 | Đạt ở bản trình diễn | Rút đồng ý liên hệ thì dừng đồng hồ phản hồi, cảnh báo khi gọi hoặc soạn tin, bị loại khỏi thông báo tháng, giữ lịch sử |
| C2 | Một phần | Đọc 3.183 dòng, giữ mã, chạy lại. Chưa có bước ghi trong giao dịch |
| L1 | Đạt ở bản trình diễn | `web-intake.test.ts` |
| L2 | Đạt ở bản trình diễn | 4.860.000.000 và 2.671.000.000 không đổi sau khi nhận hồ sơ web |
| H1 | Đạt ở bản trình diễn | `sites-lots-ranks.test.ts` |
| H2 | Đạt ở bản trình diễn | `sites-lots-ranks.test.ts` |
| R1 | Đạt | `web-rules.test.ts` và từ đơn hàng ở `sites-lots-ranks.test.ts` |
| R2 | Đạt ở bản trình diễn | Kỳ đã chốt không đổi khi thêm mức mới |
| P1 | Đạt ở bản trình diễn | Test quyền; 27 màn với vai trò Sale không lộ tên người khác. Quyền phía máy chủ chờ N6 |
| U1 | Đạt trên Chromium | 390, 768, 1280, 1440px không tràn; tương phản màn mới đạt ở hai nền; Enter, Tab, Esc đúng; không lỗi console. Chưa thử Safari, Firefox, trình đọc màn hình |
| X1 | Đạt | 174/174 test, tệp test cũ không sửa. `preview:static` hai lần giống hệt |

## Giả định

- `consent` mỗi sự kiện một mục đích; mục đích thêm gửi bằng `consent.changed`.
- `topic`, `building_type`, `door_interest` nhận chuỗi mã tối đa 80 ký tự vì chưa có danh sách của web.
- Yêu cầu mang header `Origin` bị từ chối 401; sai `Content-Type` trả 400; không phải POST trả 405.
- Gợi ý bước cơ hội: giai đoạn 09–11, done, failed không gợi ý. Lệch tính từ lần đổi sau cùng của một trong hai bên.
- Trùng tên công trình: cùng tỉnh và trùng từ 70% trở lên sau khi bỏ dấu.
- File nhập: cột `ma_khach,ten,dien_thoai,email,tinh,nguon`, tùy chọn `dong_y_muc_dich,dong_y_luc,dong_y_nguon`, phân cách dấu phẩy. Mã lặp trong file thì từ chối mọi dòng mang mã đó. **Cần đối chiếu với file khách thật.**
- File đối chiếu: cột `ma_ho_so,phien_ban,trang_thai,gia_tri,thoi_diem`, mỗi lần một nguồn.
- Hạng: cửa sổ 12 tháng tính theo ngày lịch; "xuống hạng trong 90 ngày" chỉ xét đơn đã có.
- Với mức 1, 3, 6 tỷ, 11 đại lý mẫu chỉ có Bạc hoặc Chưa xếp hạng. Giữ nguyên đơn và mức; hạng Vàng, Bạch kim kiểm bằng dữ liệu riêng trong test.
- Đơn mẫu chưa có đơn nào thiếu hàng, nên cột Đang giữ trên lô là 0. Phép giữ hàng kiểm bằng test.
- Báo cáo Nguồn khách hiện 0 đơn: khách web mẫu từ tháng 9, còn đơn mẫu có gắn cơ hội đều trước tháng 5. Không ghép ngược thời gian. Tạo đơn từ cơ hội của khách web thì báo cáo có số.
- Đơn được tính cho khách đầu tiên khi cùng cơ hội, hoặc khi khách hàng được tạo từ khách web đó và chưa từng mua.
- Giao diện dùng chữ "mức giả định" thay cho "mức demo" vì AGENTS.md không cho hiện chữ "demo".
- Hai mục cùng thời điểm thì rút đồng ý được ưu tiên. Ghi tay luôn xếp sau mục trước đó.

## Nhật ký

- 22/12/2026 · Phần logic và tài liệu làm trước 1B. lint, typecheck, 73/73 test, build đạt. preview:static cho đúng nội dung đã commit ở business.html và chat.html (cùng mã băm). Chưa chạy integration (không có thay đổi DB). Mã PHP chưa chạy thử vì máy không có PHP.
- 23/12/2026 · Gộp 1B (`0b73fc6`), làm N2–N5. lint, typecheck, 174/174 test (chạy theo ba nhóm), `next build`, preview:static đạt. Không có thay đổi DB nên không chạy lại integration.
- 23/12/2026 · Sửa chung cho mọi danh sách ở điện thoại: cột đầu từng bị bóp còn một chữ mỗi dòng, có từ đợt 1.
- 23/12/2026 · Gộp bản sửa mới của 1B (`74078dd`): bản in, popup trên điện thoại, danh sách nhân viên của Sale. Áp dụng cùng quy tắc cho hộp Cuộc gọi, Lịch hẹn, Nhiệm vụ. Chạy lại lint, typecheck, 174/174 test, `next build`, preview:static hai lần: đạt.
