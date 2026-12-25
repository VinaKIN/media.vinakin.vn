# Quyền theo vai trò và việc chờ duyệt

**Trạng thái: đã có mã ở máy chủ, chạy cùng phần [đăng nhập](DANG-NHAP.md), mặc định tắt.** Bản mô phỏng công khai không đổi.

Máy chủ hiện mới giữ phần khung của hồ sơ. Tiền, tồn kho, công nợ chưa có bảng, nên quyền trên các phần đó chưa có gì để chạy.

## Ai làm được gì

| | Giám đốc | QLKD | Sale | Kế toán | Kho |
|---|---|---|---|---|---|
| Khách, liên hệ | Xem công ty | Xem, sửa của đội | Xem, sửa của mình | Xem công ty | – |
| Cơ hội, hoạt động | Xem công ty | Xem, sửa của đội | Xem, sửa của mình | – | – |
| Báo giá, đơn | Xem công ty, duyệt | Lập, sửa, duyệt của đội | Lập, sửa của mình | Xem công ty | – |
| Hàng hóa, loại hàng | Xem | Xem, sửa | Xem | Xem | Xem |
| Bảng giá bán | Xem, duyệt | Xem, soạn | Xem | Xem | – |
| Báo cáo | Công ty | Đội | Của mình | Công ty | – |
| Xuất danh sách | Được | Được, của đội | Không | Được | Không |

- Mỗi lúc dùng một vai trò. Người có hai vai trò đổi ở trang Tài khoản; nút đổi hiện số việc đang chờ bên kia.
- Giá vốn: chỉ Giám đốc và Kế toán.
- Mỗi lần xuất danh sách có nhật ký ở `sys.exports`.
- Quản trị không có quyền nào ở bảng trên. Đại lý không có tài khoản đăng nhập.
- Chat dự án, khách từ web và đi tuyến có quyền riêng, chưa nằm trong bảng này. Người vận hành cấp khi mở từng phần.

## Duyệt

- Không ai duyệt việc mình lập hoặc mình gửi. Hai bước của một phiếu là hai người khác nhau.
- Báo giá, đơn do Sale gửi: QLKD của đội, rồi Giám đốc. Do QLKD gửi: Giám đốc. Bỏ bớt bước theo mức chiết khấu sẽ có khi máy chủ lưu tiền.
- Sửa hồ sơ thì phiếu cũ hết hiệu lực.
- Trả lại phải ghi lý do.

**Quá 24 giờ** không ai quyết thì việc của QLKD và Kế toán lên Giám đốc. Giờ dừng đếm từ 12 giờ trưa thứ Bảy đến 8 giờ sáng thứ Hai và ngày lễ. Còn 4 giờ thì màn hình báo sắp hết hạn. Việc của Giám đốc không tự duyệt và không chuyển cho ai. Khi Giám đốc quyết thay bước QLKD của một báo giá, đó cũng là quyết định của Giám đốc, không phải bấm lần hai. Người vừa là QLKD vừa là Giám đốc duy nhất không duyệt được ở vai trò QLKD, vì bước sau sẽ không còn ai; người đó chờ phiếu quá hạn rồi duyệt một lần ở vai trò Giám đốc, hoặc nhờ QLKD khác.

**Ủy quyền** có người nhận, loại việc, ngày bắt đầu, ngày hết và lý do. QLKD giao cho QLKD khác hoặc Giám đốc; Kế toán giao cho Kế toán khác hoặc Giám đốc; Giám đốc giao cho một người đích danh và phải nhập mã 6 số. Người nhận không xem thêm dữ liệu, không giao tiếp, không duyệt việc của mình. Trong lúc có người được ủy quyền thì việc không chuyển cấp. Người đang được ủy quyền được bảo vệ như vai trò cao: đổi email hoặc gỡ Google của họ phải chờ Giám đốc. Khóa tài khoản hoặc bỏ vai trò, ở bên giao hay bên nhận, thì ủy quyền tắt và không tự sống lại. Việc cấp vai trò không ủy quyền được.

## Khi không còn Giám đốc nào

Phiếu cấp Giám đốc mới sẽ đứng yên, kể cả khi Quản trị đã khóa Giám đốc cũ. Người vận hành tự mở ngay trên máy chủ cơ sở dữ liệu, bằng role migration, sau khi có xác nhận của chủ công ty:

```sql
select id,title,created from sys.approvals where kind='people' and status='open';
select sys.owner_approve('MÃ-PHIẾU');
```

Lệnh từ chối nếu còn một Giám đốc đang dùng được. Nhật ký ghi `owner_approve`.

## Cho người viết mã

- Bảng quyền nằm ở hàm `sys.role_rights()` trong migration 016. Đổi quyền là một migration mới, có quyết định đi kèm. `tests/fixtures/rights-suite.ts` giữ một bản viết tay để so.
- `crm.grants` của người dùng web sinh từ vai trò, đừng sửa tay các tài nguyên có trong bảng.
- Mỗi lần lưu lại một người, quyền trong bảng được ghi lại từ đầu. Quyền nhập khách (`customer:import`, `customer:create`) cấp tay cho Giám đốc cũng mất theo, nên cấp ngay trước khi nhập.
- Người tạo từ lúc mới có migration 015 chưa có quyền; mở từng người và lưu lại một lần.
- Phiếu mới gọi `sys.open_approval(...)` từ hàm của chủ dữ liệu; quyết định đi qua `sys.settle(...)`. Loại phiếu mới phải thêm vào hai ràng buộc `kind` và `kinds`.
- Khóa theo thứ tự: hồ sơ hoặc `sys.people` trước, phiếu sau.
- Migration 016 dừng nếu còn báo giá, đơn đang chờ duyệt theo cách cũ.
