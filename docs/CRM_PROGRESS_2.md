# CRM đợt 2 · tiến độ

Nhánh `feature/crm-web-dealer`, worktree `vk-crm-web-dealer`, tách từ M8 (`c108b6c`). Không push, không deploy.

Phần A (N0–N5, bản trình diễn trên trình duyệt) đã xong. Phần B: N6 đã xong, mặc định tắt, đạt `npm run integration` trên PostgreSQL 17.8 và Redis 7.4.11. N7 đã xong, mặc định tắt, cũng đạt `npm run integration` (24/12/2026). N8 đã xong: rà soát, sửa lỗi, tài liệu; migration 013 của N8 đạt `npm run integration` 67/67 trên PostgreSQL 17.8 và Redis 7.4.11 thật (24/12/2026). Chưa nối gertio.com và romadio.com, chưa nhận dữ liệu thật.

## Các mốc

| Mốc | Trạng thái |
|---|---|
| N0, N1 Hợp đồng, chữ ký, hàm nghiệp vụ, công cụ chạy thử | Xong 22/12/2026 |
| N2 Dữ liệu giả, nhận khách từ web, khối Web & Đại lý, báo cáo Nguồn khách | Xong 23/12/2026 |
| N3 Công trình | Xong 23/12/2026. Chưa liên kết đọc sang công trình của VinaKIN Group (đề bài ghi "có thể") |
| N4 Hàng đang về | Xong 23/12/2026 |
| N5 Hạng đại lý, thông báo tháng | Xong 23/12/2026 |
| N6 Migration 010, role crm_intake, API, màn live | Xong 23/12/2026, mặc định tắt. Đạt trên PostgreSQL 17.8 và Redis 7.4.11 thật. Chủ dự án cho phép thêm tệp mới vào `db/` và `app/api/` ngày 23/12/2026; tệp cũ ở đó giữ nguyên |
| N7 Nhập khách, đối chiếu, lưu giữ | Xong 24/12/2026, mặc định tắt. Đạt trên PostgreSQL 17.8 và Redis 7.4.11 thật |
| N8 Rà soát, tài liệu | Xong 24/12/2026. Rà lại toàn bộ đợt 2, tìm 25 lỗi ở bản trình diễn và 15 ở phần máy chủ; sửa hết trừ 1 lỗi nhẹ ở máy chủ, ghi ở Giả định (migration 013) |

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

Màn live (chỉ khi `CRM_GROUP_MODE=authenticated`): `components/crm/web/Live.tsx` ở Khách hàng, gồm Tiềm năng, Hồ sơ web, Đại lý, Chờ xét, Kết nối web, Dữ liệu cá nhân. Bản tĩnh công khai không chứa màn này.

## Phần máy chủ (N6, N7)

| Phần | Tệp |
|---|---|
| Bảng, RLS, role, hàm nhận | `db/010_web_intake.sql` |
| Đầu nhận | `app/api/intake/web/route.ts`, `lib/web/server.ts`, `lib/web/store.ts` |
| API đọc và xử lý | `app/api/web/route.ts`, `lib/web/api.ts`, `lib/web/live.ts` |
| Nhập khách, lưu giữ, xóa: bảng và hàm | `db/011_import_privacy.sql`, `db/012_privacy_guards.sql` |
| Nhập khách | `lib/web/import.ts` (kế hoạch), `lib/web/importer.ts` (ghi), `lib/web/operator.ts` (phiên của người chạy lệnh), `scripts/import-customers.ts` |
| Sửa lỗi của 010 đến 012 tìm thấy ở N8 | `db/013_web_repairs.sql` |
| Đối chiếu Drive | `lib/web/reconcile.ts`, `scripts/reconcile-dossiers.ts` |
| Dữ liệu cá nhân | `lib/web/privacy.ts`, `components/crm/web/LivePrivacy.tsx` |
| Test | `tests/fixtures/web-suite.ts`, `privacy-suite.ts`, `repair-suite.ts` (dùng chung), `web-database.test.ts`, `repair-database.test.ts`, `import-database.test.ts`, `privacy-database.test.ts`, `import-command.test.ts`, `web-routes.test.ts`, `web.integration.ts` |

Hướng dẫn nhập khách, lưu giữ và xóa: [NHAP_KHACH_VA_LUU_GIU.md](NHAP_KHACH_VA_LUU_GIU.md).

## Bấm thử 10 bước

Mở `business.html`, vai trò Giám đốc.

1. Khách hàng, thẻ **Kết nối web**: bấm **Khách gửi biểu mẫu**, rồi **Gửi trùng**. Số Đã nhận tăng 1, Trùng tăng 1, chỉ có một khách mới.
2. Thẻ **Tiềm năng**, lọc nguồn Từ web, mở khách vừa tạo: thấy thời gian còn lại để phản hồi. Bấm **Đang liên hệ** thì đồng hồ dừng.
3. Bấm **Chuyển thành khách**, chọn **Nhóm khách** rồi lưu: có khách, liên hệ và cơ hội ở bước 1. Bấm lần hai không tạo thêm.
4. Thẻ **Kết nối web**, bấm **Đại lý chưa gắn**, mở hồ sơ ở **Đại lý › Hồ sơ web** và gắn vào một đại lý.
5. **Đại lý › Chờ xét**: nhận hoặc từ chối một yêu cầu. Từ chối phải có lý do.
6. Cơ hội, thẻ **Công trình**, mở CT-001: xem cảnh báo trùng và bấm **Giao cho CT-001**. Đổi sang Sale, mở lại: chỉ thấy lý do trùng, không thấy bên kia.
7. Đơn hàng, thẻ **Yêu cầu kho & mua**, mở YM-003, bấm **Tạo lô nhập**, điền nhà cung cấp, lưu, rồi **Nhập kho** đủ 20. Kho nhận chỉ có Hà Nội và TP.HCM (Q04). Yêu cầu mua tự chuyển Đã nhận. Nhập quá số còn lại thì phải nêu lý do.
8. Hàng hóa, thẻ **Hàng đang về**, mở LO-003, **Đổi ngày về** kèm lý do: có lịch sử ngày và việc báo khách cho đơn đang giữ hàng (dữ liệu mẫu chưa có đơn nào giữ).
9. Chính sách giá, thẻ **Hạng đại lý**, bấm **Chốt hạng tháng 11/2026**: hạng xét riêng từng thương hiệu (Q37) nên với mức giả định 1, 3, 6 tỷ chưa đại lý nào có hạng. Muốn xem cảnh lên hạng, bấm **Thêm mức mới**, áp dụng từ 01/11/2026 với 500, 600, 700 triệu, rồi chốt và duyệt: Nam Phong lên Bạch kim ở WINBOSS, kỳ 10/2026 giữ mức cũ.
10. **Đại lý › Thông báo tháng**, mở Gia Hòa: soạn nháp, duyệt, chép nội dung. Hải Vân bị loại vì chưa đồng ý nhận. Không có nút gửi.

Muốn làm lại từ đầu: phân hệ Tất cả, **Khôi phục dữ liệu mẫu**.

## Tiêu chí nghiệm thu

Đánh dấu khi đạt đủ. "Bản trình diễn" là phần chạy trên trình duyệt, chưa phải máy chủ và PostgreSQL. Kết quả ghi "PostgreSQL 17.8" (W2, W3, W4, C2) đã chạy lại với đủ migration 001 đến 013 ngày 24/12/2026.

| Mã | Kết quả | Bằng chứng, phần còn thiếu |
|---|---|---|
| W1 | Đạt | `web-contract.test.ts` |
| W2 | Đạt | PostgreSQL 17.8, 12 kết nối: 10 lần gửi đồng thời tạo 1 khách, khác nội dung trả 409. `web.integration.ts` |
| W3 | Đạt | Chữ có ký tự hỏng từng làm web nhận 503 mãi, đã sửa ở N8. Bản 3 trước bản 2 giữ 3; lỗi xử lý thì giữ sự kiện và xử lý lại được. PostgreSQL 17.8: cắt kết nối giữa giao dịch thì không ghi dở, gửi lại thành công |
| W4 | Đạt | PostgreSQL 17.8, login thật: `crm_intake` gọi được đúng một hàm, không đọc được bảng nào; tenant trong body bị từ chối; RLS chặn chéo tenant và vai trò; login thuộc hai nhóm bị từ chối |
| W5 | Đạt | Log và câu trả lời của đầu nhận, nhật ký sự kiện không chứa tên, điện thoại, email, chữ ký, khóa. `web-database.test.ts`, `web-contract.test.ts` |
| W6 | Đạt | Route thật: thiếu từng biến đều trả 503, dịch vụ chết cũng trả 503 (`web-routes.test.ts`). Bản tĩnh: không ghi nhận yêu cầu mạng, không chứa khóa, chỉ có số 0900 000 xxx |
| W7 | Đạt | Bản trình diễn và PGlite: hai web trùng mã là hai hồ sơ, giai đoạn lạ vào hàng chờ |
| C1 | Đạt | N8 sửa ba chỗ lời rút chưa lan tới: phiếu của người đã thành đại lý, tài khoản web của đại lý, lời rút tới trước biểu mẫu khi đồng hồ web chạy nhanh (`repair-database.test.ts`, `web-review.test.ts`). Khách hàng rút đồng ý sau khi đã chuyển đổi cũng có hiệu lực ngay ở phiếu web. PGlite: có hiệu lực ngay, lịch sử không sửa được, rút đồng ý tới trước biểu mẫu vẫn tính. Bản trình diễn: Rút đồng ý liên hệ thì dừng đồng hồ phản hồi, cảnh báo khi gọi hoặc soạn tin, bị loại khỏi thông báo tháng, giữ lịch sử |
| C2 | Đạt | PostgreSQL 17.8 (`web.integration.ts`) và PGlite (`import-database.test.ts`): ghi 3.183 dòng, mã giữ từng ký tự kể cả số 0 đầu, dấu cách, hoa thường; chạy lại hoặc chạy hai lần không tạo thêm; lỗi ở dòng 2.004 thì không ghi dòng nào; sai mã xác nhận, đổi file, sai số dòng đều dừng. Ô điện thoại nhiều số: PostgreSQL 17.8. **Chưa chạy với file khách thật** |
| L1 | Đạt | `web-intake.test.ts`; duyệt đại lý thì phiếu gốc đóng theo, không tạo khách thứ hai; PGlite: chuyển hai lần chỉ tạo một khách và một cơ hội, khách trùng phải chọn |
| L2 | Đạt ở bản trình diễn | 4.860.000.000 và 2.671.000.000 không đổi sau khi nhận hồ sơ web |
| H1 | Đạt ở bản trình diễn | `sites-lots-ranks.test.ts`, `web-review.test.ts`: lô tạo từ yêu cầu mua phải đủ số cần mua |
| H2 | Đạt ở bản trình diễn | `sites-lots-ranks.test.ts` |
| R1 | Đạt | `web-rules.test.ts` và từ đơn hàng ở `sites-lots-ranks.test.ts` |
| R2 | Đạt ở bản trình diễn | Kỳ đã chốt không đổi khi thêm mức mới; mỗi ngày hiệu lực chỉ có một mức |
| P1 | Đạt ở bản trình diễn | Test quyền; 27 màn với vai trò Sale không lộ tên người khác. Phía máy chủ đạt trên PGlite: Sale chỉ đọc và sửa khách của mình, QLKD theo nhóm, đại lý bị từ chối |
| U1 | Đạt trên Chromium | 390, 768, 1280, 1440px không tràn; tương phản màn mới đạt ở hai nền; Enter, Tab, Esc đúng; không lỗi console. Chưa thử Safari, Firefox, trình đọc màn hình |
| X1 | Đạt | Nhánh đợt 2: 253/253 test, tệp test của đợt 1 không sửa. Bản gộp với `feature/gd0-dung-thu`: 331/331; test cũ chỉ đổi ở chỗ quyết định đổi luật, có ghi mã Q. `web-database.test.ts` (N6) chuyển phần dựng PGlite sang `fixtures/pglite.ts`, bài kiểm tra giữ nguyên. `preview:static` hai lần giống hệt |

## Giả định

- `consent` mỗi sự kiện một mục đích; mục đích thêm gửi bằng `consent.changed`.
- `topic`, `building_type`, `door_interest` nhận chuỗi mã tối đa 80 ký tự vì chưa có danh sách của web.
- Yêu cầu mang header `Origin` bị từ chối 401; sai `Content-Type` trả 400; không phải POST trả 405.
- Gợi ý bước cơ hội: giai đoạn 09–11, done, failed không gợi ý. Lệch tính từ lần đổi sau cùng của một trong hai bên.
- Trùng tên công trình: cùng tỉnh và trùng từ 70% trở lên sau khi bỏ dấu.
- File nhập: cột `ma_khach,ten,dien_thoai,email,tinh,nguon`, tùy chọn `dong_y_muc_dich,dong_y_luc,dong_y_nguon`, phân cách dấu phẩy. Mã lặp trong file thì từ chối mọi dòng mang mã đó. **Cần đối chiếu với file khách thật.**
- File đối chiếu: cột `ma_ho_so,phien_ban,trang_thai,gia_tri,thoi_diem`, mỗi lần một nguồn.
- Hạng: cửa sổ 12 tháng tính theo ngày lịch; "xuống hạng trong 90 ngày" chỉ xét đơn đã có.
- Với mức 1, 3, 6 tỷ, 11 đại lý mẫu đều Chưa xếp hạng khi xét riêng từng thương hiệu (trước khi áp Q37 có 6 đại lý đạt Bạc). Giữ nguyên đơn và mức; hạng Vàng, Bạch kim kiểm bằng dữ liệu riêng trong test.
- Đơn mẫu chưa có đơn nào thiếu hàng, nên cột Đang giữ trên lô là 0. Phép giữ hàng kiểm bằng test.
- Báo cáo Nguồn khách hiện 0 đơn: khách web mẫu từ tháng 9, còn đơn mẫu có gắn cơ hội đều trước tháng 5. Không ghép ngược thời gian. Tạo đơn từ cơ hội của khách web thì báo cáo có số.
- Đơn được tính cho khách đầu tiên khi cùng cơ hội, hoặc khi khách hàng được tạo từ khách web đó và chưa từng mua.
- Giao diện dùng chữ "mức giả định" thay cho "mức demo" vì AGENTS.md không cho hiện chữ "demo".
- Hai mục cùng thời điểm thì rút đồng ý được ưu tiên. Ghi tay luôn xếp sau mục trước đó.

- N6: rút hoặc cấp đồng ý cho phiếu, đại lý chưa có trong CRM vẫn được lưu và chờ đối chiếu (bản trình diễn báo Lỗi). Lý do: không được làm mất một lần rút đồng ý tới sớm.
- N6: giờ trong `consent.at` ở tương lai được kéo về giờ máy chủ, để đồng hồ web chạy nhanh không thắng lần rút sau.
- N6: gắn một tài khoản web với đại lý thì mọi hồ sơ của tài khoản đó, cùng nguồn, ra khỏi hàng chờ.
- N6: khách trùng ngoài phạm vi của người xem chỉ báo là có, không hiện tên hay mã.
- N6: khách và cơ hội tạo từ web là `crm.records` sẵn có, thêm thông tin liên hệ ở `crm.customer_profiles`. Màn live chưa có danh sách khách và cơ hội, vì bản live của đợt trước chưa có.
- N6: hạn phản hồi dùng giờ làm việc mặc định trong `lib/web/rules.ts`; chưa có màn chỉnh cho từng tenant.
- N6: gắn hồ sơ với cơ hội (`dossier.deal`) mới có ở API, chưa có nút trên màn live.
- N7: chỉ Giám đốc nhập được khách. Khách không khớp người phụ trách thì chỉ Giám đốc thấy.
- N7: khách đã có mã thì file không ghi đè thông tin, chỉ báo khớp.
- N7: hạn xử lý yêu cầu xóa trên máy chủ là 20 ngày theo Nghị định 356/2025/NĐ-CP, Điều 5 khoản 4. Bản trình diễn vẫn để 30 ngày vì `web-intake.test.ts` khóa số này. **Cần chủ dự án quyết định có đổi bản trình diễn về 20 ngày không.**
- N7: CRM chưa nối đơn hàng, công nợ kế toán với hồ sơ khách. Khách hàng không bao giờ vào danh sách đến hạn; khi khách yêu cầu xóa, người duyệt phải xác nhận đã xem đơn và công nợ.
- N7: "lần liên hệ cuối" là lần muộn nhất trong: nhận phiếu, nhân viên đổi trạng thái liên hệ, khách trả lời đồng ý.
- N7: giữ lại mã khách, tỉnh, lịch sử đồng ý và nhật ký kiểm toán sau khi xóa.
- N8: ở bản trình diễn, lời rút đồng ý lan sang mọi hồ sơ của cùng người; lời đồng ý mới chỉ tính ở nơi đã cho. Phía máy chủ, lần trả lời sau cùng ở bất kỳ nơi nào của người đó quyết định.
- N8: gắn khách tiềm năng vào khách có sẵn thì phiếu và việc đang mở chuyển sang người phụ trách của khách đó.
- N8: lô tạo từ yêu cầu mua phải đủ số lượng từng mặt hàng của yêu cầu, vì nhập đủ lô là yêu cầu tự chuyển Đã nhận.
- N8: khách tiềm năng đã thành khách hàng thì xóa dữ liệu qua hồ sơ khách.
- N8: "Bản vẽ tạo việc cho kỹ thuật" giao cho Sale phụ trách, vì đợt 1 chưa có vai trò kỹ thuật.
- N8: Sale sửa số điện thoại của khách mình giữ có thể biết một số đã có trong CRM hay chưa, không thấy tên hay mã. Để vậy vì nếu giấu thì Sale tạo khách trùng; mỗi lần sửa nằm trong nhật ký.
- N8: từ chối yêu cầu đại lý được tính là đã trả lời phiếu gốc.

## Khác với QUYET-DINH.md, cần chủ dự án chốt

Bản trình diễn làm theo đề bài đợt 2. Những chỗ dưới đây tài liệu quyết định nói khác hoặc còn mở; mã giữ nguyên, chưa tự đổi. Q04, Q37 và Q70 đã được áp dụng khi gộp với `feature/gd0-dung-thu` ngày 24/12/2026 nên không còn trong bảng.

| Mã | Tài liệu quyết định | Đang làm |
|---|---|---|
| Q32, Q33 | Chuyển chủ nhà cho đại lý gần nhất, có đồng ý chuyển thông tin | Chưa làm, đề bài đợt 2 không có |
| Q42 | Khách lâu không được chăm sóc thì QLKD chia lại | Chưa làm phần nhắc chia lại |
| C01 | Mức hạng của từng thương hiệu chưa chốt | Dùng mức giả định 1, 3, 6 tỷ |
| C08 | Chờ pháp chế duyệt thông báo dữ liệu cá nhân | Nội dung đồng ý và hạn xóa đang là giả định |
| C11 | Chưa chốt hạn xóa của bản mô phỏng | Máy chủ 20 ngày, bản trình diễn 30 ngày |

## Nhật ký

- 22/12/2026 · Phần logic và tài liệu làm trước 1B. lint, typecheck, 73/73 test, build đạt. preview:static cho đúng nội dung đã commit ở business.html và chat.html (cùng mã băm). Chưa chạy integration (không có thay đổi DB). Mã PHP chưa chạy thử vì máy không có PHP.
- 23/12/2026 · Gộp 1B (`0b73fc6`), làm N2–N5. lint, typecheck, 174/174 test (chạy theo ba nhóm), `next build`, preview:static đạt. Không có thay đổi DB nên không chạy lại integration.
- 23/12/2026 · Sửa chung cho mọi danh sách ở điện thoại: cột đầu từng bị bóp còn một chữ mỗi dòng, có từ đợt 1.
- 23/12/2026 · Gộp bản sửa mới của 1B (`74078dd`): bản in, popup trên điện thoại, danh sách nhân viên của Sale. Áp dụng cùng quy tắc cho hộp Cuộc gọi, Lịch hẹn, Nhiệm vụ. Chạy lại lint, typecheck, 174/174 test, `next build`, preview:static hai lần: đạt.
- 23/12/2026 · N6: migration 010, đầu nhận, API, màn live. 194/194 test, trong đó 16 bài chạy trên PostgreSQL trong tiến trình (PGlite). Bấm thử màn live với API và migration thật, phần đăng nhập giả: giao việc, chuyển cơ hội, khách trùng, duyệt đại lý, gắn hồ sơ, xử lý lại; ba vai trò; không quyền, mất kết nối, đang tải; 390 và 1440px. **Chưa chạy `npm run integration`** vì máy không có PostgreSQL và Redis.
- 23/12/2026 · Chạy `npm run integration` với PostgreSQL 17.8 và Redis 7.4.11 thật, cụm thử riêng ở loopback, đã xóa sau khi chạy: 29/29. Lần đầu phát hiện mất kết nối giữa giao dịch gây `uncaughtException` ở đầu nhận, đã sửa trong `lib/web/store.ts`. Sao lưu và phục hồi CSDL có migration 010: `check-restore.ts` đạt, giữ chủ sở hữu thì quyền, policy, trigger như bản gốc.
- 23/12/2026 · Sửa `transaction()` ở `lib/crm/security.ts` (4 dòng, chủ dự án cho phép riêng việc này ngày 23/12/2026): mất kết nối DB giữa giao dịch chỉ trả lỗi cho người gọi, không còn `uncaughtException` làm dừng `worker:once`. Thêm `tests/db-disconnect.test.ts`, dùng `pg` thật với máy chủ TCP giả; bỏ phần sửa thì cả hai bài đều hỏng. 196/196 test. Cách sửa đã thử trên PostgreSQL 17.8 bằng bản sao; chưa chạy lại cả bộ integration sau khi sửa tệp thật.
- 23/12/2026 · N7: migration 011, bước ghi khi nhập khách, đối chiếu hồ sơ với CRM đang chạy, màn Dữ liệu cá nhân, danh sách đến hạn, xóa bằng ẩn danh. 216/216 test; lint, typecheck, `next build`, preview:static hai lần đạt. Thử làm hỏng 15 chốt chặn trên bản sao: test phát hiện cả 15. Test phát hiện yêu cầu xóa từng bị từ chối còn giữ lý do có tên khách, đã sửa. Bấm thử màn live với API và migration thật, đăng nhập giả: trọn luồng bằng vai Giám đốc, thử quyền với Quản lý, Sale và người chưa được cấp quyền; 390, 768, 1280, 1440px không tràn, xem cả nền tối. `web.integration.ts` và `check-restore.ts` đã thêm phần N7 nhưng **chưa chạy** vì máy không có PostgreSQL và Redis.
- 24/12/2026 · Chạy `npm run integration` với PostgreSQL 17.8 và Redis 7.4.11 thật, cụm thử riêng ở loopback, đã xóa sau khi chạy. Lần đầu 48/48. Rà lại hàm xóa thì thấy ba trường hợp báo đã xóa mà dữ liệu còn: phiếu đang chờ xóa vẫn chuyển được thành khách; phiếu mới gắn được vào khách đã xóa; phiếu đại lý đã thành khách nhưng yêu cầu xóa chỉ xóa phiếu. Viết test tái hiện, sửa bằng migration 012 và API, chạy lại 56/56. Test thường 218/218, lint, typecheck, `next build`, preview:static hai lần đạt. Thử bỏ từng chốt trên bản sao (kiểm tra phiếu, kiểm tra đại lý, đi theo khách, khóa chung của API): test phát hiện cả bốn. Sao lưu rồi khôi phục sang cụm thứ hai: 41 bảng khớp số dòng và nội dung, `check-restore.ts` đạt. Khôi phục giữ chủ hàm thì quyền giống nguồn; dùng `--no-owner` như script diễn tập thì hàm đặc quyền về tài khoản quản trị, đúng như cảnh báo ở GO_LIVE. Phần mã hóa và tải lên kho ngoài của `backup.sh` chưa chạy vì máy không có age và AWS.
- 24/12/2026 · N8. Rà lại từng tiêu chí bằng cách tìm chỗ hỏng. Lỗi ở quy tắc đều có bài test, đã chạy trên mã trước khi sửa để chắc test bắt được lỗi; lỗi chỉ ở màn hình thì bấm thử.
  - Bản trình diễn, 25 lỗi, `tests/web-review.test.ts` (21 bài): lời rút đồng ý chưa lan sang hồ sơ khác của cùng người; phiếu đang chờ xóa vẫn chuyển được thành khách; đại lý đổi người phụ trách hoặc gộp khách mà hồ sơ web không đi theo; duyệt đại lý mà phiếu gốc vẫn báo quá hạn; lô nhập thiếu hàng vẫn đóng yêu cầu mua; thông báo tháng và hàng gợi ý giữ hạng tính sai khi hạng tách theo thương hiệu.
  - Máy chủ, 15 lỗi, sửa 14, migration 013, `tests/repair-database.test.ts` (10 bài), 3 bài ở `web-contract.test.ts` và phần thêm ở `import-command.test.ts`, `web-suite.ts`, `privacy-suite.ts`: số yêu cầu đại lý trùng số phiếu làm mất một bên; chữ có ký tự hỏng làm web nhận 503 mãi; duyệt xóa mà sự kiện lỗi và tiêu đề cơ hội còn tên; người đã thành đại lý vẫn vào danh sách đến hạn xóa; sửa phiếu không sửa yêu cầu đi kèm; ô nhiều số điện thoại làm hỏng cả lần nhập; đối chiếu Drive báo thiếu nhầm khi thiếu quyền; địa chỉ Redis sai làm lộ chuỗi kết nối trong lỗi. Một điểm giữ nguyên và ghi ở Giả định.
  - Kết quả sau khi sửa: `npm test` 253/253, lint, typecheck, build đạt; `preview:static` chạy hai lần ra cùng một nội dung. Bấm lại màn live trên PGlite với đăng nhập giả lập ở 390 và 1280px: duyệt đại lý, chuyển người phụ trách có lý do, sửa và ghi đồng ý cho yêu cầu đại lý, chọn đại lý cho hồ sơ web.
  - Chạy lại `npm run integration` sau N8 với PostgreSQL 17.8 và Redis 7.4.11 thật, cụm thử ở loopback, đã xóa sau khi chạy: 67/67, gồm 10 bài của migration 013 và 5 bài hai việc chồng lên nhau. Bộ test không để lại DB hay login nào. Sao lưu rồi khôi phục một DB có đủ 13 migration: hàm, bảng, ràng buộc, chỉ mục, trigger, policy, chủ sở hữu và quyền giống hệt bản gốc. Phần mã hóa và tải lên của `backup.sh` chưa thử.
- 24/12/2026 · Gộp N8 với `feature/gd0-dung-thu` (`edf3bc9`). Kiểm lại trên bản gộp: `npm test` 331/331, lint, typecheck, build đạt, `preview:static` hai lần giống hệt. Bấm thử hạng theo thương hiệu, lô nhập từ YM-003, thông báo tháng; chạy lệnh bàn giao đại lý (hồ sơ web, liên hệ đi theo người mới) và hạn phản hồi của phiếu gửi chiều thứ Bảy (08:30 thứ Hai). Chạy lại toàn bộ `tests/*.integration.ts` trên bản gộp (`78c807b`) với PostgreSQL 17.8 và Redis 7.4.11 thật, chia hai cụm thử chạy cùng lúc, đã xóa sau khi chạy: 67/67, không để lại DB hay login nào.
- 24/12/2026 · Kiểm nốt mục còn thiếu. Thêm bài Q70 vào `web-suite.ts`: phiếu gửi chiều thứ Bảy và Chủ nhật có hạn 08:30 thứ Hai, chạy qua đầu nhận và PostgreSQL trong tiến trình (PGlite); chưa chạy lại trên PostgreSQL thật. Đọc lại mã PHP mẫu, sửa ba chỗ mất dữ liệu mà không báo (thiếu `revision` hoặc cổng chưa lưu xong, nội dung không đóng gói được, không đặt được lịch gửi). Rà tên gọi, nhãn, thứ bậc tiêu đề, id trùng trên 10 màn và các hộp mở từ đó ở 1280 và 390px: không lỗi; đây là rà bằng mã, chưa phải thử bằng trình đọc màn hình. Sửa nhãn dính vào ô chọn ở form lô nhập và form nhận đại lý. Còn lại: ô chọn trong menu Cột và Thẻ (phần chung của đợt 1) chỉ cao 19px trên điện thoại. 332/332 test, lint, typecheck, build đạt.
- 24/12/2026 · Chạy thử mã PHP mẫu bằng PHP 8.3.38 (chủ dự án cho phép tải), WordPress giả lập, gửi vào mã đầu nhận với đủ 13 migration trên PGlite: 21/21 tình huống đạt, không có cảnh báo PHP. Gồm chữ ký theo vectơ trong tài liệu, chữ Việt và emoji, thứ tự phiên bản, CRM sập, mất câu trả lời sau khi đã lưu, 400, 401, 429, hàng chờ mã hóa, quá 24 giờ, tắt plugin, log không có dữ liệu cá nhân. Bản cũ hỏng đúng ba tình huống vừa sửa; bốn bản cố ý làm hỏng đều bị bắt. Chưa chạy trên WordPress thật, chưa thử PHP bản khác.
