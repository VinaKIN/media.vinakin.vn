# Thử hồ sơ Nhân sự trên Windows · C5

## Mở đúng bản

Chỉ thử với CV giả định. Chưa phát hành và chưa dùng cho nhân viên thật.

- Muốn nhận dạng chữ từ ảnh, mở `scripts/people-lab.cmd` trong thư mục dự án đã có Node và các gói của dự án. Trang tự mở ở Thêm nhân viên. Nếu trình duyệt chưa mở, dùng địa chỉ 127.0.0.1 hiện trong cửa sổ lệnh. Giữ cửa sổ này trong khi kiểm tra, kết thúc bằng Ctrl+C.
- Có thể chạy `node --import tsx scripts/people-lab.ts` ở gốc dự án để chỉ in địa chỉ. Mỗi phiên chọn một cổng trống. Dữ liệu trong trình duyệt tách theo địa chỉ và cổng. Không dùng bản này làm nơi lưu lâu dài. Phiên mới có thể không thấy bản thử trước đó.
- Mở `people.html` từ ổ đĩa để dùng các chức năng cũ và trợ lý văn bản. Trang tĩnh không tự gọi một máy chủ khác. Khi nhấn Trình bày, hệ thống mở riêng bộ 248 hồ sơ, chưa so với sổ Chấm công và Bảng lương.

## Thử trên giao diện

| Màn hình | Cách thử | Điều cần thấy |
| --- | --- | --- |
| Thêm nhân viên → Trợ lý nhập hồ sơ từ CV | Dán từng dòng có nhãn, ví dụ “Họ tên · Minh An”, “Điện thoại · 0900000101” và “Phone · 0900000102” | Hai số khác nhau là hai phương án, chỉ chọn một. Hai cách viết cùng số được gộp. Ô đã điền giữ nguyên. |
| Trợ lý trong phiên OCR | Dùng PNG, JPG hoặc PDF rõ chữ, tối đa 10 MB mỗi tệp, 3 trang PDF. Đổi thử đuôi tệp văn bản thành PNG | Chỉ nhận nội dung phù hợp. Hiện ngôn ngữ, số trang và các gợi ý theo dòng. Tệp không đọc được không có gợi ý cũ. |
| Nhập CV | Bấm Điền các mục đã chọn, kiểm tra dấu, ngày, điện thoại, email rồi mới lưu | Đề xuất không tự tạo nhân viên, không ghi đè ô cũ, không tự duyệt hồ sơ. |
| Đấu nối | Quay về sổ ban đầu, mở Chấm công và Bảng lương trên cùng địa chỉ để có sổ thử rồi trở lại Nhân sự. Chọn Xem kết quả đối chiếu | So theo mã riêng hoặc mã nhân viên, chỉ lấy mã và trạng thái làm việc từ Bảng lương. Hồ sơ cần kiểm tra xếp trước. Dữ liệu trống báo Chưa có sổ. |
| Đấu nối → chọn một nhân viên | Mở việc Workflow, tài sản bàn giao, mã liên kết và thử mất phản hồi | Đến đúng người. Biên nhận ở giao diện là dữ liệu thử. Thực hiện đối chiếu trước khi cho phép xử lý tiếp. |

Trợ lý phân loại nhãn theo các cặp ký tự, dùng từ tương đương tiếng Anh và tiếng Việt, kết hợp định dạng, dòng kế tiếp và kiểm tra giá trị. Đây là gợi ý cục bộ, không chấm điểm người ứng tuyển. Tệp văn bản hỗ trợ TXT, DOCX, CSV, XLSX theo cặp nhãn và giá trị. Giới hạn phân tích 16.000 ký tự, tối đa 40 phương án. Chỉ các trường có trong danh sách cho phép mới được đề xuất. Loại trừ nhãn nhạy cảm theo quy tắc có thể bỏ sót, đặc biệt khi nhận dạng sai hoặc CV có nhiều cột. Không nhập tài liệu thật.

## Phạm vi kỹ thuật

- Bộ đọc chữ dùng Windows OCR có sẵn, ưu tiên tiếng Việt rồi đến tiếng Anh. Môi trường kiểm tra có en-US. Hãy kiểm tra lại các dấu, đặc biệt ở tên riêng. Không tự cài thêm gói ngôn ngữ. Cần .NET Framework 64 bit với trình biên dịch C# và WinMetadata. Bộ đọc xử lý từng tệp trong tiến trình riêng, nhận byte qua đầu vào chuẩn, không nhận đường dẫn tùy ý. Ảnh tối đa 12 triệu điểm ảnh và còn phụ thuộc giới hạn chiều dài của Windows OCR. Mỗi trang PDF được kết xuất trước khi nhận dạng.
- `POST /recognize` chỉ có trong công cụ thử 127.0.0.1. Kiểm địa chỉ máy, nguồn yêu cầu, mã phiên tạm, loại tệp, dung lượng và nội dung. Không nhận đường dẫn, chỉ nhận byte. Tối đa một lượt đang chạy, giới hạn 30 giây cho tiến trình nhận dạng. Chỉ trả các gợi ý, ngôn ngữ và số trang. Không ghi văn bản OCR hoặc tệp CV vào nhật ký. Khi người dùng chủ động lưu, hồ sơ thử vẫn ở bộ nhớ trình duyệt. Công cụ này không xác thực người dùng thật và chưa có bộ quét mã độc vận hành.
- Lệnh nội bộ `relayPeople` xử lý bảy đích theo cấu hình máy chủ. Tắt khi thiếu cấu hình. Cần phiên máy chủ, quyền đúng đích, hàng chờ trùng tổ chức, đúng mã và phiên bản sổ. Ghi ý định gửi cùng nhật ký trước khi liên lạc, không giữ khóa trong lúc chờ phản hồi. Gói đối chiếu chỉ có tổ chức, đích, mã sự kiện, tham chiếu và mã người bên đích. Mã liên kết được chụp lúc tạo yêu cầu. Đích phải xử lý một lần theo tham chiếu. Sau mất phản hồi chỉ dùng `check` với phiên bản mới nhất. Chỉ chấp nhận biên nhận khớp đủ thuộc tính. Không chuyển tài liệu, thông tin liên hệ, quyết định hoặc tiền lương.
- Kho thông tin riêng yêu cầu phiên phù hợp, đúng mục đích, kiểm tra lại quyền sau khi lấy khóa. Kho vận hành từ chối chủ bảng, tài khoản vượt quyền, thiếu kiểm soát theo dòng hoặc quyền sửa, xóa lịch sử. Tên kho thử theo mã tổ chức chỉ dùng được khi kết nối khớp PostgreSQL thử nội bộ. Xem và xác minh tệp kiểm tra lại nội dung với bản ghi ban đầu.
- Không có thay đổi cấu trúc cơ sở dữ liệu vận hành. Chưa có dịch vụ ký nhận thật. Các bài tích hợp dùng PostgreSQL, Redis riêng và hàm nhận giả định, chưa kiểm tra với máy chủ ngoài. Chưa có công cụ gửi CV lên AI trực tuyến. Quyền của ứng dụng xem thử không thay thế xác thực máy chủ.

## Trước khi mở thật

Đối chiếu quyền và phiên VinaKIN ID, chứng minh cô lập tổ chức bằng tài khoản vận hành, kiểm tra máy quét tệp, sao lưu, phục hồi, khóa, hạn lưu và xóa dữ liệu theo phê duyệt. Kết nối từng đích thử, kiểm tra quyền tại cả hai đầu và kiểm tra mất biên nhận. Chỉ bật dịch vụ thật sau khi chủ dự án duyệt từng kết nối. Khi hợp nhất với bản mới phải xuất lại trang tĩnh để tránh ghi đè thay đổi của các ứng dụng khác.

## Tài liệu kỹ thuật đối chiếu ngày 30/12/2026

- [Microsoft Windows OCR](https://learn.microsoft.com/en-us/uwp/api/windows.media.ocr.ocrengine?view=winrt-26100)
- [Microsoft Windows PDF](https://learn.microsoft.com/en-us/uwp/api/windows.data.pdf.pdfdocument?view=winrt-26100)
- [PostgreSQL 17 và chính sách theo dòng](https://www.postgresql.org/docs/17/ddl-rowsecurity.html)
- [OWASP kiểm tra tệp tải lên](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
