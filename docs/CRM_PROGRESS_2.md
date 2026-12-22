# CRM đợt 2 · tiến độ

Nhánh `feature/crm-web-dealer`, worktree `vk-crm-web-dealer`, tách từ M8 (`c108b6c`). Không push, không deploy.

Đợt 1B chưa xong khi bắt đầu. Chủ dự án cho làm trước phần không đụng mã của đợt 1B (22/12/2026). Khi 1B xong P7: gộp nhánh 1B vào nhánh này, chạy lại toàn bộ kiểm tra, rồi mới làm màn hình.

## Đã có (logic thuần, chưa có giao diện)

- `lib/web/`: hợp đồng Zod, chữ ký, đầu nhận (chưa có route), quy tắc khách/hồ sơ, hạng đại lý, hàng đang về, cảnh báo công trình trùng, CSV, kế hoạch nhập khách, đối chiếu.
- `scripts/import-customers.ts` (chỉ chạy thử), `scripts/reconcile-dossiers.ts`.
- Tài liệu API, bàn giao web, go-live, mã mẫu Node và PHP.

## Còn chờ

- Chờ 1B: N2 (dữ liệu giả, tab Tiềm năng), N3–N5 (màn hình, nối với đơn, yêu cầu mua, trả hàng), README, CRM_TAGS.md, CLAUDE.md.
- Chờ ngoại lệ trong AGENTS.md và PostgreSQL/Redis thử: N6 (migration 010, role crm_intake, API, màn live), bước ghi của N7.

## Tiêu chí nghiệm thu

Đánh dấu khi đạt đủ. "Một phần" nghĩa là mới kiểm ở logic thuần.

- [x] W1 Vectơ chữ ký đúng; sai khóa, sửa 1 byte, quá 300 giây bị từ chối; hai khóa khi đổi khóa.
- [ ] W2 Một phần: 10 lần đồng thời với kho trong bộ nhớ; 409 đúng. Chưa kiểm trên PostgreSQL.
- [ ] W3 Một phần: revision và lỗi kho ở logic. Chưa kiểm DB lỗi giữa chừng.
- [ ] W4 Chưa làm (crm_intake, RLS).
- [ ] W5 Một phần: đầu nhận và công cụ nhập không in dữ liệu. Chưa rà phía DB, API.
- [ ] W6 Một phần: thiếu cấu hình trả 503 ở logic. Chưa có route.
- [ ] W7 Một phần: nguồn theo khóa, tên miền, trường lạ. Hai web trùng dossier_code và hàng chờ cần DB.
- [ ] C1 Một phần: quy tắc đồng ý và thông báo. Chưa có lưu lịch sử.
- [ ] C2 Một phần: đọc 3.183 dòng, giữ mã, chạy lại. Chưa ghi giao dịch.
- [ ] L1 Một phần: thời hạn đúng. Chuyển cơ hội chờ 1B.
- [ ] L2 Chưa kiểm.
- [ ] H1 Một phần: số đúng ở logic.
- [ ] H2 Một phần: số đúng ở logic.
- [ ] R1 Một phần: số đúng ở logic.
- [ ] R2 Một phần: ngưỡng, ân hạn, lịch sử mức. Chưa có kỳ đã chốt được lưu.
- [ ] P1 Một phần: cảnh báo không lộ thông tin. Quyền URL chờ màn hình.
- [ ] U1 Chưa có màn hình.
- [ ] X1 Xem nhật ký.

## Giả định

- `consent` mỗi sự kiện một mục đích; mục đích thêm gửi bằng `consent.changed`.
- `topic`, `building_type`, `door_interest` nhận chuỗi mã tối đa 80 ký tự vì chưa có danh sách của web.
- Yêu cầu mang header `Origin` bị từ chối 401; sai `Content-Type` trả 400; không phải POST trả 405.
- Gợi ý bước cơ hội: giai đoạn 09–11, done, failed không gợi ý. Lệch tính từ lần đổi sau cùng của một trong hai bên.
- Trùng tên công trình: cùng tỉnh và trùng từ 70% trở lên sau khi bỏ dấu.
- File nhập: cột `ma_khach,ten,dien_thoai,email,tinh,nguon`, tùy chọn `dong_y_muc_dich,dong_y_luc,dong_y_nguon`, phân cách dấu phẩy. Mã lặp trong file thì từ chối mọi dòng mang mã đó. **Cần đối chiếu với file khách thật.**
- File đối chiếu: cột `ma_ho_so,phien_ban,trang_thai,gia_tri,thoi_diem`, mỗi lần một nguồn.
- Hạng: cửa sổ 12 tháng tính theo ngày lịch; "xuống hạng trong 90 ngày" chỉ xét đơn đã có.

## Nhật ký

- 22/12/2026 · Phần logic và tài liệu làm trước 1B. lint, typecheck, 73/73 test, build đạt. preview:static cho đúng nội dung đã commit ở business.html và chat.html (cùng mã băm). Chưa chạy integration (không có thay đổi DB). Mã PHP chưa chạy thử vì máy không có PHP.
