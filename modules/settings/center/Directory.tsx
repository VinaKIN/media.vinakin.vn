import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { z } from "zod";
import {
  Plus,
  ChevronRight,
  ArrowUpRight,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { useSales } from "../../../components/crm/useSales";
import { searchApp } from "../../../components/crm/launcher-behavior";
import { exampleStaff } from "../../hr/public";
import type { Context } from "../Center";
import { actors, type Actor } from "../logic/control";
import {
  initialRegistry,
  labels,
  blank,
  allowed,
  active,
  rolesOf,
  resolveRequest,
  builtIn,
  bases,
  scope,
  type Base,
  type Item,
  type Family,
  type Registry,
} from "../logic/registry";
import { Matrix, RecordForm, differences } from "./RecordForm";
import { Territories } from "./Territories";
import { Changes } from "./Editor";

const tabs: Record<string, Record<string, string>> = {
  org: {
    "": "Sơ đồ và địa điểm",
    territories: "Phân vùng kinh doanh",
    projects: "Công trình liên miền",
    unit: "Cơ cấu tổ chức",
    staff: "Nhân viên",
    position: "Vị trí công việc",
    user: "Người dùng",
  },
  roles: {
    "": "Người dùng",
    regional: "Quyền xem theo miền",
    role: "Vai trò",
    group: "Nhóm",
    admins: "Quản trị hệ thống",
    matrix: "Quyền theo chức năng",
    pending: "Chờ duyệt",
    inactive: "Chờ kích hoạt",
    trial: "Thử quyền CRM",
  },
  catalog: {
    "": "Vận hành kho",
    customerGroup: "Nhóm khách hàng",
    customers: "Khách hàng",
    supplierGroup: "Nhóm nhà cung cấp",
    supplier: "Nhà cung cấp",
    materialGroup: "Nhóm vật tư",
    products: "Vật tư hàng hóa",
    warehouse: "Kho",
    general: "Thiết lập chung",
  },
  data: { "": "Nhập Excel và sao lưu", trash: "Thùng rác hệ thống" },
  links: { "": "Kết nối", mail: "Cấu hình email" },
  audit: {
    "": "Đối soát",
    security: "Bảo mật nâng cao",
    usage: "Tình hình sử dụng",
    history: "Nhật ký hoạt động",
  },
};
const admin = (a: Actor) => a === "admin" || a === "director";
const visible = (a: Actor, page: string, key: string) => {
  if (
    (page === "roles" || page === "org") &&
    (!key ||
      key === "trial" ||
      key === "user" ||
      key === "position" ||
      key === "unit")
  )
    return !key || key === "trial" || admin(a);
  if (key === "regional") return admin(a) || a === "manager";
  if (key === "projects") return a === "sale" || a === "director";
  if (key === "territories" || key === "customers" || key === "products")
    return ["sale", "manager", "director"].includes(a);
  if (
    [
      "customerGroup",
      "supplierGroup",
      "supplier",
      "materialGroup",
      "warehouse",
      "general",
      "staff",
    ].includes(key)
  )
    return a === "director";
  return !key || admin(a);
};
export const directoryLinks = (actor: Actor) =>
  Object.entries(tabs).flatMap(([page, entries]) =>
    Object.entries(entries)
      .filter(([key]) => visible(actor, page, key))
      .map(([key, name]) => ({
        href: "#" + page + (key ? "/" + key : ""),
        name,
        info: "Thiết lập",
      })),
  );
function watchStaff(fn: () => void) {
  window.addEventListener("storage", fn);
  window.addEventListener("focus", fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener("focus", fn);
  };
}
function getStaff() {
  try {
    return localStorage.getItem("vk.teamspace.preview.1");
  } catch {
    return "blocked";
  }
}
const names = z.object({
  staff: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      title: z.string(),
      org: z.string(),
    }),
  ),
});
function people(raw: string | null) {
  try {
    return raw === null
      ? exampleStaff(new Date().toISOString().slice(0, 10))
      : names.parse(JSON.parse(raw)).staff;
  } catch {
    return null;
  }
}
type Line = {
  id: string;
  cells: string[];
  href?: string;
  item?: Item;
  muted?: boolean;
};
function Listing({
  title,
  cols,
  lines,
  edit,
  tools,
  description,
}: {
  title: string;
  cols: string[];
  lines: Line[];
  edit?: (r: Item) => void;
  tools?: ReactNode;
  description?: string;
}) {
  const [q, filter] = useState(""),
    [sort, order] = useState(-1),
    [desc, reverse] = useState(false),
    [page, turn] = useState(0);
  const result = lines.filter((r) =>
    searchApp([r.id, ...r.cells].join(" ")).includes(searchApp(q)),
  );
  if (sort >= 0)
    result.sort(
      (a, b) =>
        a.cells[sort].localeCompare(b.cells[sort], "vi", { numeric: true }) *
        (desc ? -1 : 1),
    );
  const first =
    Math.min(page, Math.max(0, Math.ceil(result.length / 20) - 1)) * 20;
  return (
    <article className="vk-panel">
      <div className="vk-bar">
        <h2>
          {title}
          <span className="sc-flag">{result.length}</span>
        </h2>
        <div className="vk-tools">{tools}</div>
      </div>
      {description && <p>{description}</p>}
      <div className="vk-tools vk-filter">
        <input
          type="search"
          aria-label={"Tìm trong " + title}
          placeholder="Tìm theo tên, mã hoặc nội dung…"
          value={q}
          onChange={(e) => {
            filter(e.target.value);
            turn(0);
          }}
        />
        {q && <button onClick={() => filter("")}>Bỏ lọc</button>}
        <small>
          {result.length
            ? "Hiển thị " +
              (first + 1) +
              "–" +
              Math.min(first + 20, result.length) +
              " / " +
              result.length
            : "0 kết quả"}
        </small>
      </div>
      {result.length ? (
        <div className="vk-scroll" tabIndex={0}>
          <table className="vk-table">
            <thead>
              <tr>
                {cols.map((c, i) => (
                  <th
                    key={c}
                    aria-sort={
                      sort === i ? (desc ? "descending" : "ascending") : "none"
                    }
                  >
                    <button
                      onClick={() => {
                        order(i);
                        reverse(i === sort && !desc);
                        turn(0);
                      }}
                    >
                      {c} {sort === i ? (desc ? "↓" : "↑") : ""}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.slice(first, first + 20).map((r) => (
                <tr key={r.id}>
                  {r.cells.map((v, i) =>
                    i ? (
                      <td key={i}>{v || "—"}</td>
                    ) : (
                      <th scope="row" key={i}>
                        {r.item ? (
                          <button onClick={() => edit?.(r.item!)}>
                            <span>
                              {v}
                              <small>{r.id}</small>
                            </span>
                            <ChevronRight size={16} />
                          </button>
                        ) : r.href ? (
                          <a href={r.href}>
                            <span>
                              {v}
                              <small>{r.id}</small>
                            </span>
                            <ArrowUpRight size={15} />
                          </a>
                        ) : (
                          v
                        )}
                      </th>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="sc-tip">
          {q
            ? "Không có kết quả phù hợp. Thử bỏ lọc."
            : "Chưa có hồ sơ ở mục này."}
        </p>
      )}
      {result.length > 20 && (
        <div className="vk-tools">
          <button disabled={!first} onClick={() => turn(first / 20 - 1)}>
            Trang trước
          </button>
          <button
            disabled={first + 20 >= result.length}
            onClick={() => turn(first / 20 + 1)}
          >
            Trang sau
          </button>
        </div>
      )}
    </article>
  );
}

function overview(r: Item, rows: Item[]) {
  const d = r.data,
    get = (id: string) => rows.find((v) => v.id === id)?.name || id || "";
  switch (r.kind) {
    case "role":
      return [
        bases[d.base as Base],
        scope[d.base as Base],
        r.grants.length + " quyền",
        builtIn(r) ? "Chuẩn" : "Tùy chỉnh",
      ];
    case "user":
      return [
        get(d.unit),
        rolesOf(rows, r)
          .map((v) => v.name)
          .join(", ") || "Chưa gán",
        d.state,
        d.email,
      ];
    case "group":
      return [
        r.members.length + " người",
        r.roles.map(get).join(", "),
        d.note || "",
      ];
    case "unit":
      return [
        d.level || "",
        get(d.parent) || "VinaKIN",
        get(d.head),
        d.site || "",
      ];
    case "position":
      return [get(d.unit), d.cluster || "", d.title || ""];
    case "warehouse":
      return [d.site, get(d.head), d.address || ""];
    case "supplier":
      return [get(d.parent), d.type || "", d.tax || ""];
    case "mail":
      return [d.app, d.host, d.tls, "Chưa kết nối"];
    case "general":
      return [d.source, d.note || ""];
    case "security":
      return [
        d.minutes ? d.minutes + " phút" : "Chưa đặt",
        d.from ? d.from + " – " + d.to : "Chưa đặt",
        d.domain || "Chưa đặt",
      ];
    default:
      return [
        get(d.parent),
        [d.note, r.links?.length ? r.links.length + " mã liên kết" : ""]
          .filter(Boolean)
          .join(" · "),
      ];
  }
}
const columns: Partial<Record<Family, string[]>> = {
  role: ["Cơ sở", "Phạm vi", "Thao tác", "Loại"],
  user: ["Đơn vị", "Vai trò", "Trạng thái", "Email mẫu"],
  group: ["Thành viên", "Vai trò", "Mô tả"],
  unit: ["Cấp", "Trực thuộc", "Phụ trách", "Khu vực"],
  position: ["Đơn vị", "Nhóm vị trí", "Chức danh"],
  warehouse: ["Khu vực", "Phụ trách", "Địa chỉ"],
  supplier: ["Nhóm", "Loại hình", "Mã số thuế"],
  mail: ["Áp dụng", "Máy chủ", "Bảo mật", "Trạng thái"],
  security: ["Đăng xuất", "Giờ truy cập", "Tên miền"],
  general: ["Nguồn tồn kho", "Ghi chú"],
};
function PermissionCheck({ reg, ctx }: { reg: Registry; ctx: Context }) {
  const users = active(reg.rows, "user");
  const [who, select] = useState(users[0]?.id ?? ""),
    [role, change] = useState("");
  const user = users.find((r) => r.id === who),
    roles = user ? rolesOf(reg.rows, user) : [],
    current = roles.find((v) => v.id === role) ?? roles[0];
  const groups = active(reg.rows, "group").filter(
    (g) => g.members.includes(who) && current && g.roles.includes(current.id),
  );
  return (
    <article>
      <h2>
        <ShieldCheck size={20} />
        Quyền theo chức năng
      </h2>
      <div className="vk-inputs">
        <label>
          Tài khoản mẫu
          <select
            aria-label="Tài khoản mẫu"
            value={who}
            onChange={(e) => {
              select(e.target.value);
              change("");
            }}
          >
            {users.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} · {v.id}
              </option>
            ))}
          </select>
        </label>
        <label>
          Vai trò đang kiểm tra
          <select
            aria-label="Vai trò đang kiểm tra"
            value={current?.id || ""}
            onChange={(e) => change(e.target.value)}
          >
            {roles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {user?.data.state === "Hoạt động" && current ? (
        <>
          <div className="sc-tip">
            Nguồn cấp ·{" "}
            {[
              user.roles.includes(current.id) ? "Trực tiếp" : "",
              ...groups.map((v) => v.name),
            ]
              .filter(Boolean)
              .join(", ")}{" "}
            · Mô phỏng
          </div>
          <Matrix item={current} />
          <button
            onClick={() =>
              ctx.change(
                ctx.book,
                "Kiểm tra quyền mẫu · " + user.id + " · " + current.id,
              )
            }
          >
            Ghi nhận lần kiểm tra
          </button>
        </>
      ) : (
        <p className="sc-tip">
          Chưa có vai trò hoặc tài khoản chưa hoạt động. Không có quyền sử dụng.
        </p>
      )}
    </article>
  );
}
function Pending({ reg, ctx }: { reg: Registry; ctx: Context }) {
  const [problem, warn] = useState("");
  function decide(id: number, ok: boolean) {
    try {
      const registry = resolveRequest(
        reg,
        ctx.actor,
        id,
        ok,
        new Date().toISOString(),
      );
      ctx.change(
        { ...ctx.book, registry },
        (ok ? "Đã duyệt" : "Đã trả lại") +
          " · Quyền mẫu #" +
          id +
          " · " +
          reg.pending.find((p) => p.id === id)!.candidate.id,
      );
    } catch (e) {
      warn(e instanceof Error ? e.message : "Không thể xử lý phiếu.");
    }
  }
  return (
    <article>
      <h2>Chờ Giám đốc xác nhận · {reg.pending.length}</h2>
      {problem && <p role="alert">{problem}</p>}
      {!reg.pending.length && <p>Chưa có đề nghị cấp quyền cao.</p>}
      {reg.pending.map((p) => (
        <div className="sc-tip" key={p.id}>
          <b>
            #{p.id} · {p.candidate.name}
          </b>
          <p>
            Quản trị đề nghị · {new Date(p.at).toLocaleString("vi-VN")} · v
            {p.version}
          </p>
          <Changes
            pairs={differences(
              reg.rows.find((r) => r.id === p.candidate.id),
              p.candidate,
              reg.rows,
            )}
          />
          {reg.version !== p.version && (
            <p>Danh mục đã thay đổi. Trả lại để lập phiếu mới.</p>
          )}
          {ctx.actor === "director" && (
            <div className="vk-tools">
              <button onClick={() => decide(p.id, false)}>Trả lại</button>
              <button
                className="sc-primary"
                disabled={p.version !== reg.version}
                onClick={() => decide(p.id, true)}
              >
                Duyệt quyền mẫu
              </button>
            </div>
          )}
        </div>
      ))}
    </article>
  );
}

function Reports({
  ctx,
  reg,
  usage,
}: {
  ctx: Context;
  reg: Registry;
  usage: boolean;
}) {
  const [filter, pick] = useState(""),
    [since, date] = useState("");
  const sinceDate = since ? Date.parse(since + "T00:00:00+07:00") : 0;
  const versions =
    reg.history?.filter(
      (x) =>
        (ctx.actor === "director" || allowed(ctx.actor, x.after.kind)) &&
        (!filter || x.by === filter) &&
        Date.parse(x.at) >= sinceDate,
    ) ?? [];
  const logs = ctx.book.journal.filter((x) => Date.parse(x.at) >= sinceDate);
  const help = (
    <input
      aria-label="Từ ngày"
      type="date"
      value={since}
      onChange={(e) => date(e.target.value)}
    />
  );
  if (!usage)
    return (
      <>
        <Listing
          title="Nhật ký hoạt động"
          description="Các thao tác được ghi trên trình duyệt này. Tìm theo mã, người thực hiện hoặc hành động."
          cols={["Thời điểm", "Người thực hiện", "Thao tác và tham chiếu"]}
          lines={logs
            .filter((x) => !filter || x.by === filter)
            .map((x, i) => ({
              id: String(i),
              cells: [
                new Date(x.at).toLocaleString("vi-VN"),
                actors[x.by],
                x.text,
              ],
            }))}
          tools={
            <>
              {help}
              <select
                value={filter}
                onChange={(e) => pick(e.target.value)}
                aria-label="Người thực hiện"
              >
                <option value="">Tất cả vai trò</option>
                {Object.entries(actors).map(([id, label]) => (
                  <option value={id} key={id}>
                    {label}
                  </option>
                ))}
              </select>
            </>
          }
        />
        <article>
          <h2>Phiên bản danh mục và quyền</h2>
          {!versions.length && <p>Chưa có phiên bản đã áp dụng theo bộ lọc.</p>}
          {versions.map((v) => (
            <details key={v.version}>
              <summary>
                v{v.version} · {v.after.id} · {labels[v.after.kind]} ·{" "}
                {actors[v.by]} · {new Date(v.at).toLocaleString("vi-VN")}
              </summary>
              <Changes pairs={differences(v.before, v.after, reg.rows)} />
            </details>
          ))}
        </article>
      </>
    );
  const rows = active(reg.rows, "user").map((u) => {
    const tests = logs.filter((x) =>
      x.text.startsWith("Kiểm tra quyền mẫu · " + u.id + " · "),
    );
    return {
      id: u.id,
      cells: [
        u.name,
        u.data.state,
        String(tests.length),
        tests.length
          ? new Date(tests[0].at).toLocaleString("vi-VN")
          : "Chưa kiểm tra",
      ],
    };
  });
  const used = rows.filter((v) => v.cells[2] !== "0").length;
  return (
    <>
      <article>
        <h2>
          Tình hình sử dụng · {used}/{rows.length} tài khoản đã thử quyền
        </h2>
        <div className="vk-progress">
          <i style={{ width: (100 * used) / Math.max(rows.length, 1) + "%" }} />
        </div>
        <p>
          Chỉ đếm lượt kiểm tra được ghi nhận trên máy này. Chưa có dữ liệu đăng
          nhập thật.
        </p>
        <a href="#roles/matrix" className="sc-row">
          Kiểm tra quyền theo chức năng <ArrowUpRight size={16} />
        </a>
      </article>
      <Listing
        title="Hoạt động mẫu"
        cols={["Người dùng", "Trạng thái", "Lượt thử", "Lần cuối"]}
        lines={rows.filter((v) => !filter || v.cells[2] === "0")}
        tools={
          <>
            {help}
            <button
              aria-pressed={!!filter}
              onClick={() => pick(filter ? "" : "unused")}
            >
              Chưa sử dụng · {rows.length - used}
            </button>
          </>
        }
      />
    </>
  );
}
const guidance: Partial<Record<Family, string>> = {
  user: "Chọn một tài khoản để xem vai trò trực tiếp và qua nhóm. Tài khoản mẫu tách khỏi hồ sơ nhân viên.",
  role: "Chọn vai trò chuẩn để xem giới hạn. Vai trò mới bắt đầu với 0 quyền và chỉ có thể thu hẹp theo vai trò cơ sở.",
  group:
    "Chọn nhóm để gán vai trò và người dùng. Mỗi lần chỉ dùng một vai trò.",
  unit: "Đơn vị dùng cho vị trí và tài khoản mẫu. Ba showroom được giữ cố định.",
  security:
    "Thử giới hạn phiên, mạng, thời gian và tên miền. Các giới hạn chưa được áp vào đăng nhập.",
  general:
    "Nguồn tồn kho dự kiến cho báo cáo. Không thay đổi sổ kho hoặc số lượng thực tế.",
  mail: "Thiết lập máy chủ mặc định hoặc theo ứng dụng. Không nhập mật khẩu. Bản thử không gửi email.",
  warehouse: "Hai kho đã xác định. Chỉ sửa thông tin mô tả trong bản thử.",
};
export function Directory({
  ctx,
  page,
  tab,
  children,
}: {
  ctx: Context;
  page: string;
  tab?: string;
  children: ReactNode;
}) {
  const entries = tabs[page],
    who = ctx.actor;
  const key = entries && tab && Object.hasOwn(entries, tab) ? tab : "";
  const [modal, set] = useState<{ source: Item; fresh: boolean } | null>(null);
  const raw = useSyncExternalStore(
    watchStaff,
    admin(who) && ["org", "roles", "data"].includes(page)
      ? getStaff
      : () => null,
    () => null,
  );
  const staff = useMemo(
    () =>
      admin(who) && ["roles", "org", "data"].includes(page) ? people(raw) : [],
    [who, page, raw],
  );
  const [trash, select] = useState("");
  const m = useSales();
  if (!entries) return children;
  const reg = ctx.book.registry ?? initialRegistry(),
    rows = reg.rows;
  const nav = (
    <nav className="vk-tabs" aria-label="Chức năng thiết lập">
      {Object.entries(entries)
        .filter(([k]) => visible(who, page, k))
        .map(([k, title]) => (
          <a
            aria-current={k === key ? "page" : undefined}
            key={k}
            href={"#" + page + (k ? "/" + k : "")}
          >
            {title}
            {k === "regional" &&
              admin(who) &&
              !!ctx.book.territories?.pending.length &&
              " (" + ctx.book.territories.pending.length + ")"}
            {k === "pending" && reg.pending.length > 0
              ? " (" + reg.pending.length + ")"
              : ""}
          </a>
        ))}
    </nav>
  );
  const edit = (source: Item) => set({ source, fresh: false });
  const render = () => {
    if (!visible(who, page, key))
      return <article>Vai trò này không có quyền xem mục đã chọn.</article>;
    if ((!key && (page !== "roles" || !admin(who))) || key === "trial")
      return children;
    if (["territories", "regional", "projects"].includes(key))
      return <Territories ctx={ctx} reg={reg} tab={key} />;
    if (key === "pending") return <Pending reg={reg} ctx={ctx} />;
    if (key === "matrix") return <PermissionCheck reg={reg} ctx={ctx} />;
    if (key === "history" || key === "usage")
      return <Reports ctx={ctx} reg={reg} usage={key === "usage"} />;
    if (key === "trash") {
      const deleted = rows.filter(
        (v) => v.removed && (who === "director" || allowed(who, v.kind)),
      );
      return (
        <Listing
          title="Thùng rác hệ thống"
          cols={["Tên", "Loại", "Xử lý"]}
          lines={deleted
            .filter((v) => !trash || v.kind === trash)
            .map((item) => ({
              id: item.id,
              item,
              cells: [
                item.name,
                labels[item.kind],
                allowed(who, item.kind) ? "Có thể khôi phục" : "Chỉ xem",
              ],
            }))}
          edit={edit}
          tools={
            <select
              aria-label="Loại đã lưu trữ"
              value={trash}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">Tất cả loại</option>
              {Object.entries(labels)
                .filter(
                  ([k]) => who === "director" || allowed(who, k as Family),
                )
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
            </select>
          }
          description="Chọn dòng để kiểm tra liên kết và khôi phục. Các dòng nhập Excel có thùng rác riêng trong Nhập Excel và sao lưu."
        />
      );
    }
    if (key === "staff")
      return staff ? (
        <Listing
          title="Nhân viên"
          cols={["Họ tên", "Đơn vị", "Chức danh", "Tài khoản liên kết"]}
          description="Hồ sơ gốc thuộc Thông tin nhân sự. Ghép theo mã nhân viên khi lập tài khoản mẫu."
          tools={
            <a
              className="sc-primary"
              href={ctx.portable ? "people.html" : "/people"}
            >
              Thông tin nhân sự <ArrowUpRight size={15} />
            </a>
          }
          lines={staff.map((s) => ({
            id: s.id,
            href:
              (ctx.portable ? "people.html" : "/people") +
              "?view=" +
              encodeURIComponent(s.id),
            cells: [
              s.name,
              s.org,
              s.title,
              active(rows, "user").find((u) => u.data.person === s.id)?.id ||
                "Chưa ghép",
            ],
          }))}
        />
      ) : (
        <article role="alert">
          Không đọc được hồ sơ nhân sự. Kiểm tra ở phân hệ gốc.
        </article>
      );
    if (key === "customers" || key === "products") {
      const customers = key === "customers",
        slug = customers ? "crm-customers" : "crm-products";
      const url = (id: string) =>
        (m.portable ? "business.html" : "") + m.href(slug, { view: id });
      return (
        <Listing
          title={entries[key]}
          cols={
            customers
              ? ["Khách hàng", "Nhóm", "Khu vực", "Phụ trách"]
              : ["Tên hàng", "Loại", "Đơn vị tính", "Thương hiệu"]
          }
          description="Danh sách theo quyền CRM. Chọn dòng để xem hoặc sửa tại nguồn."
          tools={
            <a
              href={(m.portable ? "business.html" : "") + m.href(slug, {})}
              className="sc-primary"
            >
              Mở CRM <ArrowUpRight size={15} />
            </a>
          }
          lines={m.rows(customers ? "customer" : "product").map((v) => ({
            id: v.id,
            href: url(v.id),
            cells: [
              v.name,
              ...(customers
                ? [v.group || "", v.city || "", v.rep]
                : [v.nature || "", v.unit || "", v.brand || ""]),
            ],
          }))}
        />
      );
    }
    const kind = (
      key === "" || key === "admins" || key === "inactive" ? "user" : key
    ) as Family;
    const list = active(rows, kind).filter((u) =>
      key === "admins"
        ? rolesOf(rows, u).some((v) => v.data.base === "admin")
        : key === "inactive"
          ? u.data.state === "Chờ kích hoạt"
          : true,
    );
    const create = () => {
      const single = kind === "security" || kind === "general";
      const item = blank(
        kind,
        single ? kind.toUpperCase() : "",
        single ? labels[kind] : "",
        kind === "user" ? { state: "Chờ kích hoạt" } : {},
      );
      if (key === "admins") item.roles = ["VT-ADMIN"];
      set({ source: item, fresh: true });
    };
    const add =
      allowed(who, kind) &&
      kind !== "warehouse" &&
      (!["security", "general"].includes(kind) || !list.length);
    return (
      <>
        <Listing
          title={entries[key]}
          description={
            (allowed(who, kind)
              ? ""
              : "Chọn Quản trị hệ thống để thêm và sửa. ") +
            (guidance[kind] ||
              "Danh mục mẫu để rà soát trước khi liên kết nghiệp vụ. Không ghi đè hồ sơ gốc.")
          }
          cols={[
            "Tên và mã",
            ...(columns[kind] || ["Thuộc nhóm", "Diễn giải"]),
          ]}
          lines={list.map((item) => ({
            id: item.id,
            item,
            cells: [item.name, ...overview(item, rows)],
          }))}
          edit={edit}
          tools={
            <>
              {kind === "user" && (
                <a className="sc-row" href="#roles/matrix">
                  <UsersRound size={16} /> Kiểm tra quyền
                </a>
              )}
              {add && (
                <button className="sc-primary" onClick={create}>
                  <Plus size={16} />
                  Thêm {labels[kind].toLowerCase()}
                </button>
              )}
            </>
          }
        />
        {page === "roles" && key === "" && children}
      </>
    );
  };
  return (
    <>
      {nav}
      {render()}
      {modal && (
        <RecordForm
          {...modal}
          ctx={ctx}
          reg={reg}
          close={() => set(null)}
          staff={(staff || []).map((v) => v.id)}
          records={
            who === "director" &&
            ["customerGroup", "materialGroup"].includes(modal.source.kind)
              ? m
                  .rows(
                    modal.source.kind === "customerGroup"
                      ? "customer"
                      : "product",
                  )
                  .map((v) => ({
                    id: v.id,
                    name: v.name,
                    href:
                      (m.portable ? "business.html" : "") +
                      m.href(
                        modal.source.kind === "customerGroup"
                          ? "crm-customers"
                          : "crm-products",
                        { view: v.id },
                      ),
                  }))
              : []
          }
        />
      )}
    </>
  );
}
