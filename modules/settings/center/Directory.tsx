import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { z } from "zod";
import { Plus, ArrowUpRight, ShieldCheck, UsersRound } from "lucide-react";
import { useSales } from "../../../components/crm/useSales";
import { Listing } from "./CatalogTable";
import { AccessNav, AccessPanel } from "./AccessPanel";
import { CatalogHome } from "./CatalogHome";
import { SheetButton } from "./DirectoryExcel";
import { SourceList } from "./SourceList";
import { managed, stateOf, tree, usage } from "../logic/directory";
import { exampleStaff } from "../../hr/public";
import type { Context } from "../Center";
import { actors, type Actor } from "../logic/control";
import { canConnect } from "../logic/preview-identity";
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
    apps: "Ứng dụng",
    changes: "Lịch sử",
    group: "Nhóm",
    admins: "Quản trị hệ thống",
    matrix: "Quyền theo chức năng",
    departments: "Theo phòng ban",
    pending: "Chờ duyệt",
    inactive: "Chờ kích hoạt",
    trial: "Thử quyền CRM",
  },
  catalog: {
    "": "Tất cả danh mục",
    operations: "Vận hành kho",
    customerGroup: "Nhóm khách hàng",
    customers: "Khách hàng",
    supplierGroup: "Nhóm nhà cung cấp",
    supplier: "Nhà cung cấp",
    materialGroup: "Nhóm vật tư hàng hóa",
    products: "Vật tư hàng hóa",
    warehouse: "Kho",
    general: "Thiết lập chung",
  },
  data: { "": "Nhập Excel và sao lưu", trash: "Thùng rác hệ thống" },
  links: {
    "": "Kết nối",
    mail: "Cấu hình email",
    status: "Nhật ký thử kết nối",
  },
  audit: {
    "": "Đối soát",
    security: "Bảo mật nâng cao",
    usage: "Tình hình sử dụng",
    history: "Nhật ký hoạt động",
  },
};
const admin = (a: Actor) => a === "admin" || a === "director";
const visible = (a: Actor, page: string, key: string) => {
  if (page === "roles" && (key === "apps" || key === "changes")) return true;
  if (page === "links") return key === "mail" ? admin(a) : canConnect(a);
  if (
    page === "org" &&
    a === "hr" &&
    ["staff", "unit", "position"].includes(key)
  )
    return true;
  if (
    page === "catalog" &&
    ["supplierGroup", "supplier", "materialGroup", "warehouse"].includes(key)
  )
    return allowed(a, key as Family);
  if (
    (page === "roles" || page === "org") &&
    (!key ||
      key === "trial" ||
      key === "user" ||
      key === "position" ||
      key === "unit")
  )
    return !key || key === "trial" || admin(a);
  if (page === "catalog" && key === "operations")
    return a === "warehouse" || a === "director";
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
function overview(r: Item, rows: Item[], byId: Map<string, Item>) {
  const d = r.data,
    get = (id: string) => byId.get(id)?.name || id || "";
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
      return [
        get(d.parent),
        d.type || "",
        d.tax || "",
        d.phone || "",
        d.email || "",
        d.address || "",
        String(r.links?.length ?? 0),
      ];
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
  supplier: [
    "Nhóm",
    "Loại hình",
    "Mã số thuế",
    "Điện thoại",
    "Email",
    "Địa chỉ",
    "Đề nghị mua",
  ],
  mail: ["Áp dụng", "Máy chủ", "Bảo mật", "Trạng thái"],
  security: ["Đăng xuất", "Giờ truy cập", "Tên miền"],
  general: ["Nguồn tồn kho", "Ghi chú"],
};
function PermissionCheck({
  reg,
  ctx,
  department = false,
}: {
  reg: Registry;
  ctx: Context;
  department?: boolean;
}) {
  const units = active(reg.rows, "unit");
  const [unit, setUnit] = useState(units[0]?.id ?? "");
  const users = active(reg.rows, "user").filter(
    (u) => !department || u.data.unit === unit,
  );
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
        {department ? "Quyền theo phòng ban" : "Quyền theo chức năng"}
      </h2>
      <div className="vk-inputs">
        {department && (
          <label>
            Phòng ban
            <select
              aria-label="Phòng ban"
              value={unit}
              onChange={(e) => {
                const id = e.target.value;
                setUnit(id);
                select(
                  active(reg.rows, "user").find((u) => u.data.unit === id)
                    ?.id ?? "",
                );
                change("");
              }}
            >
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} · {u.id}
                </option>
              ))}
            </select>
          </label>
        )}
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
      {!users.length ? (
        <p className="sc-tip">Chưa có tài khoản mẫu thuộc phòng ban này.</p>
      ) : user?.data.state === "Hoạt động" && current ? (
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
  const [person, selectPerson] = useState("");
  const entries = tabs[page],
    who = ctx.actor;
  const key = entries && tab && Object.hasOwn(entries, tab) ? tab : "";
  const [modal, set] = useState<{ source: Item; fresh: boolean } | null>(null);
  const raw = useSyncExternalStore(
    watchStaff,
    (admin(who) || who === "hr") &&
      ["org", "roles", "data", "catalog"].includes(page)
      ? getStaff
      : () => null,
    () => null,
  );
  const staff = useMemo(
    () =>
      (admin(who) || who === "hr") &&
      ["roles", "org", "data", "catalog"].includes(page)
        ? people(raw)
        : [],
    [who, page, raw],
  );
  const [trash, select] = useState("");
  const m = useSales();
  if (!entries) return children;
  const reg = ctx.book.registry ?? initialRegistry(),
    rows = reg.rows;
  const available = (k: string) =>
    page === "roles" && !ctx.portable && (k === "apps" || k === "changes")
      ? k === "changes" && admin(who)
      : visible(who, page, k);
  const compact = ctx.portable && page === "roles" && admin(who);
  const nav = compact ? (
    <AccessNav
      tab={key}
      entries={Object.fromEntries(
        Object.entries(entries).filter(([k]) => available(k)),
      )}
      pending={reg.pending.length}
    />
  ) : (
    <nav className="vk-tabs" aria-label="Chức năng thiết lập">
      {page === "org" &&
        ["staff", "user", "unit", "position"].includes(key) && (
          <a href="#catalog">← Danh mục</a>
        )}
      {Object.entries(entries)
        .filter(([k]) => available(k))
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
    if (!available(key))
      return <article>Vai trò này không có quyền xem mục đã chọn.</article>;
    if (
      (compact && ["", "role"].includes(key)) ||
      (page === "roles" && (key === "changes" || key === "apps"))
    )
      return (
        <AccessPanel
          key={key}
          ctx={ctx}
          reg={reg}
          staff={staff}
          tab={key}
          openOld={(source, fresh) => set({ source, fresh })}
        />
      );
    if (page === "catalog" && !key)
      return (
        <>
          <CatalogHome actor={who} staff={staff} reg={reg} visible={visible} />
        </>
      );
    if (page === "catalog" && key === "operations") return children;
    if (page === "links" && key === "status") return children;
    if ((!key && (page !== "roles" || !admin(who))) || key === "trial")
      return children;
    if (["territories", "regional", "projects"].includes(key))
      return <Territories ctx={ctx} reg={reg} tab={key} />;
    if (key === "pending") return <Pending reg={reg} ctx={ctx} />;
    if (key === "matrix") return <PermissionCheck reg={reg} ctx={ctx} />;
    if (key === "departments")
      return <PermissionCheck reg={reg} ctx={ctx} department />;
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
          ctx={ctx}
          filters={[1, 2, 4]}
          cols={[
            "Họ tên",
            "Đơn vị",
            "Chức danh",
            "Tài khoản liên kết",
            "Ghép mã",
            "Trạng thái tài khoản",
          ]}
          description="Hồ sơ gốc thuộc Thông tin nhân sự. Ghép theo mã nhân viên khi lập tài khoản mẫu."
          tools={
            <>
              {admin(who) && (
                <>
                  <a className="dc-button" href="#roles">
                    Người dùng
                  </a>
                  <a className="dc-button" href="#roles/pending">
                    Chờ duyệt
                  </a>
                  <a className="dc-button" href="#roles/inactive">
                    Chờ kích hoạt
                  </a>
                </>
              )}
              {(who === "director" || who === "hr") && (
                <a
                  className="dc-button"
                  href={
                    (ctx.portable ? "people.html" : "/people") + "?view=import"
                  }
                >
                  Nhập Excel tại Nhân sự
                </a>
              )}
              <a
                className="sc-primary"
                href={ctx.portable ? "people.html" : "/people"}
              >
                Thông tin nhân sự <ArrowUpRight size={15} />
              </a>
            </>
          }
          lines={staff.map((s) => {
            const user = active(rows, "user").find(
              (u) => u.data.person === s.id,
            );
            const waiting = reg.pending.some(
              (p) => p.candidate.data.person === s.id,
            );
            return {
              id: s.id,
              href:
                (ctx.portable ? "people.html" : "/people") +
                "?view=" +
                encodeURIComponent(s.id),
              cells: [
                s.name,
                s.org,
                s.title,
                user?.id || "",
                user ? "Đã ghép" : "Chưa ghép",
                waiting ? "Chờ duyệt" : user?.data.state || "Chưa có tài khoản",
              ],
              extra: !admin(who) ? null : user ? (
                <button onClick={() => edit(user)}>Xem tài khoản</button>
              ) : waiting ? (
                <a href="#roles/pending">Chờ duyệt</a>
              ) : (
                <a href={"#org/user/" + encodeURIComponent(s.id)}>
                  Chuẩn bị ghép mã
                </a>
              ),
            };
          })}
        />
      ) : (
        <article role="alert">
          Không đọc được hồ sơ nhân sự. Kiểm tra ở phân hệ gốc.
        </article>
      );
    if (key === "customers" || key === "products")
      return <SourceList ctx={ctx} customers={key === "customers"} reg={reg} />;
    const kind = (
      key === "" || key === "admins" || key === "inactive" ? "user" : key
    ) as Family;
    const byId = new Map(rows.map((x) => [x.id, x]));
    const counts = new Map<string, number>();
    for (const v of rows)
      if (!v.removed)
        for (const id of new Set([
          v.data.parent,
          v.data.unit,
          v.data.position,
          v.data.head,
        ]))
          if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
    const linked = new Set(
      [
        ...active(rows, "user").map((u) => u.data.person),
        ...reg.pending.map((p) => p.candidate.data.person),
      ].filter(Boolean),
    );
    const unlinked = (kind === "user" ? staff || [] : [])
      .filter((s) => !linked.has(s.id))
      .map((s) => s.id);
    const link =
      typeof window === "undefined" ? "" : location.hash.split("/")[2];
    const suggested = unlinked.find((id) => encodeURIComponent(id) === link);
    const code = unlinked.includes(person) ? person : suggested || "";
    const list = active(rows, kind).filter((u) =>
      key === "admins"
        ? rolesOf(rows, u).some((v) => v.data.base === "admin")
        : key === "inactive"
          ? u.data.state === "Chờ kích hoạt"
          : true,
    );

    const grouped = [
      "unit",
      "supplierGroup",
      "materialGroup",
      "customerGroup",
    ].includes(kind);
    const isManaged = managed(kind);
    const headings = [
      "Tên và mã",
      ...(columns[kind] || ["Thuộc nhóm", "Diễn giải"]),
    ];
    const size = headings.length;
    const moves =
      kind === "warehouse" && who === "director"
        ? [...m.rows("movement"), ...m.rows("stockout")]
        : [];
    const localTime = new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      dateStyle: "short",
      timeStyle: "medium",
    });
    const stamps = new Map<string, { at: string; by: string; first: string }>();
    if (isManaged)
      for (const h of reg.history ?? []) {
        if (h.after.kind !== kind) continue;
        const date = localTime.format(new Date(h.at));
        const stamp = stamps.get(h.after.id);
        if (stamp) stamp.first = date;
        else
          stamps.set(h.after.id, { at: date, by: actors[h.by], first: date });
      }
    const assigned = new Map<string, string[]>();
    if (isManaged)
      for (const u of active(rows, "user"))
        if (u.data.person) {
          for (const code of [u.data.unit, u.data.position])
            if (code)
              assigned.set(code, [
                ...(assigned.get(code) ?? []),
                u.data.person,
              ]);
        }
    const headName = (code: string) => {
      const u = active(rows, "user").find((u) => u.id === code);
      return u?.data.person || "";
    };
    const historyCols = [
      "Trạng thái sử dụng",
      "Phát sinh",
      "Liên kết",
      "Tạo / ghi nhận",
      "Sửa gần nhất",
      "Người sửa",
      "Ứng dụng",
    ];
    if (kind === "unit" || kind === "position")
      historyCols.push("Mã nhân viên đã ghép");
    if (kind === "unit") historyCols.push("Mã trưởng đơn vị");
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
          ctx={isManaged || kind === "user" ? ctx : undefined}
          hierarchy={grouped}
          filters={
            isManaged
              ? [
                  ...(kind === "warehouse"
                    ? [1]
                    : [
                        1,
                        ...(kind === "unit" || kind === "supplier" ? [2] : []),
                      ]),
                  size,
                  size + 1,
                ]
              : kind === "user"
                ? [1, 3]
                : []
          }
          hidden={
            isManaged
              ? [
                  size + 3,
                  size + 4,
                  size + 5,
                  size + 6,
                  ...(kind === "supplier" ? [5, 6, 7] : []),
                ]
              : []
          }
          description={
            (allowed(who, kind)
              ? ""
              : "Chọn Quản trị hệ thống để thêm và sửa. ") +
            (guidance[kind] ||
              "Danh mục mẫu để rà soát trước khi liên kết nghiệp vụ. Không ghi đè hồ sơ gốc.")
          }
          cols={isManaged ? [...headings, ...historyCols] : headings}
          lines={(grouped
            ? tree(rows, kind)
            : list.map((item) => ({ item, depth: 0 }))
          ).map(({ item, depth }) => {
            const stamp = stamps.get(item.id),
              cells = [item.name, ...overview(item, rows, byId)];
            const docs = moves.filter(
              (x) => x.warehouse === item.data.site || x.to === item.data.site,
            );
            if (isManaged) {
              const related =
                (counts.get(item.id) ?? 0) +
                (item.links?.length ?? 0) +
                docs.length;
              cells.push(
                stateOf(item),
                usage(kind === "warehouse" ? docs.length : related),
                String(related),
                stamp?.first || "Mẫu ban đầu",
                stamp?.at || "",
                stamp?.by || "",
                stamp ? "Thiết lập" : "",
              );
              if (kind === "position" || kind === "unit")
                cells.push(assigned.get(item.id)?.join(", ") || "");
              if (kind === "unit") cells.push(headName(item.data.head));
            }
            return {
              id: item.id,
              item,
              depth,
              cells,
              extra:
                kind === "warehouse" ? (
                  <details className="dc-docs">
                    <summary>{docs.length} dòng phiếu</summary>
                    {docs.length
                      ? docs.map((v) => (
                          <a
                            key={v.id}
                            href={
                              (m.portable ? "business.html" : "") +
                              m.href(
                                v.kind === "movement"
                                  ? "crm-products"
                                  : "crm-orders",
                                { view: v.id },
                              )
                            }
                          >
                            {v.id} · {v.name} · {v.date}{" "}
                            {v.to ? " → " + v.to : ""}
                          </a>
                        ))
                      : "Chưa có phiếu nhập, xuất hoặc chuyển kho."}
                  </details>
                ) : null,
            };
          })}
          edit={edit}
          tools={
            <>
              {isManaged && <SheetButton ctx={ctx} reg={reg} kind={kind} />}
              {kind === "user" &&
                who === "admin" &&
                key === "user" &&
                unlinked.length > 0 && (
                  <>
                    <select
                      aria-label="Mã nhân viên chưa ghép"
                      value={code}
                      onChange={(e) => selectPerson(e.target.value)}
                    >
                      <option value="">Mã nhân viên chưa ghép</option>
                      {unlinked.map((id) => (
                        <option key={id}>{id}</option>
                      ))}
                    </select>
                    <button
                      disabled={!code}
                      onClick={() =>
                        set({
                          source: blank("user", "", "", {
                            state: "Chờ kích hoạt",
                            person: code,
                          }),
                          fresh: true,
                        })
                      }
                    >
                      Đề nghị cấp quyền
                    </button>
                  </>
                )}
              {kind === "user" &&
                key === "user" &&
                suggested &&
                who === "director" && (
                  <small>
                    Chọn Quản trị hệ thống để ghép mã {suggested} và trình
                    quyền.
                  </small>
                )}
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
      {(page !== "catalog" || key) && nav}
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
            ["customerGroup", "materialGroup", "supplier"].includes(
              modal.source.kind,
            )
              ? m
                  .rows(
                    modal.source.kind === "customerGroup"
                      ? "customer"
                      : modal.source.kind === "supplier"
                        ? "purchase"
                        : "product",
                  )
                  .map((v) => ({
                    id: v.id,
                    name:
                      v.name + (v.kind === "purchase" ? " · " + v.status : ""),
                    href:
                      (m.portable ? "business.html" : "") +
                      m.href(
                        modal.source.kind === "customerGroup"
                          ? "crm-customers"
                          : modal.source.kind === "supplier"
                            ? "crm-orders"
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
