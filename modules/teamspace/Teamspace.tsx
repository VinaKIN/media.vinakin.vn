"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarCheck,
  ContactRound,
  Eye,
  EyeOff,
  FileUp,
  Grid2X2,
  CircleHelp,
  Layers3,
  List,
  PanelsTopLeft,
  Plus,
  Settings2,
  Target,
  WalletCards,
  Boxes,
  Zap,
  Gauge,
  LayoutDashboard,
  FolderKanban,
  Inbox,
  ClipboardCheck,
  Bot,
  GitFork,
  ClipboardList,
  ListChecks,
  Workflow,
} from "lucide-react";
import {
  SuiteBrand,
  HeaderPanel,
  HeaderTools,
} from "../../components/crm/SuiteHeader";
import { Components } from "../payroll/Components";
import { LauncherMenu } from "../../components/crm/Launcher";
import { useTheme } from "../../components/crm/Appearance";
import { TaskMascot } from "../../components/crm/TaskMascot";
import { Add, Drawer, Importer, SettingsForm, type Context } from "./Forms";
import { Detail, Review } from "./Details";
import { Workspace, visible, type View, type Nav } from "./Workspace";
import { WorkMenu, groupTabs, QuickQuote } from "./flow/WorkMenu";
import { FlowDesk } from "./flow/FlowDesk";
import {
  dayAt,
  locked,
  names,
  schema,
  seed,
  type App,
  type Book,
} from "./logic/model";

const key = "vk.teamspace.preview.1";
function subscribe(fn: () => void) {
  window.addEventListener("popstate", fn);
  window.addEventListener("ts-view", fn);
  return () => {
    window.removeEventListener("popstate", fn);
    window.removeEventListener("ts-view", fn);
  };
}
const browse: Nav = (patch) => {
  const url = new URL(location.href);
  if("tab" in patch && patch.tab!=="components"){
    url.searchParams.delete("payFilter");
    url.searchParams.delete("catalog");
  }
  for (const [k, value] of Object.entries(patch)) {
    if (value) url.searchParams.set(k, value);
    else url.searchParams.delete(k);
  }
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event("ts-view"));
};
const initial = { people: "hr", workflow: "manager", payroll: "finance" };
const icons = {
  people: ContactRound,
  workflow: Workflow,
  payroll: WalletCards,
};
const primary = {
  people: "Thêm nhân viên",
  workflow: "Thêm nhiệm vụ",
  payroll: "Thêm dòng lương",
};
function read(today: string) {
  const raw = localStorage.getItem(key);
  return raw ? schema.parse(JSON.parse(raw)) : seed(today);
}
export function Teamspace({
  app,
  portable = false,
  labRole,
}: {
  app: App;
  portable?: boolean;
  labRole?: "finance"|"director";
}) {
  const [book, setBook] = useState<Book | null>(null);
  const [issue, setIssue] = useState("");
  useEffect(() => {
    function load() {
      try {
        setBook(read(dayAt(Date.now())));
        setIssue("");
      } catch {
        setIssue(
          "Không đọc được dữ liệu thử. Kiểm tra quyền lưu trên trình duyệt. Dữ liệu cũ vẫn được giữ.",
        );
      }
    }
    load();
    window.addEventListener("pageshow", load);
    return () => window.removeEventListener("pageshow", load);
  }, []);
  if (issue || !book)
    return (
      <div role="status" className="ts-blocked">
        {issue || "Đang mở " + names[app] + "…"}
      </div>
    );
  return <Shell labRole={labRole} app={app} portable={portable} b={book} update={setBook} />;
}
function Shell({
  labRole,
  app,
  portable,
  b,
  update,
}: {
  app: App;
  portable: boolean;
  labRole?: "finance"|"director";
  b: Book;
  update: (b: Book) => void;
}) {
  const [light, toggle] = useTheme();
  useEffect(() => {
    function find(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        const trigger =
          document.querySelector<HTMLButtonElement>(".ts .vn-find");
        if (trigger) {
          e.preventDefault();
          trigger.click();
        }
      }
    }
    document.addEventListener("keydown", find);
    return () => document.removeEventListener("keydown", find);
  }, []);
  const [today] = useState(() => dayAt(Date.now()));
  const url = useSyncExternalStore(
    subscribe,
    () => location.search,
    () => "",
  );
  const params = new URLSearchParams(url);
  const people = app === "people",
    work = app === "workflow",
    payroll = app === "payroll";
  const [unsaved, mark] = useState(false),
    [note, say] = useState(""),
    [error, warn] = useState(""),
    [masked, mask] = useState(true);
  useEffect(()=>{
    if (!payroll) return;
    function hide(){if(document.hidden) mask(true)}
    document.addEventListener('visibilitychange',hide);
    return ()=>document.removeEventListener('visibilitychange',hide)
  },[payroll]);
  const roles: Record<string, string> = people
    ? { hr: "Nhân sự" }
    : work
      ? {
          manager: "Quản lý",
          director: "Giám đốc",
          accounting: "Kế toán · Đề xuất",
        }
      : { finance: "Kế toán", director: "Giám đốc" };
  for (const p of b.staff.filter((p) => p.phase === 2))
    roles[p.id] = p.name + " · " + p.title;
  const role = labRole ?? (Object.hasOwn(roles, params.get("role") ?? "")
    ? params.get("role")!
    : initial[app]);
  const editor = role === initial[app];
  const period = /^20\d\d-(0[1-9]|1[0-2])$/.test(params.get("period") ?? "")
    ? params.get("period")!
    : today.slice(0, 7);
  const { ids, admin } = visible(b, app, role, period);
  const tabs = [
    ...(work
      ? [
          { id: "desk", title: "Bàn làm việc", Icon: LayoutDashboard },
          { id: "work", title: "Công việc", Icon: ListChecks },
          { id: "requests", title: "Đề xuất", Icon: ClipboardCheck },
          { id: "hub", title: "Trung tâm điều hành", Icon: LayoutDashboard },
          { id: "inbox", title: "Việc cần xử lý", Icon: Inbox },
          ...(editor
            ? [
                { id: "design", title: "Thiết kế quy trình", Icon: GitFork },
                { id: "runs", title: "Phiếu vận hành", Icon: ClipboardList },
              ]
            : []),
          { id: "ask", title: "Trợ lý VinaKIN", Icon: Bot },
          { id: "projects", title: "Hồ sơ công trình", Icon: FolderKanban },
        ]
      : []),
    {
      id: "list",
      title: people
        ? "Hồ sơ nhân viên"
        : work
          ? admin
            ? "Danh sách việc"
            : "Nhiệm vụ của tôi"
          : admin
            ? "Bảng lương kỳ"
            : "Phiếu của tôi",
      Icon: List,
    },
    ...(payroll && admin ? [{ id: "components", title: "Thành phần lương", Icon: Boxes }] : []),
    ...(!payroll && (admin || work)
      ? [
          {
            id: "board",
            title: people ? "Tiếp nhận" : "Bảng tiến độ",
            Icon: PanelsTopLeft,
          },
        ]
      : []),
    ...(work
      ? [
          { id: "goals", title: "Mục tiêu và KPI", Icon: Target },
          { id: "orders", title: "Quy trình đặt hàng", Icon: Boxes },
          ...(admin
            ? [{ id: "automation", title: "Tự động hóa", Icon: Zap }]
            : []),
          { id: "scores", title: "Điểm kỹ thuật", Icon: Gauge },
        ]
      : []),
  ];
  const tab =
    tabs.find((t) => t.id === params.get("tab")) ??
    tabs.find(
      (t) =>
        t.id ===
        (work
          ? role === "director"
            ? "hub"
            : role === "manager"
              ? "board"
              : role === "accounting"
                ? "requests"
                : "work"
          : "list"),
    )!;
  const view = params.get("view") ?? "";
  const catalog = payroll && tab.id === "components";
  const desk = work && ["desk", "projects"].includes(tab.id);
  const extra =
    work &&
    [
      "hub",
      "inbox",
      "design",
      "runs",
      "ask",
      "work",
      "requests",
      "board",
    ].includes(tab.id);
  const flow =
    desk ||
    extra ||
    (work && ["goals", "orders", "automation"].includes(tab.id));
  const inboxTask =
    work &&
    ["inbox", "work", "board"].includes(tab.id) &&
    b.tasks.some((t) => t.id === view);
  const side = work
    ? groupTabs(tabs, tab.id)
    : tabs.map((t) => ({ ...t, active: t.id === tab.id }));
  const metric = ["1", "2", "3"].includes(params.get("metric") ?? "")
    ? params.get("metric")!
    : "";
  const v: View = {
    role,
    period,
    view,
    q: params.get("q") ?? "",
    unit: params.get("unit") ?? "",
    metric,
    tab: tab.id,
    quick: params.get("quick") || "",
  };
  const closed = locked(b, period);
  const review = payroll && admin;
  const checked = b.checks[period]?.length ?? 0;
  const canAdd = editor && !(payroll && closed);
  const [helpOpen, setHelpOpen] = useState(false);
  const allowed =
    ids.includes(view) ||
    (view === "review" && review) ||
    (editor && view === "settings") ||
    (canAdd && ["new", "import"].includes(view));
  const titles: Record<string, string> = {
    new: primary[app],
    import: "Nhập dữ liệu",
    settings: "Thiết lập",
    review: "Đối soát 7 nguồn",
  };
  const title = Object.hasOwn(titles, view)
    ? titles[view]
    : people
      ? "Chi tiết nhân viên"
      : work
        ? "Chi tiết nhiệm vụ"
        : "Chi tiết lương";
  const link = (k: string) => (portable ? k + ".html" : "/" + k);
  useEffect(() => {
    if (!note || !flow) return;
    const timer = setTimeout(() => say(""), 3500);
    return () => clearTimeout(timer);
  }, [note, flow]);
  const clear = () => {
    mark(false);
    warn("");
  };
  const nav: Nav = (patch) => {
    if ("view" in patch) clear();
    say("");
    browse("view" in patch || "tab" in patch ? { quick: "", ...patch } : patch);
  };
  const close = () => nav({ view: "" });
  const open = (s: string) => nav({ view: s });
  const save: Context["save"] = async (next, message, newPeriod) => {
    const commit = () => {
      const current = localStorage.getItem(key);
      if ((current ? schema.parse(JSON.parse(current)).rev : 0) !== b.rev) {
        warn(
          "Dữ liệu đã đổi ở trang khác. Tải lại trang trước khi lưu để tránh ghi đè.",
        );
        return;
      }
      const safe = schema.parse({ ...next, rev: b.rev + 1 });
      localStorage.setItem(key, JSON.stringify(safe));
      update(safe);
      const added = view === "new" || view === "import";
      nav({
        view: "",
        ...(added ? { tab: "list", metric: "", q: "", unit: "" } : {}),
        ...(newPeriod ? { period: newPeriod } : {}),
      });
      say(message);
    };
    try {
      if (navigator.locks) await navigator.locks.request(key, commit);
      else commit();
    } catch {
      warn("Chưa lưu được. Kiểm tra dữ liệu và dung lượng lưu trên thiết bị.");
    }
  };
  const context: Context = {
    app,
    b,
    period,
    today,
    save,
    dirty: () => mark(true),
  };
  const Icon = icons[app];
  const notices = people
    ? b.staff.filter((p) => ids.includes(p.id) && p.phase < 2).length
    : work
      ? b.tasks.filter(
          (t) =>
            ids.includes(t.id) && t.stage < 3 && t.due < today && !t.cancel,
        ).length
      : 0;
  const find = () => {
    const focus = () => {
      const input = document.querySelector<HTMLInputElement>(
        "main input[type=search], main .w3-find",
      );
      if (!input) return false;
      input.focus();
      input.select();
      return true;
    };
    if (!focus()) {
      if (flow) {
        nav({ tab: "work", view: "", unit: "", metric: "" });
        requestAnimationFrame(focus);
        return;
      }
      nav({ tab: "list", metric: "" });
      requestAnimationFrame(focus);
    }
  };
  return (
    <div className={"shell ts" + (light ? " light" : "")}>
      <LauncherMenu showDock={!payroll} suite={app} portable={portable} light={light} />
      <header className="ts-head vn-head">
        <SuiteBrand href={link(app)}>
          <span>{names[app]}</span>
        </SuiteBrand>
        <HeaderTools
          center={portable ? "settings.html" : "/settings"}
          light={light}
          toggle={toggle}
          search={{
            label: catalog ? "Tìm tên hoặc mã thành phần…" : work
              ? extra
                ? "Tìm việc, phiếu, người phụ trách…"
                : desk
                  ? "Tìm công trình, việc, mã đơn…"
                  : tab.id === "goals"
                    ? "Tìm mục tiêu, người phụ trách…"
                    : tab.id === "automation"
                      ? "Tìm luồng hoặc mã phiếu…"
                      : tab.id === "orders"
                        ? "Tìm đơn, mã phiếu, báo giá…"
                        : "Tìm việc, báo giá, người nhận…"
              : "Tìm tên hoặc mã nhân viên…",
            run: find,
          }}
          create={catalog ? undefined :
            extra
              ? tab.id === "board" && editor
                ? {
                    label: "Thêm nhiệm vụ",
                    run: () =>
                      nav({
                        tab: "list",
                        unit: "",
                        metric: "",
                        q: "",
                        view: "new",
                      }),
                  }
                : undefined
              : desk
                ? editor
                  ? {
                      label: "Tạo phiếu",
                      run: () =>
                        nav({
                          tab: "orders",
                          unit: "",
                          metric: "",
                          q: "",
                          view: "new",
                        }),
                    }
                  : undefined
                : flow
                  ? editor
                    ? {
                        label:
                          tab.id === "goals"
                            ? "Tạo mục tiêu"
                            : tab.id === "orders"
                              ? "Tạo phiếu"
                              : "Thiết kế luồng",
                        run: () => open("new"),
                      }
                    : undefined
                  : canAdd
                    ? { label: primary[app], run: () => open("new") }
                    : undefined
          }
          bell={
            <HeaderPanel title="Thông báo" actor={role} count={notices}>
              <p>
                {people
                  ? notices + " người đang tiếp nhận"
                  : work
                    ? notices + " việc báo giá quá hạn"
                    : period + " · " + (closed ? "Kỳ đã chốt" : "Kỳ đang tính")}
              </p>
            </HeaderPanel>
          }
          settings={
            editor && !flow
              ? { label: "Thiết lập", run: () => open("settings") }
              : undefined
          }
          extras={
            <>
              {tabs.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() =>
                    nav({ tab: t.id, q: "", metric: "", unit: "" })
                  }
                >
                  <t.Icon size={17} />
                  {t.title}
                </button>
              ))}
            </>
          }
          account={
            <HeaderPanel
              title="Tài khoản"
              account={roles[role]
                .split(" · ")[0]
                .split(" ")
                .slice(-2)
                .map((x) => x[0])
                .join("")
                .toUpperCase()}
            >
              <label>
                Vai trò
                <select
                  aria-label="Vai trò"
                  disabled={!!labRole}
                  value={role}
                  onChange={(e) => {
                    e.currentTarget
                      .closest<HTMLElement>("[popover]")
                      ?.hidePopover();
                    mask(true);
                    nav({
                      role: e.target.value,
                      tab:
                        work &&
                        [
                          "requests",
                          "work",
                          "board",
                          "orders",
                          "desk",
                          "projects",
                        ].includes(tab.id)
                          ? tab.id
                          : "",
                      view: "",
                      q: "",
                      metric: "",
                      unit: "",
                    });
                  }}
                >
                  {Object.entries(roles).map(([k, s]) => (
                    <option key={k} value={k}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            </HeaderPanel>
          }
        />
      </header>
      <aside className="ts-side">
        <div className="ts-app">
          <Icon size={22} />
          {names[app]}
        </div>
        <nav aria-label="Chức năng">
          {payroll && <button onClick={()=>window.location.assign(portable?"payroll.html":"/payroll")}><WalletCards size={18}/>Kỳ lương</button>}
          {side.map((t) => (
            <button
              key={t.id}
              aria-current={
                (work ? t.active : tab.id === t.id) ? "page" : undefined
              }
              onClick={() => nav({ tab: t.id, q: "", metric: "", unit: "" })}
            >
              <t.Icon size={18} />
              {t.title}
            </button>
          ))}
          {review && (
            <button onClick={() => open("review")}>
              <CalendarCheck size={18} />
              Đối soát nguồn
            </button>
          )}
          {editor && !flow && !work && (
            <button onClick={() => open("settings")}>
              <Settings2 size={18} />
              Thiết lập
            </button>
          )}
        </nav>
        <div className="ts-related">
          <small>ỨNG DỤNG LIÊN QUAN</small>
          {(["people", "workflow", "payroll"] as const)
            .filter((a) => a !== app)
            .map((k) => {
              const Symbol = icons[k];
              return (
                <a key={k} href={link(k)}>
                  <Symbol size={17} />
                  {names[k]}
                  <ArrowUpRight size={15} />
                </a>
              );
            })}
          <a href={link("hr")}>
            <BriefcaseBusiness size={17} />
            Chấm công
            <ArrowUpRight size={15} />
          </a>
        </div>
      </aside>
      <main className="ts-content">
        {work && <WorkMenu {...{ v, nav, tabs, roles }} />}
        {catalog ? <Components key={role} role={role} server={!!labRole} back={()=>nav({tab:"list",view:"",q:"",metric:""})}/> : flow ? (
          <>
            <FlowDesk
              key={role}
              {...{ b, v, nav, today, portable, inboxTask }}
            />
            {note && (
              <p className="ts-notice w3-feedback" role="status">
                {note}
              </p>
            )}
          </>
        ) : (
          <>
            <div
              className={
                tab.id !== "scores"
                  ? "ts-intro vk-intro vk-intro-tasks vk-" + app
                  : "ts-between ts-intro"
              }
            >
              <div>
                <div className="ts-crumb">
                  <Grid2X2 size={14} /> VinaKIN <span>/</span> {names[app]}
                </div>
                <h1>{tab.title}</h1>
                <p>
                  {people
                    ? ids.length +
                      " hồ sơ · " +
                      b.staff.filter((p) => ids.includes(p.id) && p.phase < 2)
                        .length +
                      " người đang tiếp nhận"
                    : work
                      ? ids.length +
                        " nhiệm vụ · " +
                        b.tasks.filter(
                          (t) =>
                            ids.includes(t.id) &&
                            t.stage < 3 &&
                            t.due < today &&
                            !t.cancel,
                        ).length +
                        " việc quá hạn"
                      : ids.length +
                        " nhân viên · " +
                        (closed ? "Kỳ đã chốt" : "Kỳ đang tính")}
                </p>
              </div>
              <div className="ts-row">
                {people && admin && (
                  <a className="ts-btn" href={(portable ? "hr.html" : "/hr")+"#shifts"}>Quản lý ca làm việc</a>
                )}
                {people && admin && (
                  <button
                    type="button"
                    className="ts-btn vk-people-switch"
                    onClick={() =>
                      nav({ tab: tab.id === "list" ? "board" : "list" })
                    }
                  >
                    {tab.id === "list" ? (
                      <PanelsTopLeft size={17} />
                    ) : (
                      <List size={17} />
                    )}
                    {tab.id === "list" ? "Tiếp nhận" : "Danh sách"}
                  </button>
                )}
                {work && tab.id !== "scores" && (
                  <button
                    type="button"
                    className="ts-btn vk-work-switch"
                    onClick={() =>
                      nav({ tab: tab.id === "list" ? "board" : "list" })
                    }
                  >
                    {tab.id === "list" ? (
                      <PanelsTopLeft size={17} />
                    ) : (
                      <List size={17} />
                    )}
                    {tab.id === "list" ? "Bảng tiến độ" : "Danh sách"}
                  </button>
                )}
                {payroll && admin && <button className="ts-btn" onClick={()=>nav({tab:"components",view:"",q:"",metric:""})}><Boxes size={17}/>Thành phần lương</button>}
                {(payroll || tab.id === "scores") && (
                  <input
                    className="ts-month"
                    aria-label="Chọn kỳ"
                    type="month"
                    min="2000-01"
                    max="2099-12"
                    value={period}
                    onChange={(e) =>
                      nav({ period: e.target.value, metric: "" })
                    }
                  />
                )}
                {canAdd && (
                  <>
                    <button className="ts-btn" onClick={() => open("import")}>
                      <FileUp size={17} />
                      Nhập dữ liệu
                    </button>
                    <button
                      className="ts-btn ts-main"
                      onClick={() => open("new")}
                    >
                      <Plus size={18} />
                      {primary[app]}
                    </button>
                  </>
                )}
              </div>
              {people && <TaskMascot action="profile" portable={portable} />}
              {work && tab.id !== "scores" && (
                <TaskMascot action="tasks" portable={portable} />
              )}
            </div>
            {payroll && (
              <div className="ts-between ts-review">
                <button
                  className="ts-btn vk-pay-help"
                  type="button"
                  popoverTarget="vk-pay-help"
                >
                  <CircleHelp size={17} /> Hướng dẫn
                </button>
                <div
                  id="vk-pay-help"
                  popover="auto"
                  role="region"
                  aria-label="Hướng dẫn xem lương"
                  onToggle={(event) =>
                    setHelpOpen(event.currentTarget.matches(":popover-open"))
                  }
                >
                  <section className="vk-guide-cover">
                    <small>VinaKIN · Bảng lương</small>
                    <h2>Đọc phiếu lương</h2>
                    {helpOpen && (
                      <TaskMascot action="payslip" portable={portable} />
                    )}
                  </section>
                  <div className="vk-guide-copy">
                    <p>
                      <b>1. Chọn kỳ lương</b>Kiểm tra tháng và trạng thái chốt
                      trước khi đối chiếu.
                    </p>
                    <p>
                      <b>2. Xem từng khoản</b>Mở phiếu để xem tiền theo công,
                      thu nhập khác và các khoản khấu trừ.
                    </p>
                    <p>
                      <b>3. Kiểm tra cách tính</b>Chọn “Cách tính” trên phiếu để
                      xem công thức và điểm KPI áp dụng.
                    </p>
                    <button
                      className="ts-btn ts-main"
                      type="button"
                      popoverTarget="vk-pay-help"
                      popoverTargetAction="hide"
                    >
                      Đã hiểu
                    </button>
                  </div>
                </div>
                {review && (
                  <button onClick={() => open("review")}>
                    <Layers3 size={17} />
                    Đối soát {checked}/7 nguồn
                    <span className="ts-meter">
                      {Array.from({ length: 7 }, (_, i) => (
                        <i key={i} data-on={!!b.checks[period]?.includes(i)} />
                      ))}
                    </span>
                    <ArrowUpRight size={16} />
                  </button>
                )}
                <button className="ts-btn" onClick={() => mask(!masked)}>
                  {masked ? <Eye size={16} /> : <EyeOff size={16} />}
                  {masked ? "Hiện số tiền" : "Ẩn số tiền"}
                </button>
              </div>
            )}
            {review && !closed && checked<7 && <button className="ts-btn" style={{margin:"0 0 12px",height:"auto",padding:"10px 14px",whiteSpace:"normal"}} onClick={()=>open("review")}>Còn {7-checked} nguồn cần đối soát · Kiểm tra trước khi chốt <ArrowUpRight size={16}/></button>}
            {note && (
              <p className="ts-notice" role="status">
                {note}
              </p>
            )}
            <Workspace
              key={role + tab.id + period}
              {...{ app, b, v, nav, today, masked, notice: say }}
            />
          </>
        )}
        <footer>
          Dữ liệu giả định · Lưu trên trình duyệt hoặc trong phòng thử trên máy.
          Không nhập thông tin thật.
        </footer>
      </main>
      {view && (!flow || inboxTask) && (
        <Drawer
          key={view}
          title={title}
          close={close}
          dirty={unsaved}
          error={error}
        >
          {payroll && allowed && ["review",...ids].includes(view) && <button className="ts-btn" onClick={()=>mask(!masked)}>{masked?"Hiện số tiền":"Ẩn số tiền"}</button>}
          {!allowed ? (
            <p className="ts-body">
              Không có bản ghi hoặc vai trò hiện tại chưa được phép thực hiện.
            </p>
          ) : payroll && ["settings","new","import"].includes(view) ? (
            <>
              {masked && <div className="ts-body"><h3>Đang che số tiền</h3><p>Mở số tiền để tiếp tục với biểu mẫu này.</p><button className="ts-btn" onClick={()=>mask(false)}>Hiện số tiền</button></div>}
              <div style={{display:masked?"none":"contents"}}>{view==="new"?<Add {...context}/>:view==="import"?<Importer {...context}/>:<SettingsForm {...context}/>}</div>
            </>
          ) : view === "new" ? (
            <Add {...context} />
          ) : view === "import" ? (
            <Importer {...context} />
          ) : view === "settings" ? (
            <SettingsForm {...context} />
          ) : view === "review" ? (
            <Review {...context} role={role} masked={masked} />
          ) : inboxTask && v.quick === "yes" ? (
            <QuickQuote {...context} role={role} id={view} warn={warn} />
          ) : (
            <Detail {...context} id={view} role={role} portable={portable} masked={masked} />
          )}
        </Drawer>
      )}
    </div>
  );
}
