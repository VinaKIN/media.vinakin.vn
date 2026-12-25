"use client";
import { useEffect, useId, useState } from "react";
import { useTheme, useSetting, ThemeButton } from "@/components/crm/Appearance";
import { LauncherButton, LauncherMenu } from "@/components/crm/Launcher";
import {
  BarChart3,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileText,
  LayoutDashboard,
  Menu,
  MessagesSquare,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  Settings2,
  Tags,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { organs, kinds, roles, type Role } from "./types";
import { persist, type Snapshot } from "./storage";
import { lateApproval, endMonth, range, roleOf, stamp, workday } from "./logic/calendar";
import { fold } from "./logic/import";
import {
  Context,
  useModel,
  useHr,
  screens,
  Avatar,
  Badge,
  Drawer,
  Empty,
  bounds,
  type Page,
  type Overlay,
} from "./ui";
import { AttendanceInsights } from "./AttendanceInsights";
import { RequestGroups } from "./RequestGroups";
import { TeamMap, ViewMap } from "./AttendanceMap";
import { Home, Metrics } from "./Dashboard";
import { People, StaffDetail, Shifts, ShiftForm } from "./Employees";
import { SettingsHub, PersonalSettings } from "./SettingsHub";
import { PolicyEditor } from "./PolicyEditor";
import { alertsFor } from "./logic/settings";
import { Profile, Reports, ScheduleForm, Settings } from "./Reports";
import { ImportWizard3Step } from "./ImportWizard3Step";
import { ProjectHub, Journal, Reconcile, Resources } from "./Projects";
import { BatchHistory, ExcelTools } from "./ImportWizard3Step";
import { Requests, RequestForm, Thread } from "./RequestThreadDrawer";
import { AttendanceCalendarMobile, PunchForm, DayDetail, Review } from "./AttendanceCalendarMobile";
import { TimesheetSummaryTable, Detail, PeriodDialog } from "./TimesheetSummaryTable";
const nav = [
  ["Tổng quan", LayoutDashboard, ["home"]],
  ["Nhân sự", UsersRound, ["people"]],
  ["Ca làm việc", CalendarDays, ["shifts", "assign", "roster", "registration"]],
  ["Chấm công", Clock3, ["punch", "logs", "detail", "summary"]],
  ["Quản lý đơn", ClipboardCheck, ["requests", "approval", "leaves", "plan"]],
  ["Báo cáo", BarChart3, ["reports", "schedule"]],
] as const;
const settingsGroup = ["Thiết lập", SettingsIcon, ["settings", "devices", "audit"]] as const;
const groups: Partial<Record<Page, string>> = {
  home: "Tổng quan",
  people: "Nhân sự và công",
  reports: "Phân tích",
};
const sections = [...nav, settingsGroup];
const section = (page: Page) => sections.find(([, , pages]) => pages.some((k) => k === page));
function allowed(page: Page, role: Role) {
  if (["settings", "audit", "schedule"].includes(page)) return ["hr", "director"].includes(role);
  if (page === "approval") return role !== "employee";
  if (page === "devices") return ["hr", "director"].includes(role);
  return true;
}
function Navigation({ compact = false, expand }: { compact?: boolean; expand?: () => void }) {
  const { go, page, role, portable } = useHr();
  const prefix = useId();
  const [openGroup, setOpenGroup] = useState<Page | null>(() => section(page)?.[2][0] ?? null);
  return (
    <>
      <nav className="h-nav" aria-label="Phân hệ">
        {nav.map(([label, Icon, pages]) => {
          const list = pages.filter((p) => allowed(p, role)),
            active = list.some((p) => p === page);
          if (!list.length) return null;
          const group = pages[0];
          const hasChildren = list.length > 1;
          const expanded = !compact && openGroup === group;
          const panelId = prefix + "-" + group;
          return (
            <div key={label}>
              {!compact && groups[pages[0]] && <div className="group-label">{groups[pages[0]]}</div>}
              <button
                type="button"
                title={label}
                aria-label={label}
                aria-current={active ? (hasChildren ? "location" : "page") : undefined}
                aria-expanded={hasChildren ? expanded : undefined}
                aria-controls={hasChildren ? panelId : undefined}
                onClick={() => {
                  if (!hasChildren) return go(list[0]);
                  if (compact) expand?.();
                  setOpenGroup(expanded ? null : group);
                }}
              >
                <Icon size={18} />
                {!compact && (
                  <>
                    <span>{label}</span>
                    {hasChildren && (expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />)}
                  </>
                )}
              </button>
              {hasChildren && (
                <div className="h-subnav" id={panelId} hidden={!expanded}>
                  {list.map((k) => (
                    <button
                      type="button"
                      key={k}
                      aria-current={page === k ? "page" : undefined}
                      onClick={() => go(k)}
                    >
                      {screens[k]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>
      <div className="h-nav h-apps">
        <a href={portable ? "business.html" : "/crm/workspace"} title="CRM Kinh doanh">
          <BriefcaseBusiness size={18} />
          {!compact && "CRM Kinh doanh"}
        </a>
        <a href={portable ? "chat.html" : "/crm/chat"} title="VINAKIN CHAT">
          <MessagesSquare size={18} />
          {!compact && "VINAKIN CHAT"}
        </a>
      </div>
    </>
  );
}
const listTypes = ["requests", "plan", "registration", "approval", "leaves"];
function FilterBar() {
  const [expanded, expand] = useState(false);
  const { db, page, filter, filterBy, term, search, go, refresh, today } = useHr();
  const opts =
    page === "people"
      ? ["Đang làm", "Đã nghỉ"]
      : listTypes.includes(page)
        ? ["Nháp", "Chờ duyệt", "Đã duyệt", "Từ chối", "Đã rút", "Quá hạn duyệt"]
        : page === "logs"
          ? ["Hợp lệ", "Chờ duyệt", "Đã duyệt", "Từ chối", "Ngoài bán kính GPS"]
          : page === "detail"
            ? [
                "Muộn hoặc sớm",
                "Nghỉ",
                "Thiếu công",
                "Chưa có mốc",
                "Chờ duyệt",
                "Đủ mốc",
                "Đối chiếu",
                "Có mốc vào",
                "Nghỉ cả ca",
              ]
            : [];
  const dates = !["people", "shifts", "summary", "leaves"].includes(page);
  const chips = Object.entries(filter).filter(([, v]) => !!v);
  return (
    <div className="h-stack h-filters">
      <button
        className="h-filter-toggle"
        aria-expanded={expanded}
        aria-controls="hr-options"
        onClick={() => expand(!expanded)}
      >
        <Tags size={16} />
        Bộ lọc{chips.length > 0 && " (" + chips.length + ")"}
        <ChevronDown size={16} />
      </button>
      <div className="h-wrap h-options" id="hr-options">
        <span className="h-filter-label">
          <Tags size={16} />
          Bộ lọc
        </span>
        {page !== "home" && (
          <label className="h-input">
            <Search size={15} />
            <input
              type="search"
              placeholder="Tìm nhân viên, mã…"
              value={term}
              aria-label="Tìm trong danh sách"
              onChange={(e) => search(e.target.value)}
            />
          </label>
        )}
        <select aria-label="Đơn vị" value={filter.org} onChange={(e) => filterBy({ org: e.target.value })}>
          <option value="">Tất cả đơn vị</option>
          {Object.entries(organs).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select aria-label="Ca" value={filter.shift} onChange={(e) => filterBy({ shift: e.target.value })}>
          <option value="">Tất cả ca</option>
          {db.shifts.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id}
            </option>
          ))}
        </select>
        {!!opts.length && (
          <select
            aria-label="Trạng thái"
            value={filter.status}
            onChange={(e) => filterBy({ status: e.target.value })}
          >
            <option value="">Mọi trạng thái</option>
            {opts.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        )}
        {dates && (
          <div className="h-range">
            <input
              aria-label="Từ ngày"
              type="date"
              value={filter.from || (listTypes.includes(page) ? "" : today)}
              onChange={(e) => {
                const v = e.target.value;
                filterBy({
                  from: v,
                  to: !v ? "" : filter.to >= v && range(v, filter.to).length ? filter.to : v,
                });
              }}
            />
            <span>–</span>
            <input
              aria-label="Đến ngày"
              type="date"
              value={filter.to || (listTypes.includes(page) ? "" : today)}
              onChange={(e) => {
                const v = e.target.value;
                filterBy({
                  to: v,
                  from: !v ? "" : range(filter.from || today, v).length ? filter.from || today : v,
                });
              }}
            />
          </div>
        )}
        <button aria-label="Làm mới" onClick={() => void refresh()}>
          <RefreshCw size={15} />
        </button>
        {(chips.length > 0 || term) && (
          <button className="h-text" onClick={() => go(page)}>
            Bỏ lọc
          </button>
        )}
      </div>
      {!!chips.length && (
        <div className="h-wrap">
          {chips.map(([k, v]) => (
            <button
              key={k}
              className="h-chip"
              onClick={() => filterBy(["from", "to"].includes(k) ? { from: "", to: "" } : { [k]: "" })}
            >
              {k === "org"
                ? organs[v as keyof typeof organs]
                : k === "kind"
                  ? kinds[v as keyof typeof kinds]
                  : k === "from"
                    ? "Từ " + stamp(v)
                    : k === "to"
                      ? "Đến " + stamp(v)
                      : v}
              <X size={12} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function Switcher() {
  const { db, change, me } = useHr();
  return (
    <Drawer title="Chọn người dùng thử">
      <p>Thử quy trình với hồ sơ giả trên cùng trình duyệt. Việc đổi người không phải đăng nhập thật.</p>
      {db.employees
        .filter((e) => e.active)
        .map((p) => (
          <button
            type="button"
            className="h-line"
            aria-pressed={me.id === p.id}
            key={p.id}
            onClick={() => change(p.id)}
          >
            <Avatar p={p} />
            <div>
              <b>{p.name}</b>
              <small>
                {p.id} · {p.title}
              </small>
            </div>
            <span>{roles[roleOf(p.id)]}</span>
          </button>
        ))}
    </Drawer>
  );
}
function SearchView() {
  const { staff, show, go, role, forms, label } = useHr();
  const [q, set] = useState("");
  const test = (x: string) => fold(x).includes(fold(q));
  return (
    <Drawer title="Tìm kiếm">
      <input
        aria-label="Tìm kiếm chung"
        type="search"
        placeholder="Tên, mã nhân viên, chức năng, loại đơn…"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <h3>Chức năng</h3>
      {(Object.keys(screens) as Page[])
        .filter((p) => allowed(p, role) && test(screens[p]))
        .slice(0, 7)
        .map((p) => (
          <button type="button" key={p} onClick={() => go(p)}>
            {screens[p]}
          </button>
        ))}
      <h3>Nhân sự</h3>
      {staff
        .filter((p) => test(p.name + " " + p.id + " " + p.code))
        .slice(0, 8)
        .map((p) => (
          <button type="button" key={p.id} onClick={() => show({ type: "staff", id: p.id })}>
            {p.name} · {p.id}
          </button>
        ))}
      <h3>Đơn từ</h3>
      {forms
        .filter((f) => test(kinds[f.kind] + " " + label(f.employee)))
        .slice(0, 8)
        .map((f) => (
          <button
            type="button"
            key={f.id}
            onClick={() => show({ type: f.status === "Nháp" ? "form" : "thread", id: f.id })}
          >
            {kinds[f.kind]} · {label(f.employee)}
          </button>
        ))}
    </Drawer>
  );
}
function Alerts() {
  const { db, time, me, show, go, today } = useHr();
  const { missed, gaps, waiting, evidence, months, journal, count } = alertsFor(db, me.id, time);
  return (
    <Drawer title="Thông báo">
      <button type="button" onClick={() => show({ type: "preferences" })}>
        <Settings2 size={16} /> Nhắc nhở thông minh
      </button>
      {journal.map((j) => (
        <button type="button" key={j.id} onClick={() => show({ type: "journal", day: today })}>
          {j.project} · Bổ sung nhật ký {j.item}
        </button>
      ))}
      {missed.map((r) => (
        <button
          key={r.p.id}
          type="button"
          onClick={() => show({ type: "day", day: today, employee: r.p.id })}
        >
          {r.p.name} · Đã hết ca, chưa có mốc Ra hợp lệ
        </button>
      ))}
      {gaps.map((j) => (
        <button key={j.id} type="button" onClick={() => show({ type: "projects", id: j.project })}>
          {j.project} · Có người nghỉ, kiểm tra bàn giao {j.item}
        </button>
      ))}
      {count === 0 && <Empty>Chưa có thông báo.</Empty>}
      {months.map((m) => (
        <button type="button" key={m} onClick={() => go("summary", bounds(m))}>
          Xác nhận bảng công · {m}
        </button>
      ))}
      {waiting.map((f) => (
        <button type="button" key={f.id} onClick={() => show({ type: "thread", id: f.id })}>
          {lateApproval(f, time) ? "Quá 24 giờ · " : ""}
          {kinds[f.kind]} · {f.status} · {stamp(f.from)}
        </button>
      ))}
      {evidence.map((v) => (
        <button type="button" key={v.id} onClick={() => show({ type: "review", id: v.id })}>
          Mốc cần xem · {stamp(v.day)} {v.time}
        </button>
      ))}
    </Drawer>
  );
}
function Popups({ item }: { item: Overlay }) {
  const { db, staff, month, show, today, role } = useHr();
  switch (item.type) {
    case "staff":
      return <StaffDetail />;
    case "assignment":
    case "shift":
      return <ShiftForm />;
    case "import":
      return <ImportWizard3Step />;
    case "projects":
      return <ProjectHub />;
    case "journal":
      return <Journal />;
    case "batches":
      return <BatchHistory />;
    case "reconcile":
      return <Reconcile />;
    case "groups":
      return <RequestGroups />;
    case "form":
      return <RequestForm />;
    case "thread": {
      const f = db.forms.find((f) => f.id === item.id);
      return f ? <Thread f={f} /> : null;
    }
    case "map":
      return <TeamMap />;
    case "punch":
      return <PunchForm />;
    case "review":
      return <Review />;
    case "day":
      return <DayDetail />;
    case "period":
      return <PeriodDialog />;
    case "settings":
      return <PolicyEditor key={item.id} />;
    case "preferences":
    case "bin":
    case "binDraft":
      return <PersonalSettings />;
    case "schedule":
      return <ScheduleForm />;
    case "roles":
      return <Switcher />;
    case "search":
      return <SearchView />;
    case "alerts":
      return <Alerts />;
    case "menu":
      return (
        <Drawer title="Ứng dụng Nhân sự">
          <button type="button" className="h-menu-search" onClick={() => show({ type: "search" })}>
            <Search size={17} /> Tìm kiếm
          </button>
          <Navigation />
        </Drawer>
      );
    case "calendar": {
      const p = staff.find((e) => e.id === item.employee);
      const locked = db.periods[month];
      if (!p && role === "accountant" && locked?.locked) {
        const row = locked.rows.find((r) => r.id === item.employee);
        return (
          <Drawer title="Công đã khóa">
            {row && (
              <p>
                {row.name} · {row.credit} công · {row.minutes} phút
              </p>
            )}
          </Drawer>
        );
      }
      return p ? (
        <Drawer title={p.name + " · " + month}>
          {range(month + "-01", endMonth(month)).map((d) => {
            const r = workday(db, p, d, today);
            return (
              <button
                className="h-line"
                type="button"
                key={d}
                onClick={() => show({ type: "day", employee: p.id, day: d })}
              >
                <b>{stamp(d)}</b>
                <div>
                  {r.arrive || "—"} – {r.depart || "—"}
                </div>
                <Badge text={r.status} />
              </button>
            );
          })}
        </Drawer>
      ) : null;
    }
  }
}
function MainView() {
  const { page, role } = useHr();
  if (!allowed(page, role)) return <Empty>Bạn chưa có quyền xem mục này.</Empty>;
  switch (page) {
    case "home":
      return <Home />;
    case "people":
      return <People />;
    case "shifts":
    case "assign":
    case "roster":
      return <Shifts />;
    case "logs":
    case "detail":
      return <Detail />;
    case "summary":
      return <TimesheetSummaryTable />;
    case "requests":
    case "approval":
    case "plan":
    case "registration":
    case "leaves":
      return <Requests />;
    case "reports":
    case "schedule":
      return (
        <>
          {page === "reports" && (
            <>
              <AttendanceInsights />
              <Resources />
            </>
          )}
          <Reports />
        </>
      );
    case "settings":
      return <SettingsHub palette={<Palette />} />;
    case "devices":
    case "audit":
      return <Settings />;
    case "punch":
      return <AttendanceCalendarMobile />;
    case "profile":
      return <Profile />;
  }
}
function Palette() {
  const names = [
    "Navy",
    "Xanh hoàng gia",
    "Xanh điện",
    "Đại dương",
    "Champagne",
    "Trắng pha xanh",
    "Tím lam",
    "Đỏ VinaKIN",
    "Hoàn thành",
    "Chờ xử lý",
    "Cảnh báo",
    "Nghỉ phép",
    "Công tác",
    "Đã khóa",
    "Xanh sáng",
    "Bạc hà",
    "Ánh vàng",
    "Ánh tím",
    "Xanh đêm",
    "Nhôm kính",
  ];
  const colors = [
    "navy",
    "royal",
    "blue",
    "ocean",
    "gold",
    "snow",
    "violet",
    "cta",
    "good",
    "wait",
    "bad",
    "leave",
    "azure",
    "slate",
    "cyan",
    "mint",
    "shine",
    "aurora",
    "deep",
    "glass",
  ];
  return (
    <details className="h-box h-pad">
      <summary>Bảng màu chuyển sắc · 20 mẫu VinaKIN</summary>
      <div className="hx-palette">
        {colors.map((k, i) => (
          <div key={k}>
            <i style={{ background: "var(--hx-" + k + ")" }} />
            <small>
              G{String(i + 1).padStart(2, "0")} · {names[i]}
            </small>
          </div>
        ))}
      </div>
    </details>
  );
}
const mobile = [
  ["punch", "Chấm công", Clock3],
  ["requests", "Đơn từ", FileText],
  ["approval", "Phê duyệt", CheckCheck],
  ["profile", "Cá nhân", UserRound],
] as const;
function PageHeader() {
  const { page, db, me, today, selected, filter, hr, role, forms, go, show, from, to } = useHr();
  const own = page === "punch" || page === "profile";
  const pending = forms.filter((f) => f.status === "Chờ duyệt").length;
  const count = selected.filter((p) => !filter.shift || filter.shift === p.shift).length;
  const dates = from === to ? stamp(from) : stamp(from) + " – " + stamp(to);
  const descriptions: Partial<Record<Page, string>> = {
    people: count + " nhân viên đang làm · " + db.shifts.length + " ca làm việc",
    home: count + " nhân viên · " + pending + " đơn chờ duyệt",
    summary: "Xác nhận, chốt và đối chiếu công theo tháng",
    reports: "Theo dõi ngày công và tình trạng đi làm theo đơn vị",
    schedule: "Quản lý lịch gửi báo cáo mẫu",
    settings: "Quy định mẫu cho văn phòng, kho xưởng và đội công trình",
    audit: "Theo dõi thao tác và thời gian thay đổi",
    devices: "Mỗi nhân viên đăng ký một thiết bị",
    shifts: db.shifts.length + " ca làm việc",
  };
  const summary =
    descriptions[page] ??
    (listTypes.includes(page)
      ? forms.length + " đơn trong phạm vi xem · " + pending + " chờ duyệt"
      : "Kỳ xem · " + dates);
  const Icon = section(page)?.[1] ?? CalendarDays;
  if (own)
    return (
      <div className="h-row h-title">
        <h2>{page === "punch" ? "Ca hôm nay" : "Hồ sơ của tôi"}</h2>
        <ExcelTools compact />
        {page === "punch" && (
          <button className="h-text" onClick={() => go("logs")}>
            Lịch sử
            <ChevronRight size={15} />
          </button>
        )}
      </div>
    );
  return (
    <>
      <div className="h-tools">
        {["home", "logs", "detail", "reports"].includes(page) && <ViewMap />}
        <ExcelTools />
        {page === "home" && (
          <button onClick={() => show({ type: "groups" })}>
            <Plus size={16} />
            Tạo đơn
          </button>
        )}
        <span>Vai trò</span>
        <button onClick={() => show({ type: "roles" })} aria-label="Chọn người dùng thử">
          {roles[role]}
          <ChevronDown size={15} />
        </button>
      </div>
      <section className="hero">
        <div>
          <span className="progress-note">
            <Icon size={15} />
            {page === "home" ? dates : stamp(today)}
          </span>
          <h2>{page === "home" ? "Tổng quan chấm công" : screens[page]}</h2>
          <p>{summary}</p>
        </div>
        {page === "home" && (
          <button className="customer-button primary h-main" onClick={() => go("punch")}>
            <Clock3 size={16} />
            Chấm công
          </button>
        )}
        {page === "people" && (
          <button
            className="customer-button primary h-main"
            onClick={() => show(hr ? { type: "staff" } : { type: "staff", id: me.id })}
          >
            {hr ? (
              <>
                <Plus size={16} />
                Thêm nhân sự
              </>
            ) : (
              "Hồ sơ của tôi"
            )}
          </button>
        )}
        <div className="mascot" aria-hidden="true" />
      </section>
    </>
  );
}
function Shell() {
  const { page, db, time, role, go, show, me, portable, present, presenting, overlay, info, notice } =
    useHr();
  const [compact, collapse] = useSetting("vk.crm.mini", "1", "0");
  const [preference, toggle] = useTheme(true);
  const light = preference && !present;
  useEffect(() => {
    function hotkey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !overlay) {
        e.preventDefault();
        show({ type: "search" });
      }
      if (e.key === "Escape" && present && !overlay) presenting(false);
    }
    document.addEventListener("keydown", hotkey);
    return () => document.removeEventListener("keydown", hotkey);
  }, [overlay, present, presenting, show]);
  const active = section(page),
    showTools = !["punch", "profile", "settings", "audit", "devices", "schedule"].includes(page);
  const { count } = alertsFor(db, me.id, time);
  return (
    <div
      className={"shell hr " + (light ? "light" : "executive")}
      data-dark={!light}
      data-compact={compact}
      data-present={present}
    >
      <LauncherMenu hr portable={portable} light={light} />
      <aside className="h-aside">
        <div className="brand h-brand">
          {!compact && (
            <>
              <span className="brand-logo" aria-hidden="true" />
              VinaKIN
            </>
          )}
          <LauncherButton />
        </div>
        <Navigation key={page} compact={compact} expand={collapse} />
        <button
          className="h-collapse"
          aria-label={compact ? "Mở rộng menu" : "Thu gọn menu"}
          onClick={collapse}
        >
          {compact ? (
            <PanelLeftOpen size={17} />
          ) : (
            <>
              <PanelLeftClose size={17} />
              Thu gọn menu
            </>
          )}
        </button>
      </aside>
      <div className="h-body">
        <header className="bar h-top">
          <button className="h-menu" aria-label="Menu" onClick={() => show({ type: "menu" })}>
            <Menu size={20} />
          </button>
          <div className="h-crumb">
            <span>Nhân sự</span>
            <ChevronRight size={14} />
            <h1>{page === "people" ? "Danh sách nhân viên" : screens[page]}</h1>
          </div>
          <button className="h-find" aria-label="Tìm kiếm" onClick={() => show({ type: "search" })}>
            <Search size={16} />
            <span>Tìm nhân viên, đơn từ…</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div className="h-launch">
            <LauncherButton />
          </div>
          <button className="h-present" onClick={() => presenting(!present)}>
            <Monitor size={16} />
            {present ? "Thoát trình bày" : "Trình bày"}
          </button>
          <a className="h-short" title="CRM Kinh doanh" href={portable ? "business.html" : "/crm/workspace"}>
            <BriefcaseBusiness size={17} />
          </a>
          <a className="h-short" title="VINAKIN CHAT" href={portable ? "chat.html" : "/crm/chat"}>
            <MessagesSquare size={17} />
          </a>
          {!present && <ThemeButton light={light} toggle={toggle} className="theme" />}
          <button className="h-notify" aria-label="Thông báo" onClick={() => show({ type: "alerts" })}>
            <Bell size={17} />
            {count > 0 && <i>{count}</i>}
          </button>
          {!present && allowed("settings", role) && (
            <button
              type="button"
              className="vk-open-settings"
              aria-label="Mở thiết lập nhân sự"
              aria-current={active === settingsGroup ? "location" : undefined}
              title="Thiết lập nhân sự"
              onClick={() => go("settings")}
            >
              <SettingsIcon size={21} aria-hidden="true" />
            </button>
          )}
          <button className="h-account" aria-label="Chuyển vai trò" onClick={() => show({ type: "roles" })}>
            <Avatar p={me} />
          </button>
        </header>
        <main className="h-mainarea">
          {allowed(page, role) && <PageHeader />}
          {showTools && allowed(page, role) && (
            <>
              <Metrics />
              <FilterBar key={page} />
            </>
          )}
          {page !== "settings" && active && active[2].length > 1 && (
            <div className="h-tabs h-switch">
              {active[2]
                .filter((k) => allowed(k, role))
                .map((k) => (
                  <button key={k} aria-pressed={k === page} onClick={() => go(k)}>
                    {screens[k]}
                  </button>
                ))}
            </div>
          )}

          {info && !overlay && (
            <div className="h-note h-row" role="status">
              {info}
              <button onClick={() => notice("")} aria-label="Đóng thông báo">
                <X size={16} />
              </button>
            </div>
          )}
          <MainView key={page} />
          <footer>Bản xem thử · Chỉ nhập dữ liệu giả · Lưu trên trình duyệt này</footer>
        </main>
      </div>
      <nav aria-label="Điều hướng điện thoại" className="h-mobile">
        {mobile.map(([k, label, Icon]) => (
          <button key={k} aria-current={page === k ? "page" : undefined} onClick={() => go(k)}>
            <Icon size={21} />
            {label}
          </button>
        ))}
      </nav>
      {overlay && <Popups key={overlay.type + (overlay.id ?? "")} item={overlay} />}
    </div>
  );
}
function Ready({
  snapshot,
  set,
  initial,
  portable,
}: {
  snapshot: Snapshot;
  set: (v: Snapshot) => void;
  initial: Page;
  portable: boolean;
}) {
  const model = useModel(snapshot, set, initial, portable);
  return (
    <Context.Provider value={model}>
      <Shell />
    </Context.Provider>
  );
}
export default function HrShell({ portable = false, start }: { portable?: boolean; start?: Page }) {
  const [snapshot, set] = useState<Snapshot>(),
    [error, fail] = useState(false);
  useEffect(() => {
    let active = true;
    persist()
      .then((r) => {
        if (active) set(r);
      })
      .catch(() => {
        if (active) fail(true);
      });
    if (portable && location.protocol !== "file:" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("./hr-sw.js", { scope: "./hr.html" }).catch(() => undefined);
    return () => {
      active = false;
    };
  }, [portable]);
  if (error)
    return (
      <div className="h-loading" role="alert">
        Không thể mở dữ liệu. Kiểm tra quyền lưu trữ của trình duyệt rồi tải lại.
      </div>
    );
  if (!snapshot)
    return (
      <div className="h-loading" role="status">
        Đang mở Nhân sự…
      </div>
    );
  return (
    <Ready
      snapshot={snapshot}
      set={set}
      portable={portable}
      initial={start ?? (innerWidth < 768 ? "punch" : "home")}
    />
  );
}
