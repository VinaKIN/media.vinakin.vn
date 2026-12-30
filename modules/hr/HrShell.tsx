"use client";
import { SystemLine, useSystemFeed } from "../../shared/ui/SystemNotices";
import { ReportExplorer } from "./ReportExplorer";
import { PeriodOverview } from "./PeriodOverview";
import { AnnualPanel } from "./AnnualPanel";
import { VacationPanel } from "./VacationPanel";
import { plannedDays, reminderDue, invitedPlan } from "./logic/vacations";
import { useEffect, useId, useState } from "react";
import { useTheme, useSetting } from "@/components/crm/Appearance";
import { SuiteBrand, HeaderTools } from "@/components/crm/SuiteHeader";
import { LauncherMenu } from "@/components/crm/Launcher";
import {
  BarChart3,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileText,
  LayoutDashboard,
  Menu,
  MessagesSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  Settings2,
  SlidersHorizontal,
  Tags,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { organs, kinds, roles, type Role } from "./types";
import { persist, type Snapshot } from "./storage";
import { DeviceList } from "./OperationsPanel";
import { usable, grants } from "./logic/access";
import { vietnam, lateApproval, endMonth, range, roleOf, stamp, workday } from "./logic/calendar";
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
import { RoundPanel } from "./RoundPanel";
import { People, StaffDetail, Shifts, ShiftForm } from "./Employees";
import { SettingsHub, PersonalSettings } from "./SettingsHub";
import { PolicyEditor } from "./PolicyEditor";
import { alertsFor } from "./logic/settings";
import { formMessage } from "./Templates";
import { fillTemplate } from "./template-options";
import { rulesOn } from "./logic/rules";
import { Profile, Reports, ScheduleForm } from "./Reports";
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
  ["Quản lý đơn", ClipboardCheck, ["requests", "approval", "leaves", "otYear", "plan"]],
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
function allowed(page: Page, role: Role, hidden?: string[]) {
  if (hidden?.includes(page) && page !== "settings") return false;
  if (["settings", "audit", "schedule"].includes(page)) return ["hr", "director"].includes(role);
  if (page === "approval") return role !== "employee";
  if (page === "devices") return ["hr", "director", "manager"].includes(role);
  return true;
}
function Navigation({ compact = false, expand }: { compact?: boolean; expand?: () => void }) {
  const { go, page, role, portable, db } = useHr();
  const prefix = useId();
  const [openGroup, setOpenGroup] = useState<Page | null>(() => section(page)?.[2][0] ?? null);
  return (
    <>
      <nav className="h-nav" aria-label="Phân hệ">
        {nav.map(([label, Icon, pages]) => {
          const list = pages.filter((p) => allowed(p, role, db.system?.hidden)),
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
const listTypes = ["requests", "plan", "registration", "approval", "leaves", "otYear"];
function FilterBar({ inline = false }: { inline?: boolean }) {
  const [expanded, expand] = useState(false);
  const { db, page, filter, filterBy, term, search, go, refresh, today } = useHr();
  const opts =
    page === "people"
      ? ["Đang làm", "Đã nghỉ"]
      : listTypes.includes(page)
        ? [
            ...(page === "requests" ? ["Của tôi"] : []),
            "Nháp",
            "Chờ duyệt",
            "Đã duyệt",
            "Từ chối",
            "Đã rút",
            "Quá hạn duyệt",
          ]
        : page === "logs"
          ? ["Hợp lệ", "Chờ duyệt", "Đã duyệt", "Từ chối", "Ngoài bán kính GPS"]
          : page === "detail"
            ? [
                "Muộn hoặc sớm",
                "Đi muộn",
                "Nghỉ",
                "Thiếu mốc",
                "Chưa có mốc",
                "Chờ duyệt",
                "Đủ mốc",
                "Đối chiếu",
                "Có mốc vào",
                "Nghỉ cả ca",
              ]
            : [];
  const dates = !["people", "shifts", "summary", "leaves", "otYear"].includes(page);
  const chips = Object.entries(filter).filter(([, v]) => !!v);
  return (
    <div className="h-stack h-filters">
      {!inline && (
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
      )}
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
  const { db, change, me, overlay, today } = useHr();
  return (
    <Drawer title="Chọn người dùng thử">
      <p>Thử quy trình với hồ sơ giả trên cùng trình duyệt. Việc đổi người không phải đăng nhập thật.</p>
      {db.employees
        .filter((e) => usable(db, e.id, today) && (!overlay?.id || roleOf(e.id) === overlay.id))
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
  const { staff, show, go, role, forms, label, db } = useHr();
  const [q, set] = useState("");
  const test = (x: string) => fold(x).includes(fold(q));
  return (
    <Drawer title="Tìm kiếm">
      <input
        data-search-focus
        aria-label="Tìm kiếm chung"
        type="search"
        placeholder="Tên, mã nhân viên, chức năng, loại đơn…"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <h3>Chức năng</h3>
      {(Object.keys(screens) as Page[])
        .filter((p) => allowed(p, role, db.system?.hidden) && test(screens[p]))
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
  const { missed, gaps, waiting, evidence, months, journal, reminders, count, smart, changes } = alertsFor(
    db,
    me.id,
    time,
  );
  return (
    <Drawer title="Thông báo">
      <SystemLine actor={me.id}/>
      <button type="button" onClick={() => show({ type: "preferences" })}>
        <Settings2 size={16} /> Nhắc nhở thông minh
      </button>
      {db.leaveRounds
        ?.filter(
          (r) =>
            r.state === "open" &&
            r.deadline > vietnam(time) &&
            invitedPlan(r, me) &&
            !r.rows.some((x) => x.employee === me.id),
        )
        .map((r) => (
          <button key={r.id} onClick={() => go("plan")}>
            Chưa đăng ký kế hoạch nghỉ · {r.year}
          </button>
        ))}
      {plannedDays(db, me, today, "9999-12-31")
        .filter((r) => r.planned && !r.actual && reminderDue(db, me, r.day, today))
        .map((x) => (
          <button key={x.day} onClick={() => show({ type: "form", kind: "NGHI_PHEP", day: x.day })}>
            Sắp nghỉ · {stamp(x.day)} · Lập đơn
          </button>
        ))}
      {changes.map((c) => (
        <button type="button" key={c.id} onClick={() => go("devices")}>
          Yêu cầu đổi máy · {c.name}
        </button>
      ))}
      {smart.map((t) => (
        <button
          key={t.key}
          type="button"
          onClick={() =>
            t.id
              ? show({ type: "thread", id: t.id })
              : t.holiday && me.id === "VNK03"
                ? go("settings", { status: "leave" })
                : show({ type: "day", employee: t.person, day: t.day })
          }
        >
          {t.text}
        </button>
      ))}
      {reminders.map((t) => (
        <button key={t} type="button" onClick={() => go("punch")}>
          {t}
        </button>
      ))}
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
          {r.p.name} · {db.templates?.messages.missing ?? "Đã hết ca, chưa có mốc Ra hợp lệ"}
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
          {db.templates?.messages.confirm
            ? fillTemplate(db.templates.messages.confirm, { ky_cong: m })
            : "Xác nhận bảng công · " + m}
        </button>
      ))}
      {waiting.map((f) =>
        f.peer === me.id && f.exchange && !f.exchange.acceptedAt ? (
          <button key={f.id} type="button" onClick={() => go("requests")}>
            Lời mời đổi ca · {stamp(f.from)}
          </button>
        ) : (
          <button type="button" key={f.id} onClick={() => show({ type: "thread", id: f.id })}>
            {f.recall?.state === "pending"
              ? "Chờ duyệt thu hồi · "
              : f.filedBy && f.employee === me.id
                ? "Đơn lập hộ · "
                : lateApproval(f, time)
                  ? "Quá hạn · "
                  : ""}
            {(["Đã duyệt", "Chờ duyệt", "Từ chối"].includes(f.status) && formMessage(f, db.templates)) ||
              [kinds[f.kind], f.status, stamp(f.from)].join(" · ")}
          </button>
        ),
      )}
      {evidence.map((v) => (
        <button type="button" key={v.id} onClick={() => show({ type: "review", id: v.id })}>
          {db.reviews.find((x) => x.id === v.id)
            ? db.reviews.find((x) => x.id === v.id)?.accept
              ? "Đã công nhận"
              : "Từ chối · Xem để giải trình"
            : db.proofNotes?.findLast((x) => x.id === v.id)?.request
              ? "Cần bổ sung"
              : "Mốc cần xem"}{" "}
          · {stamp(v.day)} {v.time}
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
      if (role === "employee" && p && !rulesOn(db, p, today).options.detail)
        return <Drawer title="Bảng công chi tiết">Đã tắt xem chi tiết cá nhân.</Drawer>;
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
  const { page, role, db, me, today, filter } = useHr();
  const area = (
    {
      punch: "Mốc công",
      logs: "Mốc công",
      requests: "Đơn từ",
      approval: "Đơn từ",
      leaves: "Đơn từ",
      otYear: "Đơn từ",
      plan: "Đơn từ",
      detail: "Bảng công",
      summary: "Bảng công",
      people: "Hồ sơ",
      shifts: "Danh mục ca",
      assign: "Phân ca",
      roster: "Phân ca",
      registration: "Phân ca",
      devices: "Thiết bị",
      audit: "Nhật ký",
      schedule: "Lịch báo cáo",
    } as Partial<Record<Page, string>>
  )[page];
  if (!allowed(page, role, db.system?.hidden) || (area && !grants(db, me.id, area, "Xem")))
    return <Empty>Bạn chưa có quyền xem mục này.</Empty>;
  if (page === "devices" && role === "manager") return <DeviceList />;
  const { options } = rulesOn(db, me, today);
  if (
    role === "employee" &&
    ((page === "detail" && !options.detail) ||
      (["roster", "shifts"].includes(page) && !options.roster) ||
      (page === "registration" && !options.register))
  )
    return <Empty>Mục này đang tắt theo quy định của đơn vị.</Empty>;
  switch (page) {
    case "home":
      if (!grants(db, me.id, "Bảng công", "Xem")) return <Empty>Bạn chưa có quyền xem bảng công.</Empty>;
      return (
        <>
          <Home />
          <PeriodOverview key={me.id} />
          <Metrics />
        </>
      );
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
    case "registration":
      return (
        <>
          <RoundPanel />
          <Requests />
        </>
      );
    case "approval":
    case "requests":
      return <Requests />;
    case "plan":
      return <VacationPanel />;
    case "otYear":
      return <AnnualPanel />;
    case "leaves":
      return (
        <>
          <AnnualPanel />
          <Requests />
        </>
      );
    case "reports":
    case "schedule":
      return (
        <>
          {page === "reports" && (
            <>
              <ReportExplorer key={me.id + ":" + page + ":" + filter.status} />
              <AttendanceInsights />
              <Resources />
            </>
          )}
          <Reports />
        </>
      );
    case "settings":
    case "devices":
    case "audit":
      return <SettingsHub palette={<Palette />} />;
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
  ["home", "Tổng quan", LayoutDashboard],
  ["punch", "Chấm công", Clock3],
  ["calendar", "Lịch công", CalendarDays],
  ["requests", "Đơn từ", FileText],
  ["profile", "Cá nhân", UserRound],
] as const;
function ShiftHeader() {
  const { page, db, me, go, from, to, filter, role, show, today, leader } = useHr();
  const id = useId();
  const [filterOpen, expand] = useState(false);
  const personal = page === "punch";
  const calendar = personal && filter.status === "calendar";
  const desktopTeam = (role === "manager" || role === "hr") && filter.status !== "mine";
  const canPunch = allowed("punch", role, db.system?.hidden) && grants(db, me.id, "Mốc công", "Xem");
  const canRequest = allowed("requests", role, db.system?.hidden) && grants(db, me.id, "Đơn từ", "Thêm");
  const day = personal && !calendar ? today : from;
  const date = new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(day));
  return (
    <>
      <div className="cc-heading">
        <div>
          <h2>
            {calendar ? (
              "Lịch công"
            ) : personal ? (
              desktopTeam ? (
                <>
                  <span className="vk-desk-head">Theo dõi chấm công</span>
                  <span className="vk-phone-head">Ca của tôi</span>
                </>
              ) : (
                "Ca của tôi"
              )
            ) : page === "home" ? (
              "Tổng quan chấm công"
            ) : (
              "Đối chiếu chấm công"
            )}
          </h2>
          <span>
            <CalendarDays size={15} />
            {(personal && !calendar) || from === to ? date : stamp(from) + " – " + stamp(to)}
          </span>
        </div>
        <div className="cc-actions">
          {!personal && (
            <button
              type="button"
              className="cc-filter"
              aria-label="Bộ lọc"
              aria-expanded={filterOpen}
              aria-controls="cc-conditions"
              onClick={() => expand(!filterOpen)}
            >
              <Tags size={16} />
              <span>Bộ lọc</span>
              {Object.values(filter).some(Boolean) && <i aria-label="Đang lọc" />}
            </button>
          )}
          <button type="button" popoverTarget={id}>
            <SlidersHorizontal size={16} />
            Công cụ
            <ChevronDown size={14} />
          </button>
          <div
            popover="auto"
            id={id}
            className="cc-tools"
            aria-label="Công cụ chấm công"
            onClick={(e) => {
              if ((e.target as Element).closest("button")) e.currentTarget.hidePopover();
            }}
          >
            {personal && (role === "manager" || role === "hr") && (calendar || filter.status === "mine") && (
              <button className="vk-desk-head" onClick={() => go("punch")}>
                <UsersRound size={16} />
                Đối chiếu theo ca
              </button>
            )}
            {canPunch && <ViewMap />}
            <ExcelTools />
            {personal && canPunch && allowed("logs", role, db.system?.hidden) && (
              <button onClick={() => go("logs")}>
                <Clock3 size={16} />
                Lịch sử
              </button>
            )}
            {!personal && canRequest && (
              <button onClick={() => show({ type: "groups" })}>
                <Plus size={16} />
                Tạo đơn
              </button>
            )}
            {page === "home" &&
              leader &&
              allowed("detail", role, db.system?.hidden) &&
              grants(db, me.id, "Bảng công", "Xem") && (
                <button onClick={() => go("detail", filter)}>
                  <ClipboardCheck size={16} />
                  Bảng công chi tiết
                </button>
              )}
            <button onClick={() => show({ type: "roles" })}>
              <UserRound size={16} />
              {roles[role]} · Đổi vai trò
            </button>
          </div>
          {personal
            ? canRequest && (
                <button className="cc-primary" onClick={() => show({ type: "groups" })}>
                  <Plus size={17} />
                  Tạo đơn
                </button>
              )
            : canPunch && (
                <button className="cc-primary" onClick={() => go("punch", { status: "mine" })}>
                  <Clock3 size={17} />
                  Chấm công
                </button>
              )}
        </div>
      </div>
      {!personal && (
        <div id="cc-conditions" hidden={!filterOpen}>
          <FilterBar inline />
        </div>
      )}
    </>
  );
}
function PageHeader() {
  const { page, db, me, today, selected, filter, hr, role, forms, show, from, to } = useHr();
  if (page === "home" || page === "detail" || page === "punch") return <ShiftHeader key={page} />;
  const pending = forms.filter((f) => f.status === "Chờ duyệt").length;
  const count = selected.filter((p) => !filter.shift || filter.shift === p.shift).length;
  const dates = from === to ? stamp(from) : stamp(from) + " – " + stamp(to);
  const descriptions: Partial<Record<Page, string>> = {
    people: count + " nhân viên đang làm · " + db.shifts.length + " ca làm việc",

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
  if (page === "profile")
    return (
      <div className="h-row h-title">
        <h2>Hồ sơ của tôi</h2>
        <ExcelTools compact />
      </div>
    );
  return (
    <>
      <div className="h-tools">
        {["home", "logs", "detail", "reports"].includes(page) && <ViewMap />}
        <ExcelTools />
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
            {stamp(today)}
          </span>
          <h2>{screens[page]}</h2>
          <p>{summary}</p>
        </div>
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
  const { page, db, time, role, go, show, me, portable, present, presenting, overlay, info, notice, filter } =
    useHr();
  const [compact, collapse] = useSetting("vk.crm.mini", "1", "0");
  const [light, toggle] = useTheme();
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
  const count = alertsFor(db, me.id, time).count+useSystemFeed(me.id).unread.length;
  return (
    <div
      className={"shell hr " + (light ? "light" : "executive")}
      data-page={page}
      data-dark={!light}
      data-compact={compact}
      data-present={present}
    >
      <LauncherMenu hr portable={portable} light={light} />
      <header className="bar h-top vn-head">
        <SuiteBrand>
          <h1>
            {["home", "detail"].includes(page)
              ? "Chấm công"
              : page === "people"
                ? "Danh sách nhân viên"
                : screens[page]}
          </h1>
          <button className="vn-nav" aria-label="Menu" onClick={() => show({ type: "menu" })}>
            <Menu size={17} />
          </button>
        </SuiteBrand>
        <HeaderTools
          center={present ? undefined : portable ? "settings.html" : "/settings"}
          light={light}
          toggle={toggle}
          search={{ label: "Tìm nhân viên, đơn từ…", run: () => show({ type: "search" }) }}
          present={{ label: present ? "Thoát trình bày" : "Trình bày", run: () => presenting(!present) }}
          create={
            !present && allowed("requests", role, db.system?.hidden)
              ? { label: "Tạo đơn", run: () => show({ type: "groups" }) }
              : undefined
          }
          bell={
            <button
              className="vn-bell"
              aria-label="Thông báo"
              title="Thông báo"
              onClick={() => show({ type: "alerts" })}
            >
              <Bell size={19} />
              {count > 0 && <em>{count > 99 ? "99+" : count}</em>}
            </button>
          }
          settings={
            !present && allowed("settings", role, db.system?.hidden)
              ? { label: "Mở thiết lập nhân sự", run: () => go("settings") }
              : undefined
          }
          account={
            <button
              className="vn-account"
              title={me.name}
              aria-label="Chuyển vai trò"
              onClick={() => show({ type: "roles" })}
            >
              <Avatar p={me} />
            </button>
          }
          extras={
            <>
              <a href={portable ? "business.html" : "/crm/workspace"}>
                <BriefcaseBusiness size={17} />
                CRM Kinh doanh
              </a>
              <a href={portable ? "chat.html" : "/crm/chat"}>
                <MessagesSquare size={17} />
                VINAKIN CHAT
              </a>
            </>
          }
        />
      </header>
      <aside className="h-aside">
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
        <main className="h-mainarea">
          {me.id !== "VNK03" && !["home", "detail", "punch"].includes(page) && (
            <div className="h-note h-row">
              <b>Đang xem thử · {roles[role]}</b>
              <button type="button" onClick={() => show({ type: "roles" })}>
                Đổi người xem
              </button>
            </div>
          )}
          {allowed(page, role, db.system?.hidden) && <PageHeader />}
          {showTools && page !== "home" && page !== "detail" && allowed(page, role, db.system?.hidden) && (
            <>
              <Metrics />
              <FilterBar key={page} />
            </>
          )}
          {page !== "settings" && active && active[2].length > 1 && (
            <div className="h-tabs h-switch">
              {active[2]
                .filter((k) => allowed(k, role, db.system?.hidden))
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
        {mobile
          .filter(([k]) => allowed(k === "calendar" ? "punch" : k, role, db.system?.hidden))
          .map(([k, label, Icon]) => (
            <button
              key={k}
              aria-current={
                (page === "punch" && filter.status === "calendar" ? "calendar" : page) === k
                  ? "page"
                  : undefined
              }
              onClick={() => (k === "calendar" ? go("punch", { status: "calendar" }) : go(k))}
            >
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
  if (!usable(model.db, sessionStorage.getItem("hr.actor") ?? model.me.id, model.today))
    return (
      <div className="h-loading" role="alert">
        Tài khoản đã tạm khóa hoặc ngừng làm việc.{" "}
        <button onClick={() => model.change("VNK03")}>Về tài khoản quản trị mẫu</button>
      </div>
    );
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
      initial={
        start ??
        (!snapshot.db.system?.hidden.includes("punch") &&
        (window.matchMedia("(max-width: 767px)").matches ||
          roleOf(sessionStorage.getItem("hr.actor") ?? "VNK03") === "employee" ||
          window.matchMedia("(display-mode: standalone)").matches ||
          (navigator as Navigator & { standalone?: boolean }).standalone)
          ? "punch"
          : "home")
      }
    />
  );
}
