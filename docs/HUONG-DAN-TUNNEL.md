# Mở bản dùng thử cho nhân viên qua Cloudflare Tunnel

Người làm: Huy. Đối chiếu tài liệu Cloudflare ngày 24/12/2026; tên menu có thể đổi, khi lệch thì theo liên kết ở cuối. Phần Cloudflare chưa ai làm thử trên tài khoản thật.

**Chỉ dữ liệu giả.** Bản này cho người dùng tự chọn vai trò, không dùng để làm việc thật.

## Trước khi bắt đầu

- **Tên miền riêng cho bản thử.** Access miễn phí cần miền dùng máy chủ tên của Cloudflare. Nối kiểu CNAME (giữ DNS chỗ cũ) chỉ có từ gói Business.
- **Không chuyển `vinakin.vn` chỉ để thử.** Nếu bắt buộc chuyển, phải chép đủ mọi bản ghi, nhất là MX, SPF, DKIM của Google, rồi mới đổi máy chủ tên. Sai là mất email.
- Gói miễn phí: tối đa 50 người.
- Máy chạy thử bật trong giờ dùng. Không mở cổng nào trên router.

Dưới đây dùng `thu.ten-mien.vn` làm ví dụ.

## 1. Chạy bản thử trên máy

Trong thư mục mã nguồn:

```powershell
npm run build
```

Tạo tệp `.trial\chay.cmd` (sửa hai dòng đầu cho đúng):

```bat
@echo off
cd /d "D:\duong-dan\vinakin-crm"
set "TRIAL_ORIGIN=https://thu.ten-mien.vn"
:lai
call npm run trial
timeout /t 10 /nobreak
goto lai
```

Bấm đúp để chạy. Cửa sổ phải hiện `Mở qua Tunnel: https://thu.ten-mien.vn/crm/workspace`. Khi có `TRIAL_ORIGIN`, bản thử chỉ nghe ở `127.0.0.1:3183`; máy khác trong Wi-Fi không vào thẳng được.

Ngưỡng duyệt thật đặt trong `.trial\chinh-sach.json`, xem `docs/TIEN-DO-GD0.md`. Thư mục `.trial` không được đưa lên GitHub.

## 2. Bật đăng nhập trước, mở địa chỉ sau

Cloudflare khuyên tạo Access trước. Mở địa chỉ khi chưa có Access thì ai có liên kết cũng vào được.

1. **Cách đăng nhập.** Zero Trust > Integrations > Identity providers > Add new identity provider.
   - **Google**: đủ cho bản thử. Trong Google Cloud, mục APIs & Services > Credentials, tạo OAuth client loại Web application:
     - Origin: `https://<tên-nhóm>.cloudflareaccess.com`
     - Redirect URI: `https://<tên-nhóm>.cloudflareaccess.com/cdn-cgi/access/callback`
     - Dán Client ID và Client secret vào Cloudflare. Không gửi hai mã này qua chat hay email.
     - Cách này nhận mọi tài khoản Google, nên bước 3 bắt buộc phải giới hạn email.
   - **Google Workspace**: chọn khi muốn phân quyền theo nhóm của công ty. Cần quản trị viên Workspace.
   - **One-time PIN**: dự phòng cho người không có tài khoản Google. Mã gửi qua email, hết hạn sau 10 phút.
2. **Ứng dụng.** Zero Trust > Access controls > Applications > Create new application > Self-hosted and private > Add public hostname. Chọn miền, điền `thu`.
3. **Ai được vào.** Thêm chính sách: Action **Allow**, Include, chọn **Emails**, điền từng email được mời. Không dùng "Emails ending in" nếu chưa muốn mở cho cả công ty.
4. **Thời hạn đăng nhập.** Mặc định 24 giờ. Nên giữ.

## 3. Tạo Tunnel

1. Networking > Tunnels > Create a tunnel, đặt tên, chọn Windows.
2. Mở Command Prompt bằng quyền quản trị, dán đúng lệnh trang đó đưa ra. Lệnh có mã bí mật, không chụp hay gửi cho ai. `cloudflared` sẽ chạy như dịch vụ của Windows.
3. Chờ trạng thái đã kết nối, bấm Continue.
4. Vào Tunnel vừa tạo > Routes > Add route > Published application:
   - Subdomain `thu`, chọn đúng miền.
   - Service URL: `http://127.0.0.1:3183`
   - Additional application settings: bật **Protect with Access**, để Tunnel tự kiểm chữ ký đăng nhập.
   - **Để trống HTTP Host Header.** Bản thử cần thấy đúng tên miền; điền vào thì sẽ báo lỗi 403 khi lưu.

## 4. Kiểm trước khi gửi cho nhân viên

| Thử                                          | Phải thấy                            |
| -------------------------------------------- | ------------------------------------ |
| Mở bằng điện thoại 4G, email trong danh sách | Trang đăng nhập, rồi Bàn làm việc    |
| Email ngoài danh sách                        | Bị từ chối                           |
| Cửa sổ ẩn danh, chưa đăng nhập               | Trang đăng nhập, không thấy số liệu  |
| Sửa một khách trên điện thoại                | Máy tính thấy sau khoảng 2 giây      |
| Bấm **Gửi góp ý**                            | Có dòng mới trong `.trial\gop-y.txt` |

Thấy "Chưa bật đăng nhập Cloudflare Access cho địa chỉ này" là bước 2 chưa xong. Đừng gửi liên kết cho ai.

## 5. Để máy chạy cả ngày

- **Không ngủ:** Settings > System > Power, đặt Sleep khi cắm điện là Never. Máy xách tay thì cắm sạc và không gập máy.
- **Tự chạy khi bật máy:** bấm Win + R, gõ `shell:startup`, đặt lối tắt của `.trial\chay.cmd` vào đó. Chỉ chạy sau khi đăng nhập Windows. `cloudflared` tự chạy vì là dịch vụ.
- `cloudflared` trên Windows không tự cập nhật; mỗi tháng tải bản mới một lần.

## 6. Khi có việc

| Việc                         | Cách làm                                                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Đọc góp ý                    | Mở `.trial\gop-y.txt` bằng Notepad                                                                                                                      |
| Làm lại từ dữ liệu mẫu       | Đóng cửa sổ đang chạy, gõ `npm run trial -- --moi`, chờ hiện địa chỉ, bấm Ctrl + C, rồi chạy lại `chay.cmd`. Dữ liệu cũ giữ ở `.trial\data-cu-….json`   |
| Báo "Tệp dữ liệu thử bị lỗi" | Đóng cửa sổ, đổi tên `data.json` thành `data-hong.json`, chép `data.json.bak` thành `data.json`. Bản `.bak` là của lần mở trước, thay đổi sau đó sẽ mất |
| Báo "Máy khác vừa sửa trước" | Bình thường. Hai người lưu cùng lúc; người sau xem lại rồi lưu lại                                                                                      |
| Cập nhật bản mới             | Đóng cửa sổ, `npm run build`, chạy lại `chay.cmd`                                                                                                       |

## 7. Ngắt

- **Ngắt ngay:** đóng cửa sổ `chay.cmd`. Địa chỉ báo lỗi, không ai xem được gì.
- **Dừng Tunnel:** mở PowerShell bằng quyền quản trị:

```powershell
sc.exe stop cloudflared
```

- **Cho một người ra:** xóa email khỏi chính sách, rồi Zero Trust > Team & Resources > Users > chọn người đó > Action > Revoke. Chỉ xóa email thì phiên cũ còn dùng được tới khi hết hạn.
- **Cho mọi người ra:** Access controls > Applications > Edit > Revoke existing tokens.
- **Hết đợt thử:** xóa route và Tunnel trong trang quản trị, xóa lối tắt ở `shell:startup`. Giữ ứng dụng Access tới khi route đã xóa xong.

## Nguồn

- [Tạo Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/) · [Tham số route](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/origin-parameters/) · [Dịch vụ Windows](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/as-a-service/windows/)
- [Ứng dụng Access](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) · [Chính sách](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/) · [Phiên và thu hồi](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/)
- [Google](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/google/) · [Google Workspace](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/google-workspace/) · [One-time PIN](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/)
- [Nối DNS kiểu CNAME](https://developers.cloudflare.com/dns/zone-setups/partial-setup/) · [Giá](https://www.cloudflare.com/plans/zero-trust-services/)
