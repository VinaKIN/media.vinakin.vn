"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarCheck,
  ChevronDown,
  ContactRound,
  Eye,
  EyeOff,
  FileUp,
  Grid2X2,
  Layers3,
  List,
  PanelsTopLeft,
  Plus,
  Settings2,
  Target,
  UserRound,
  WalletCards,
  Workflow,
} from "lucide-react";
import { LauncherButton, LauncherMenu } from "../../components/crm/Launcher";
import { ThemeButton, useTheme } from "../../components/crm/Appearance";
import { Add, Drawer, Importer, SettingsForm, type Context } from "./Forms";
import { Detail, Review } from "./Details";
import { Workspace, visible, type View, type Nav } from "./Workspace";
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
}: {
  app: App;
  portable?: boolean;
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
  return <Shell app={app} portable={portable} b={book} update={setBook} />;
}
function Shell({
  app,
  portable,
  b,
  update,
}: {
  app: App;
  portable: boolean;
  b: Book;
  update: (b: Book) => void;
}) {
  const [light, toggle] = useTheme();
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
  const roles: Record<string, string> = people
    ? { hr: "Nhân sự" }
    : work
      ? { manager: "Quản lý", director: "Giám đốc" }
      : { finance: "Kế toán", director: "Giám đốc" };
  for (const p of b.staff.filter((p) => p.phase === 2))
    roles[p.id] = p.name + " · " + p.title;
  const role = Object.hasOwn(roles, params.get("role") ?? "")
    ? params.get("role")!
    : initial[app];
  const editor = role === initial[app];
  const period = /^20\d\d-(0[1-9]|1[0-2])$/.test(params.get("period") ?? "")
    ? params.get("period")!
    : today.slice(0, 7);
  const { ids, admin } = visible(b, app, role, period);
  const tabs = [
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
    ...(!payroll && (admin || work)
      ? [
          {
            id: "board",
            title: people ? "Tiếp nhận" : "Bảng tiến độ",
            Icon: PanelsTopLeft,
          },
        ]
      : []),
    ...(work ? [{ id: "goals", title: "Mục tiêu và KPI", Icon: Target }] : []),
  ];
  const tab =
    tabs.find((t) => t.id === params.get("tab")) ??
    tabs[work && role === "manager" ? 1 : 0];
  const view = params.get("view") ?? "";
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
  };
  const closed = locked(b, period);
  const review = payroll && admin;
  const checked = b.checks[period]?.length ?? 0;
  const canAdd = editor && !(payroll && closed);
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
  const clear = () => {
    mark(false);
    warn("");
  };
  const nav: Nav = (patch) => {
    if ("view" in patch) clear();
    say("");
    browse(patch);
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
  return (
    <div className={"shell ts" + (light ? " light" : "")}>
      <LauncherMenu suite={app} portable={portable} light={light} />
      <header className="ts-head">
        <LauncherButton />
        <a className="ts-brand" href={link(app)}>
          <i className="ts-logo" role="img" aria-label="VinaKIN" />
          <b aria-hidden="true">VinaKIN</b>
          <span>{names[app]}</span>
        </a>
        <div className="ts-end">
          <ThemeButton light={light} toggle={toggle} className="ts-btn" />
          {editor && (
            <button
              className="ts-btn"
              aria-label="Thiết lập"
              title="Thiết lập"
              onClick={() => open("settings")}
            >
              <Settings2 size={19} />
            </button>
          )}
          <label className="ts-role" title={roles[role]}>
            <UserRound size={17} />
            <select
              aria-label="Vai trò"
              value={role}
              onChange={(e) => {
                mask(true);
                nav({
                  role: e.target.value,
                  tab: "",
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
            <ChevronDown size={14} />
          </label>
        </div>
      </header>
      <aside className="ts-side">
        <div className="ts-app">
          <Icon size={22} />
          {names[app]}
        </div>
        <nav aria-label="Chức năng">
          {tabs.map((t) => (
            <button
              key={t.id}
              aria-current={tab.id === t.id ? "page" : undefined}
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
          {editor && (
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
        <div className="ts-between ts-intro">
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
            {(payroll || tab.id === "goals") && (
              <input
                className="ts-month"
                aria-label="Chọn kỳ"
                type="month"
                min="2000-01"
                max="2099-12"
                value={period}
                onChange={(e) => nav({ period: e.target.value, metric: "" })}
              />
            )}
            {canAdd && (
              <>
                <button className="ts-btn" onClick={() => open("import")}>
                  <FileUp size={17} />
                  Nhập dữ liệu
                </button>
                <button className="ts-btn ts-main" onClick={() => open("new")}>
                  <Plus size={18} />
                  {primary[app]}
                </button>
              </>
            )}
          </div>
        </div>
        {payroll && (
          <div className="ts-between ts-review">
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
        {note && (
          <p className="ts-notice" role="status">
            {note}
          </p>
        )}
        <Workspace
          key={role + tab.id + period}
          {...{ app, b, v, nav, today, masked, notice: say }}
        />
        <footer>
          Dữ liệu giả định · Chỉ lưu trên trình duyệt này. Không nhập thông tin
          thật.
        </footer>
      </main>
      {view && (
        <Drawer
          key={view}
          title={title}
          close={close}
          dirty={unsaved}
          error={error}
        >
          {!allowed ? (
            <p className="ts-body">
              Không có bản ghi hoặc vai trò hiện tại chưa được phép thực hiện.
            </p>
          ) : view === "new" ? (
            <Add {...context} />
          ) : view === "import" ? (
            <Importer {...context} />
          ) : view === "settings" ? (
            <SettingsForm {...context} />
          ) : view === "review" ? (
            <Review {...context} role={role} />
          ) : (
            <Detail {...context} id={view} role={role} portable={portable} />
          )}
        </Drawer>
      )}
    </div>
  );
}
