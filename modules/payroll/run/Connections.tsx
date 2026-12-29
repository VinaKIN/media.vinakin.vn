import { useState } from "react";
import { ArrowUpRight, HelpCircle } from "lucide-react";
import { fold } from "../logic/catalog";
import type { Desk } from "./ledger";

const options = [
  [
    "Nhân sự",
    "Thông tin nhân sự",
    "Hồ sơ tính lương",
    "Khai báo lương cơ bản, vị trí, bậc, bảo hiểm và người phụ thuộc trước khi tạo kỳ.",
  ],
  [
    "Nhân sự",
    "Chấm công",
    "Ngày công",
    "Nhân sự tải mẫu, dán dữ liệu rồi chốt công. Kế toán chỉ mở lại khi có lý do.",
  ],
  [
    "Tài chính",
    "Kế toán",
    "Gói đối chiếu",
    "Sau khi khóa, dùng Gói MISA mẫu để tải bảng kê thử. Chưa hạch toán.",
  ],
  [
    "Nhân sự",
    "Đánh giá",
    "KPI",
    "Kế toán nhập tiền hiệu suất đã quy đổi vào cột KPI.",
  ],
  [
    "Kinh doanh",
    "CRM",
    "Doanh số và hoa hồng",
    "Dán doanh số để theo dõi hoàn thành chỉ tiêu. Nhập hoa hồng đã duyệt riêng, tránh cộng doanh số vào lương.",
  ],
  [
    "Nhân sự",
    "Bảo hiểm xã hội",
    "Căn cứ và trần",
    "Chọn tỷ lệ nhân viên và công ty theo tháng hiệu lực, kiểm tra trong phiếu.",
  ],
  [
    "Văn phòng số",
    "Quy trình",
    "Duyệt bảng",
    "Kế toán trình, Giám đốc duyệt hoặc trả lại. Tra các lần thao tác ở Nhật ký.",
  ],
  [
    "Tài chính",
    "Thuế TNCN",
    "Thông số mẫu",
    "Kiểm tra cách tính từng hồ sơ, mức giảm trừ và từng bậc trên phiếu. Không nộp tờ khai.",
  ],
  [
    "Sản xuất - Cung ứng",
    "Sản xuất",
    "Tiền sản phẩm",
    "Nhập tiền thành phẩm đã tính theo sản lượng nghiệm thu vào cột Sản phẩm.",
  ],
];
export function Connections({ ctx, server }: { ctx: Desk; server: boolean }) {
  const [q, search] = useState(""),
    [group, choose] = useState("");
  const list = options.filter(
    ([g, n]) => (!group || group === g) && fold(n).includes(fold(q)),
  );
  return (
    <>
      <div className="rk-tools">
        <input
          type="search"
          value={q}
          onChange={(e) => search(e.target.value)}
          placeholder="Tìm ứng dụng…"
        />
        <select
          aria-label="Nhóm ứng dụng"
          value={group}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Tất cả nhóm</option>
          {Array.from(new Set(options.map((x) => x[0]))).map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <span>{list.length} nguồn</span>
      </div>
      <p>
        Hướng dẫn đối chiếu trong phòng thử. Các ứng dụng bên ngoài chưa đồng bộ
        tự động.
      </p>
      <div className="rk-cards">
        {list.map(([g, n, label, guide]) => (
          <article key={n}>
            <small>{g}</small>
            <h3>{n}</h3>
            <b>{label}</b>
            <details>
              <summary>
                <HelpCircle />
                Hướng dẫn
              </summary>
              <p>{guide}</p>
            </details>
          </article>
        ))}
      </div>
      <div className="rk-card">
        <h2>Hệ thống</h2>
        <p>
          {server
            ? "PostgreSQL biệt lập · vai trò theo cửa sổ thử"
            : "Lưu trên trình duyệt · đổi vai để thử thao tác"}
        </p>
        <p>
          Danh mục · {ctx.catalog.items.length} thành phần · lần cập nhật{" "}
          {ctx.catalog.revision}
        </p>
        <p>
          Hòm thư mẫu · {ctx.book.settings.sender} · {ctx.book.settings.manager}
        </p>
        <p>
          Không kết nối máy chủ thư, ngân hàng hay API bên ngoài. Không nhập
          khóa hoặc mật khẩu thật.
        </p>
        <a href={ctx.home + "?tab=components&role=finance"}>
          Kiểm tra thành phần lương <ArrowUpRight />
        </a>
      </div>
    </>
  );
}
