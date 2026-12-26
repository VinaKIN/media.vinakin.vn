import { AvailabilityPanel } from "../../components/crm/FieldAvailability";
import { useState, type ComponentType } from "react";
import { useSales } from "../../components/crm/useSales";
import { rankTab } from "../../lib/crm/dealers";
import { wordKey } from "./logic/lists";
import { Codes, Company, ListsPage, Places } from "./pages/General";
import { ExtrasPage, FieldsPage, PrintsPage } from "./pages/Forms";
import {
  Docs,
  Dupes,
  Holds,
  Idle,
  Intake,
  Limits,
  Ranks,
  Scoring,
  Service,
  Stages,
  Targets,
} from "./pages/Rules";
import { HandoffPage, Look, Reminders, Roles } from "./pages/People";
import {
  Backup,
  Bin,
  ChangeLog,
  Imports,
  Links,
  NotNow,
  Quality,
} from "./pages/Data";

export const settingsTab = "Thiết lập";
type Who = "all" | "leader" | "director";
type Page = {
  key: string;
  name: string;
  info: string;
  who: Who;
  body: ComponentType;
  // Other words people look for.
  also?: string;
};
// Money and approval rules are read by every manager; each page and the
// command behind it say again who may change them.
export const groups: { name: string; pages: Page[] }[] = [
  {
    name: "Chung",
    pages: [
      {
        key: "company",
        name: "Công ty",
        info: "Tên, địa chỉ, mã số thuế, logo, tài khoản nhận tiền trên mẫu in.",
        who: "director",
        body: Company,
      },
      {
        key: "places",
        name: "Showroom và kho",
        info: "Nơi bán hàng và nơi xuất hàng.",
        who: "leader",
        body: Places,
      },
      {
        key: "lists",
        name: "Danh mục",
        info: "Nguồn, tỉnh, thương hiệu, đơn vị, lý do và các ô chọn khác.",
        who: "leader",
        body: ListsPage,
        also: "ngành nghề quy mô loại hình chức danh màu xuất xứ thẻ điều khoản",
      },
      {
        key: "codes",
        name: "Mã chứng từ",
        info: "Tiền tố và số kế tiếp của từng loại.",
        who: "leader",
        body: Codes,
      },
    ],
  },
  {
    name: "Biểu mẫu",
    pages: [
      {
        key: "fields",
        name: "Trường hiển thị",
        info: "Ẩn, hiện, bắt buộc, thứ tự và giá trị mặc định.",
        who: "leader",
        body: FieldsPage,
      },
      {
        key: "extras",
        name: "Trường tự thêm",
        info: "Tối đa 10 trường riêng cho mỗi phân hệ.",
        who: "leader",
        body: ExtrasPage,
      },
      {
        key: "prints",
        name: "Mẫu in",
        info: "Cột, lời đầu, lời cuối, người ký, xem trước A4.",
        who: "leader",
        body: PrintsPage,
        also: "báo giá phiếu giao hàng đề nghị thanh toán",
      },
    ],
  },
  {
    name: "Bán hàng",
    pages: [
      {
        key: "stages",
        name: "Quy trình",
        info: "10 bước, tỷ lệ thành công và số ngày.",
        who: "leader",
        body: Stages,
        also: "bước bán hàng cơ hội dự báo",
      },
      {
        key: "docs",
        name: "Báo giá và đơn",
        info: "Số ngày hiệu lực, nhắc trước, nháp bị quên, ghi chú mặc định.",
        who: "leader",
        body: Docs,
      },
      {
        key: "limits",
        name: "Ngưỡng duyệt",
        info: "Chiết khấu và công nợ, có lịch sử và ngày hiệu lực.",
        who: "leader",
        body: Limits,
      },
      {
        key: "holds",
        name: "Giữ hàng",
        info: "Số ngày giữ hàng mặc định và theo hạng.",
        who: "leader",
        body: Holds,
        also: "tồn kho",
      },
      {
        key: "goals",
        name: "Mục tiêu",
        info: "Mục tiêu doanh số từng tháng, từng nhân viên.",
        who: "leader",
        body: Targets,
      },
      {
        key: "ranks",
        name: "Hạng đại lý",
        info: "Mức hạng, ân hạn, quyền lợi và chốt kỳ.",
        who: "leader",
        body: Ranks,
        also: rankTab,
      },
      {
        key: "service",
        name: "Hạn chăm sóc",
        info: "Hạn phản hồi và hạn xử lý phiếu sau bán.",
        who: "leader",
        body: Service,
        also: "bảo hành",
      },
    ],
  },
  {
    name: "Khách hàng",
    pages: [
      {
        key: "intake",
        name: "Nhận và chia khách",
        info: "Giờ làm việc, hạn trả lời, tỉnh phụ trách.",
        who: "leader",
        body: Intake,
      },
      {
        key: "scoring",
        name: "Chấm điểm tiềm năng",
        info: "Quy tắc cộng trừ, mức Nóng, Ấm, Lạnh.",
        who: "leader",
        body: Scoring,
      },
      {
        key: "dupes",
        name: "Chống trùng",
        info: "Trường so sánh, cảnh báo hay chặn.",
        who: "leader",
        body: Dupes,
      },
      {
        key: "idle",
        name: "Khách lâu không chăm sóc",
        info: "Số ngày và danh sách chia lại.",
        who: "leader",
        body: Idle,
      },
    ],
  },
  {
    name: "Người dùng",
    pages: [
      {
        key: "roles",
        name: "Vai trò và quyền",
        info: "Ai xem, tạo, sửa, duyệt được gì. Chỉ xem.",
        who: "leader",
        body: Roles,
      },
      {
        key: "availability",
        name: "Hồ sơ nhân viên và chấm công",
        info: "Ghép mã và đối chiếu lịch vắng, nhân công lắp đặt.",
        who: "leader",
        body: AvailabilityPanel,
      },
      {
        key: "handoff",
        name: "Bàn giao công việc",
        info: "Chuyển hết khách, việc, cơ hội của một người.",
        who: "leader",
        body: HandoffPage,
        also: "nghỉ việc đổi người phụ trách",
      },
    ],
  },
  {
    name: "Cá nhân",
    pages: [
      {
        key: "reminders",
        name: "Thông báo",
        info: "Bật tắt từng nhóm chuông, nhắc trước bao nhiêu ngày.",
        who: "all",
        body: Reminders,
        also: "nhắc việc chuông",
      },
      {
        key: "look",
        name: "Giao diện",
        info: "Màu nền sáng, tối và menu bên trái.",
        who: "all",
        body: Look,
      },
    ],
  },
  {
    name: "Dữ liệu",
    pages: [
      {
        key: "import",
        name: "Nhập dữ liệu",
        info: "Nhập từ Excel, lịch sử và hoàn tác.",
        who: "leader",
        body: Imports,
      },
      {
        key: "quality",
        name: "Chất lượng dữ liệu",
        info: "Hồ sơ thiếu thông tin, giá trị ngoài danh mục, có thể trùng.",
        who: "leader",
        body: Quality,
      },
      {
        key: "bin",
        name: "Thùng rác",
        info: "Khôi phục trong 30 ngày hoặc xóa vĩnh viễn.",
        who: "leader",
        body: Bin,
        also: "đã xóa",
      },
      {
        key: "log",
        name: "Nhật ký thay đổi",
        info: "Ai đổi gì, lúc nào.",
        who: "leader",
        body: ChangeLog,
        also: "lịch sử",
      },
      {
        key: "backup",
        name: "Sao lưu",
        info: "Tải, nạp bản sao và khôi phục dữ liệu mẫu.",
        who: "director",
        body: Backup,
      },
    ],
  },
  {
    name: "Kết nối",
    pages: [
      {
        key: "links",
        name: "Kết nối ngoài",
        info: "Web, Facebook, Zalo, TikTok, MISA, email, AI.",
        who: "leader",
        body: Links,
      },
    ],
  },
];
const pages = groups.flatMap((g) => g.pages);

export function Settings() {
  const m = useSales(),
    [q, find] = useState("");
  const allowed = (who: Who) =>
    who === "all" || (who === "leader" ? m.leader : m.role === "director");
  const wanted = wordKey(q);
  const seen = groups
    .map((g) => ({
      ...g,
      pages: g.pages.filter(
        (p) =>
          allowed(p.who) &&
          (!wanted ||
            wordKey([g.name, p.name, p.info, p.also].join(" ")).includes(
              wanted,
            )),
      ),
    }))
    .filter((g) => g.pages.length);
  const asked = pages.find((p) => p.key === m.params.section),
    page = asked && allowed(asked.who) ? asked : undefined;
  const Body = page?.body;
  const open = (section: string) =>
    m.set({ section, op: "", list: "", form: "" });
  return (
    <section className={"sx st-page" + (page ? " chosen" : "")}>
      <nav className="panel st-menu" aria-label="Nhóm thiết lập">
        <input
          type="search"
          aria-label="Tìm thiết lập"
          placeholder="Tìm thiết lập"
          value={q}
          onChange={(e) => find(e.target.value)}
        />
        {seen.map((g) => (
          <div key={g.name}>
            <h3>{g.name}</h3>
            {g.pages.map((p) => (
              <button
                key={p.key}
                type="button"
                aria-current={p === page ? "page" : undefined}
                onClick={() => open(p.key)}
              >
                <b>{p.name}</b>
                <small>{p.info}</small>
              </button>
            ))}
          </div>
        ))}
        {!seen.length && <p>Không tìm thấy thiết lập.</p>}
      </nav>
      <div className="panel st-body">
        {page && Body ? (
          <>
            <button type="button" className="st-back" onClick={() => open("")}>
              Tất cả thiết lập
            </button>
            <h2>{page.name}</h2>
            <p>{page.info}</p>
            <Body key={page.key} />
          </>
        ) : (
          <>
            <h2>Thiết lập CRM Kinh doanh</h2>
            {asked && (
              <p role="status">Mục {asked.name} không thuộc quyền của bạn.</p>
            )}
            <p>
              {m.leader
                ? "Chọn một mục ở danh sách. Mỗi thay đổi được ghi vào Nhật ký thay đổi."
                : "Bạn chỉnh được thông báo và giao diện của mình. Các mục khác do Giám đốc và QLKD quản lý."}
            </p>
            {m.leader && <NotNow />}
          </>
        )}
      </div>
    </section>
  );
}
