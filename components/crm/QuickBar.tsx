import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  AlarmClock,
  Bell,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  CircleHelp,
  CirclePlus,
  ClipboardCheck,
  Contact,
  Ellipsis,
  FileText,
  Images,
  LayoutGrid,
  MapPin,
  MessagesSquare,
  Moon,
  PackageSearch,
  PanelLeft,
  PanelsTopLeft,
  Phone,
  Search,
  Settings,
  ShoppingCart,
  Sparkles,
  Store,
  Sun,
  Target,
  X,
} from "lucide-react";
import { useSales } from "./useSales";
import { setDemoRole } from "./useGroup";
import { useSetting, useTheme } from "./Appearance";
import { positions, titles } from "../../lib/group/model";
import { reps } from "../../lib/crm/presentation";
import { buyers, warehouses, type Row } from "../../lib/crm/sales-model";
import { cash, days, num, price, signals, vi } from "../../lib/crm/sales-calc";
import {
  awaiting,
  findAll,
  findGoods,
  reminders,
} from "../../lib/crm/quick-find";

type Icon = ComponentType<{ size?: number; "aria-hidden"?: boolean }>;
const more = "vk-more";
const width: Record<string, number> = {
  "vk-search": 560,
  "vk-stock": 520,
  "vk-reminders": 400,
  "vk-notifications": 400,
  "vk-help": 400,
};
// Opened by a button, the browser focuses this field as the panel appears, so
// the first keystrokes are kept. autoFocus covers the keyboard shortcut.
const focusFirst = (input: HTMLInputElement | null) =>
  input?.setAttribute("autofocus", "");
const hide = (id: string) => document.getElementById(id)?.hidePopover();

// Panels open below the button that owns them, or below "Khác" when the bar is
// too narrow to show that button.
function place(panel: HTMLElement) {
  const owners = [panel.id, more].flatMap((id) =>
    Array.from(
      document.querySelectorAll<HTMLElement>(
        '.toolbar [popovertarget="' + id + '"]',
      ),
    ),
  );
  const box = owners
    .find((b) => b.getClientRects().length)
    ?.getBoundingClientRect();
  if (!box) return;
  const screen = document.documentElement.clientWidth,
    size = Math.min(width[panel.id] ?? 290, screen - 24),
    start = panel.id === "vk-search" ? box.left : box.right - size;
  panel.style.width = size + "px";
  panel.style.top = box.bottom + 8 + "px";
  panel.style.left =
    Math.max(12, Math.min(start, screen - size - 12)) + "px";
}
function Panel({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, show] = useState(false);
  useEffect(() => {
    if (!open) return;
    const follow = () => ref.current && place(ref.current);
    window.addEventListener("resize", follow);
    return () => window.removeEventListener("resize", follow);
  }, [open]);
  return (
    <div
      ref={ref}
      popover="auto"
      id={id}
      role="dialog"
      aria-label={label}
      className="panel qb-panel"
      onBeforeToggle={(e) => {
        if (e.newState !== "open") return;
        place(e.currentTarget);
        show(true);
      }}
      onToggle={(e) => show(e.newState === "open")}
      onClick={(e) => {
        // A link to the page already open does not reload it.
        if ((e.target as Element).closest("a")) hide(id);
      }}
    >
      {open && children}
    </div>
  );
}
function Title({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div className="qb-title">
      <h2>{children}</h2>
      <button type="button" aria-label="Đóng" onClick={() => hide(id)}>
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
function Entry({
  href,
  icon: Icon,
  title,
  info,
  side,
}: {
  href: string;
  icon?: Icon;
  title: string;
  info?: string;
  side?: ReactNode;
}) {
  return (
    <a className="qb-entry" href={href}>
      {Icon && <Icon size={17} aria-hidden />}
      <span>
        <b>{title}</b>
        {info && <small>{info}</small>}
      </span>
      {side}
    </a>
  );
}

function SearchPanel() {
  const m = useSales();
  const [q, type] = useState("");
  const [active, choose] = useState(0);
  const found = findAll(m.db, q, m.today);
  const links = found.flatMap((g) => [
    ...g.hits.map((h) => ({
      key: g.kind + h.id,
      href: m.href(g.slug, { view: h.id }),
    })),
    ...(g.count > g.hits.length
      ? [{ key: g.kind, href: m.href(g.slug, { q }) }]
      : []),
  ]);
  const current = links[Math.min(active, links.length - 1)]?.key;
  const option = (key: string) => ({
    id: "qb-" + key,
    role: "option",
    tabIndex: -1,
    "aria-selected": key === current,
    href: links.find((l) => l.key === key)!.href,
  });
  function keys(e: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && links.length) {
      e.preventDefault();
      const next =
        (Math.min(active, links.length - 1) + step + links.length) %
        links.length;
      choose(next);
      document
        .getElementById("qb-" + links[next].key)
        ?.scrollIntoView({ block: "nearest" });
    }
    if (e.key === "Enter" && current && !e.nativeEvent.isComposing) {
      e.preventDefault();
      document.getElementById("qb-" + current)?.click();
    }
  }
  return (
    <>
      <label className="qb-input">
        <Search size={17} aria-hidden />
        <input
          autoFocus
          ref={focusFirst}
          type="search"
          role="combobox"
          aria-label="Tìm trong toàn bộ CRM"
          aria-expanded={links.length > 0}
          aria-controls="qb-results"
          aria-activedescendant={current && "qb-" + current}
          autoComplete="off"
          placeholder="Mã, tên, số điện thoại, mã số thuế…"
          value={q}
          onChange={(e) => {
            type(e.target.value);
            choose(0);
          }}
          onKeyDown={keys}
        />
      </label>
      <div id="qb-results" role="listbox" aria-label="Kết quả">
        {found.map((g) => (
          <div key={g.kind} role="group" aria-label={g.label}>
            <p className="qb-group" aria-hidden>
              {g.label} · {g.count}
            </p>
            {g.hits.map((h) => (
              <a key={h.id} className="qb-entry" {...option(g.kind + h.id)}>
                <span>
                  <b>{h.name}</b>
                  <small>{h.info}</small>
                </span>
                <code>{h.id}</code>
              </a>
            ))}
            {g.count > g.hits.length && (
              <a className="qb-all" {...option(g.kind)}>
                Xem {g.count} kết quả trong {g.label}
              </a>
            )}
          </div>
        ))}
      </div>
      <p className="qb-hint" role="status">
        {!q.trim()
          ? "Tìm khách hàng, liên hệ, cơ hội, báo giá, đơn hàng, hàng hóa và hoạt động. Gõ không dấu cũng được."
          : found.length
            ? "Phím ↑ ↓ để chọn, Enter để mở."
            : "Không có kết quả cho “" +
              q.trim() +
              "”." +
              (m.role === "sale" ? " Sale chỉ tìm được hồ sơ của mình." : "")}
      </p>
    </>
  );
}

function StockPanel() {
  const m = useSales();
  const [q, type] = useState("");
  const [group, choose] = useState("");
  const low = (p: Row) =>
    p.nature === "Hàng hóa" && m.stock(p.id).available < (p.minStock ?? 0);
  const goods = findGoods(m.db, q),
    rows = q.trim() ? goods : goods.filter(low);
  return (
    <>
      <Title id="vk-stock">Tra giá và tồn kho</Title>
      <div className="qb-fields">
        <label className="qb-input">
          <Search size={17} aria-hidden />
          <input
            autoFocus
            ref={focusFirst}
            type="search"
            aria-label="Tìm hàng hóa"
            placeholder="Mã, tên hoặc màu…"
            value={q}
            onChange={(e) => type(e.target.value)}
          />
        </label>
        <select
          aria-label="Giá theo nhóm khách"
          value={group}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Giá niêm yết</option>
          {buyers.map((b) => (
            <option key={b} value={b}>
              Giá {b.toLowerCase()}
            </option>
          ))}
        </select>
      </div>
      <p className="qb-group" role="status">
        {q.trim() ? rows.length + " mã hàng" : "Sắp hết hàng · " + rows.length}
      </p>
      {rows.slice(0, 8).map((p) => {
        const all = m.stock(p.id);
        return (
          <div className="qb-goods" key={p.id}>
            <div>
              <b>
                {p.name}
                {p.color ? " · " + p.color : ""}
              </b>
              <strong>
                {cash(price(p, group, m.today).unit)}/{p.unit}
              </strong>
            </div>
            <small>
              {p.id}
              {p.nature === "Dịch vụ" ? (
                " · Dịch vụ, không quản lý tồn"
              ) : (
                <>
                  {" · Có thể bán "}
                  <span className={low(p) ? "red" : "green"}>
                    {num(all.available)} {p.unit}
                    {low(p) ? " (dưới mức tối thiểu " + num(p.minStock!) + ")" : ""}
                  </span>
                  {" · "}
                  {warehouses
                    .map((w) => w + " " + num(m.stock(p.id, w).available))
                    .join(", ")}
                </>
              )}
            </small>
            <nav aria-label={p.id}>
              <a href={m.href("crm-products", { view: p.id })}>Xem hàng hóa</a>
              <a href={m.href("crm-quotes", { view: "new", sku: p.id })}>
                Lập báo giá
              </a>
            </nav>
          </div>
        );
      })}
      {rows.length > 8 && (
        <a className="qb-all" href={m.href("crm-products", { q })}>
          {q.trim()
            ? "Xem " + rows.length + " mã hàng"
            : "Mở danh sách hàng hóa"}
        </a>
      )}
      {!rows.length && <p className="qb-hint">Không có mã hàng phù hợp.</p>}
    </>
  );
}

const taskIcons: Record<string, Icon> = {
  "Nhiệm vụ": ClipboardCheck,
  "Lịch hẹn": CalendarDays,
  "Cuộc gọi": Phone,
  "Đi tuyến": MapPin,
};
function ReminderPanel() {
  const m = useSales(),
    due = reminders(m.db, m.today);
  const link = (r: Row, op = "") =>
    m.href("crm-activities", { view: r.id, op });
  const sections: [string, Row[], number][] = [
    ["Quá hạn", due.late, 3],
    ["Hôm nay", due.today, 5],
    ["7 ngày tới", due.soon, 3],
  ];
  return (
    <>
      <Title id="vk-reminders">Nhắc việc</Title>
      {sections.map(
        ([label, rows, limit]) =>
          rows.length > 0 && (
            <section key={label} aria-label={label}>
              <p className={"qb-group" + (label === "Quá hạn" ? " red" : "")}>
                {label} · {rows.length}
              </p>
              {rows.slice(0, limit).map((r) => (
                <div className="qb-task" key={r.id}>
                  <Entry
                    href={link(r)}
                    icon={taskIcons[r.group ?? ""] ?? ClipboardCheck}
                    title={r.name}
                    info={[
                      r.group,
                      label === "Quá hạn"
                        ? "trễ " + days(r.date, m.today) + " ngày"
                        : label === "Hôm nay"
                          ? r.time
                          : vi(r.date) + " " + (r.time ?? ""),
                      r.rep,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  />
                  <nav aria-label={r.id}>
                    <a href={link(r, "finish")}>Hoàn thành</a>
                    <a href={link(r, "reschedule")}>Dời lịch</a>
                  </nav>
                </div>
              ))}
            </section>
          ),
      )}
      {!due.late.length && !due.today.length && !due.soon.length && (
        <p className="qb-hint">Không có việc nào trong 7 ngày tới.</p>
      )}
      <div className="qb-foot">
        <a href={m.href("crm-activities")}>Xem tất cả hoạt động</a>
        <a href={m.href("crm-activities", { view: "new", type: "Nhiệm vụ" })}>
          Thêm việc
        </a>
      </div>
    </>
  );
}

function AlertPanel() {
  const m = useSales(),
    waiting = awaiting(m.db, m.role),
    alerts = signals(m.db, m.today, m.stock);
  return (
    <>
      <Title id="vk-notifications">Thông báo</Title>
      {waiting.length > 0 && (
        <section aria-label="Chờ bạn duyệt">
          <p className="qb-group">Chờ bạn duyệt · {waiting.length}</p>
          {waiting.slice(0, 4).map((q) => (
            <Entry
              key={q.id}
              href={m.href("crm-quotes", { view: q.id })}
              icon={FileText}
              title={q.id + " · " + q.name}
              info={"Người lập: " + (q.rep || "chưa giao")}
            />
          ))}
        </section>
      )}
      <section aria-label="Việc ưu tiên">
        <p className="qb-group">Việc ưu tiên · {alerts.length}</p>
        {alerts.slice(0, 6).map((t) => (
          <Entry
            key={t.id}
            href={m.href("crm-ai-center", { q: t.record.id })}
            title={t.title + " · " + t.record.id}
            info={t.info}
            side={
              <em className={t.priority === "Khẩn" ? "red" : ""}>
                {t.priority}
              </em>
            }
          />
        ))}
        {!alerts.length && <p className="qb-hint">Không có việc ưu tiên.</p>}
      </section>
      <div className="qb-foot">
        <a href={m.href("crm-ai-center")}>Xem tất cả gợi ý</a>
      </div>
    </>
  );
}

function CreatePanel() {
  const m = useSales();
  const make = (type: string) => ({ view: "new", type });
  return (
    <>
      <Title id="vk-create">Thêm nhanh</Title>
      <Entry
        icon={Building2}
        title="Khách hàng"
        href={m.href("crm-customers", { view: "new" })}
      />
      <Entry
        icon={Contact}
        title="Liên hệ"
        href={m.href("crm-contacts", { view: "new" })}
      />
      <Entry
        icon={Target}
        title="Cơ hội"
        href={m.href("crm-deals", { view: "new" })}
      />
      <Entry
        icon={FileText}
        title="Báo giá"
        href={m.href("crm-quotes", { view: "new" })}
      />
      <Entry
        icon={ShoppingCart}
        title="Đơn hàng"
        href={m.href("crm-orders", { view: "new" })}
      />
      {Object.entries(taskIcons).map(([type, icon]) => (
        <Entry
          key={type}
          icon={icon}
          title={type}
          href={m.href("crm-activities", make(type))}
        />
      ))}
    </>
  );
}

function HelpPanel({ presentable }: { presentable: boolean }) {
  const m = useSales();
  return (
    <>
      <Title id="vk-help">Trợ giúp</Title>
      <p className="qb-group">Làm nhanh</p>
      <Entry
        icon={FileText}
        title="Lập báo giá cho khách"
        info="Chọn khách, thêm mã hàng, trình duyệt nếu vượt ngưỡng."
        href={m.href("crm-quotes", { view: "new" })}
      />
      <Entry
        icon={ShoppingCart}
        title="Chuyển báo giá thành đơn"
        info="Mở báo giá khách đã đồng ý rồi bấm Tạo đơn hàng."
        href={m.href("crm-quotes")}
      />
      <Entry
        icon={Building2}
        title="Nhập khách từ Excel"
        info="Sao chép các dòng trong Excel rồi dán vào danh sách."
        href={m.href("crm-customers", { op: "paste" })}
      />
      <Entry
        icon={ChartNoAxesCombined}
        title="Xem công nợ theo tuổi nợ"
        info="Báo cáo Công nợ, bấm số để xem từng đơn."
        href={m.href("crm-reports", { tab: "Công nợ" })}
      />
      <p className="qb-group">Phím tắt</p>
      <dl className="qb-keys">
        <dt>
          <kbd>Ctrl</kbd> <kbd>K</kbd> hoặc <kbd>/</kbd>
        </dt>
        <dd>Mở ô tìm kiếm</dd>
        <dt>
          <kbd>↑</kbd> <kbd>↓</kbd> <kbd>Enter</kbd>
        </dt>
        <dd>Chọn và mở kết quả</dd>
        <dt>
          <kbd>Esc</kbd>
        </dt>
        <dd>Đóng bảng hoặc hồ sơ đang mở</dd>
        {presentable && (
          <>
            <dt>
              <kbd>←</kbd> <kbd>→</kbd>
            </dt>
            <dd>Chuyển trang khi trình bày</dd>
          </>
        )}
      </dl>
    </>
  );
}

function SettingsPanel() {
  const m = useSales(),
    [light, theme] = useTheme(),
    [mini, collapse] = useSetting("vk.crm.mini", "1", "0");
  const choice = (label: string, on: boolean, change: () => void, Icon: Icon) => (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => {
        if (!on) change();
      }}
    >
      <Icon size={16} aria-hidden />
      {label}
    </button>
  );
  return (
    <>
      <Title id="vk-settings">Cài đặt</Title>
      <p className="qb-group">Giao diện</p>
      <div className="qb-choice" role="group" aria-label="Giao diện">
        {choice("Tối", !light, theme, Moon)}
        {choice("Sáng", light, theme, Sun)}
      </div>
      <p className="qb-group">Menu bên trái</p>
      <div className="qb-choice" role="group" aria-label="Menu bên trái">
        {choice("Đầy đủ", !mini, collapse, PanelLeft)}
        {choice("Thu gọn", mini, collapse, PanelLeft)}
      </div>
      <p className="qb-group">Kinh doanh</p>
      {m.role === "director" ? (
        <>
          <Entry
            title="Mục tiêu doanh số"
            info="Mục tiêu từng tháng trong năm"
            href={m.href("crm-reports", { tab: "Nhân viên", op: "goals" })}
          />
          <Entry
            title="Ngưỡng duyệt chiết khấu"
            info="Mức QLKD và Giám đốc được duyệt"
            href={m.href("crm-pricing-policy", { tab: "Ngưỡng duyệt" })}
          />
          <Entry
            title="Bước bán hàng"
            info="Tỷ lệ thành công và hạn của từng bước"
            href={m.href("crm-deals", { op: "stages" })}
          />
          <Entry
            title="Khôi phục dữ liệu mẫu"
            info="Có bước xác nhận trước khi xóa thay đổi"
            href={m.href("crm-all", { op: "reset" })}
          />
        </>
      ) : (
        <p className="qb-hint">
          Chỉ Giám đốc đổi được mục tiêu, ngưỡng duyệt và bước bán hàng.
        </p>
      )}
    </>
  );
}

const powers = {
  director: "Xem toàn bộ hồ sơ, duyệt mức cao nhất và đổi cài đặt.",
  manager: "Xem hồ sơ cả nhóm và duyệt chiết khấu trong ngưỡng.",
  sale: "Chỉ xem và sửa hồ sơ mình phụ trách.",
  dealer: "Theo dõi công trình và đơn hàng tại Cổng đại lý.",
};
function AccountPanel() {
  const m = useSales(),
    due = reminders(m.db, m.today, 0);
  const figures: [string, number, string][] = [
    ["Khách hàng", m.rows("customer").length, m.href("crm-customers")],
    [
      "Cơ hội mở",
      m.rows("deal").filter((d) => d.status === "Đang mở").length,
      m.href("crm-deals"),
    ],
    [
      "Việc đến hạn",
      due.late.length + due.today.length,
      m.href("crm-activities"),
    ],
  ];
  return (
    <>
      <Title id="vk-account">
        {m.role === "sale" ? reps[0] + " · Sale" : titles[m.role]}
      </Title>
      <p className="qb-hint">{powers[m.role]}</p>
      <div className="qb-figures">
        {figures.map(([label, n, href]) => (
          <a key={label} href={href}>
            <strong>{num(n)}</strong>
            <small>{label}</small>
          </a>
        ))}
      </div>
      <p className="qb-group">Xem với vai trò</p>
      <div className="qb-choice" role="group" aria-label="Xem với vai trò">
        {positions.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={p === m.role}
            onClick={() => {
              hide("vk-account");
              if (!setDemoRole(p))
                m.warn("Trình duyệt chặn bộ nhớ nên chưa đổi được vai trò.");
            }}
          >
            {titles[p]}
          </button>
        ))}
      </div>
    </>
  );
}

function initials(role: keyof typeof titles) {
  return { director: "GĐ", manager: "QL", sale: "HA", dealer: "ĐL" }[role];
}
export function QuickBar({ chat }: { chat: string }) {
  const m = useSales();
  const due = reminders(m.db, m.today, 0),
    todo = due.late.length + due.today.length,
    alerts =
      awaiting(m.db, m.role).length +
      signals(m.db, m.today, m.stock).filter((t) => t.priority === "Khẩn")
        .length;
  useEffect(() => {
    const keyboard = (e: globalThis.KeyboardEvent) => {
      const combo = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k";
      const slash =
        e.key === "/" &&
        !(e.target as Element).closest?.(
          "input, textarea, select, [contenteditable]",
        );
      // An open form keeps the keyboard; leaving it by accident loses input.
      if ((!combo && !slash) || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      document.getElementById("vk-search")?.showPopover();
    };
    document.addEventListener("keydown", keyboard);
    return () => document.removeEventListener("keydown", keyboard);
  }, []);
  const tools: {
    id: string;
    label: string;
    icon: Icon;
    level: number;
    count?: number;
  }[] = [
    { id: "vk-stock", label: "Tra giá và tồn kho", icon: PackageSearch, level: 3 },
    {
      id: "vk-reminders",
      label: "Nhắc việc",
      icon: AlarmClock,
      level: 2,
      count: todo,
    },
    { id: "vk-create", label: "Thêm nhanh", icon: CirclePlus, level: 1 },
    {
      id: "vk-notifications",
      label: "Thông báo",
      icon: Bell,
      level: 2,
      count: alerts,
    },
    { id: "vk-help", label: "Trợ giúp", icon: CircleHelp, level: 3 },
    { id: "vk-settings", label: "Cài đặt", icon: Settings, level: 3 },
  ];
  const badge = (n = 0) => (n > 99 ? "99+" : String(n));
  const advisor = m.href("crm-ai-center");
  return (
    <div className="qb">
      <button
        type="button"
        className="qb-search"
        popoverTarget="vk-search"
        aria-label="Tìm kiếm"
        aria-keyshortcuts="Control+K"
        title="Tìm kiếm (Ctrl K)"
      >
        <Search size={17} aria-hidden />
        <span>Tìm khách, đơn, hàng hóa</span>
        <kbd aria-hidden>Ctrl K</kbd>
      </button>
      <a
        className="round qb-3"
        href={advisor}
        aria-label="Gợi ý bán hàng"
        title="Gợi ý bán hàng"
      >
        <Sparkles size={17} aria-hidden />
      </a>
      {tools.map(({ id, label, icon: Icon, level, count }) => (
        <button
          key={id}
          type="button"
          className={"round qb-" + level}
          popoverTarget={id}
          aria-label={label + (count ? ", " + count + " mục" : "")}
          title={label}
        >
          <Icon size={17} aria-hidden />
          {!!count && <em aria-hidden>{badge(count)}</em>}
        </button>
      ))}
      <button
        type="button"
        className="round"
        popoverTarget={more}
        aria-label="Chức năng khác"
        title="Chức năng khác"
      >
        <Ellipsis size={17} aria-hidden />
        {todo + alerts > 0 && (
          <em className="qb-sum" aria-hidden>
            {badge(todo + alerts)}
          </em>
        )}
      </button>
      <button
        type="button"
        className="qb-avatar qb-2"
        popoverTarget="vk-account"
        aria-label={"Tài khoản, vai trò " + titles[m.role]}
        title="Tài khoản"
      >
        {initials(m.role)}
      </button>

      <Panel id="vk-search" label="Tìm kiếm">
        <SearchPanel />
      </Panel>
      <Panel id="vk-stock" label="Tra giá và tồn kho">
        <StockPanel />
      </Panel>
      <Panel id="vk-reminders" label="Nhắc việc">
        <ReminderPanel />
      </Panel>
      <Panel id="vk-create" label="Thêm nhanh">
        <CreatePanel />
      </Panel>
      <Panel id="vk-notifications" label="Thông báo">
        <AlertPanel />
      </Panel>
      <Panel id="vk-help" label="Trợ giúp">
        <HelpPanel presentable={m.role === "director"} />
      </Panel>
      <Panel id="vk-settings" label="Cài đặt">
        <SettingsPanel />
      </Panel>
      <Panel id="vk-account" label="Tài khoản">
        <AccountPanel />
      </Panel>
      <Panel id={more} label="Chức năng khác">
        <Title id={more}>Chức năng khác</Title>
        <div className="qb-over">
          {[
            ...tools,
            {
              id: "vk-account",
              label: "Tài khoản",
              icon: Contact,
              level: 2,
              count: 0,
            },
          ].map(({ id, label, icon: Icon, level, count }) => (
            <button
              key={id}
              type="button"
              className={"qb-entry qb-in-" + level}
              onClick={() => {
                // Close first so that focus returns to a visible button later.
                hide(more);
                document.getElementById(id)?.showPopover();
              }}
            >
              <Icon size={17} aria-hidden />
              <span>
                <b>{label}</b>
              </span>
              {!!count && <em>{badge(count)}</em>}
            </button>
          ))}
          <div className="qb-in-3">
            <Entry icon={Sparkles} title="Gợi ý bán hàng" href={advisor} />
          </div>
        </div>
        <Entry
          icon={ChartNoAxesCombined}
          title="Báo cáo"
          href={m.href("crm-reports")}
        />
        <Entry
          icon={PanelsTopLeft}
          title="Thiết kế & Thẩm mỹ"
          href={m.href("crm-design")}
        />
        <Entry
          icon={Store}
          title="Cổng đại lý"
          href={m.href("crm-dealer")}
        />
        <Entry icon={Images} title="Kho media" href={m.href("crm-media")} />
        <Entry icon={MessagesSquare} title="VINAKIN CHAT" href={chat} />
        <Entry
          icon={LayoutGrid}
          title="Tất cả chức năng"
          href={m.href("crm-all")}
        />
      </Panel>
    </div>
  );
}
