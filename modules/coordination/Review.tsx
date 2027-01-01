"use client";
import {
  useEffect,
  useRef,
  useSyncExternalStore,
  useState,
  type ReactNode,
} from "react";
import {
  LayoutDashboard,
  Target,
  Network,
  Map as MapIcon,
  Users,
  Table2,
  ListChecks,
  ClipboardCheck,
  Clock3,
  Trophy,
  ChartColumnBig,
  Settings2,
  GitFork,
  CalendarDays,
  Kanban,
  ChartGantt,
  BookOpen,
  Building2,
  Inbox,
  Menu,
  Plus,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  Lightbulb,
  Download,
  Upload,
  Workflow,
  Star,
} from "lucide-react";
import {
  ApplicationPicker,
  LauncherButton,
} from "../../components/crm/ApplicationPicker";
import { useTheme } from "../../components/crm/Appearance";
import {
  schema,
  seed,
  key,
  people,
  execute,
  manager,
  assigned,
  late,
  behind,
  type Model,
  type Action,
} from "./logic/model";
import { GoalHeader, filters, nameRole } from "./GoalTools";
import { when } from "./GoalForms";
import { periodOf } from "./logic/performance";
import { auditor, viewable } from "./logic/model";
import { GoalDesk } from "./GoalDesk";
import { FlowDesk } from "./FlowDesk";
import { Sheet } from "./Sheet";
import { SectionHistory, WorkflowSections } from "./WorkflowSections";
import { actorFor, goalHref } from "./logic/workspace";
const goals = [
  ["home", "Tổng quan", LayoutDashboard],
  ["mine", "Mục tiêu của tôi", Target],
  ["company", "Mục tiêu công ty", Building2],
  ["tree", "Cây mục tiêu", Network],
  ["map", "Bản đồ BSC", MapIcon],
  ["members", "Thành viên", Users],
  ["score", "Bảng điểm", Table2],
  ["kr", "Kết quả then chốt", ListChecks],
  ["checkin", "Check-in", Clock3],
  ["review", "Đánh giá", ClipboardCheck],
  ["ranking", "Xếp hạng", Trophy],
  ["reports", "Báo cáo", ChartColumnBig],
  ["settings", "Thiết lập", Settings2],
] as const;
const workflow = [
  ["home", "Tổng quan", LayoutDashboard],
  ["mine", "Nhiệm vụ của tôi", Inbox],
  ["todo", "Công việc của tôi", ListChecks],
  ["team", "Nhân viên của tôi", Users],
  ["flows", "Quy trình", GitFork],
  ["projects", "Hồ sơ công trình", Building2],
  ["board", "Kanban", Kanban],
  ["calendar", "Lịch công việc", CalendarDays],
  ["gantt", "Gantt", ChartGantt],
  ["approval", "Phê duyệt", ClipboardCheck],
  ["designer", "Thiết kế quy trình", Workflow],
  ["library", "Thư viện mẫu", BookOpen],
  ["history", "Lịch sử hoạt động", Clock3],
  ["reports", "Báo cáo", ChartColumnBig],
  ["settings", "Thiết lập", Settings2],
] as const;
export const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d")
    .trim();
export const number = (n: number) => n.toLocaleString("vi-VN");
export const amount = (n: number, unit: string) =>
  unit === "đ" && n >= 1e9 ? number(n / 1e9) + " tỷ" : number(n) + " " + unit;
export type Change = Record<string, string | undefined>;
export type Desk = {
  m: Model;
  user: number;
  goal: boolean;
  portable: boolean;
  page: string;
  q: URLSearchParams;
  query: string;
  go: (v: Change, replace?: boolean) => void;
  tab: (s: string) => void;
  send: (a: Action, close?: boolean) => boolean;
  note: (s: string) => void;
  open: (id: string, mode?: string) => void;
};
function subscribe(fn: () => void) {
  const events = ["popstate", "vk-pair", "storage", "pageshow"];
  events.forEach((e) => window.addEventListener(e, fn));
  return () => events.forEach((e) => window.removeEventListener(e, fn));
}
const emit = () => window.dispatchEvent(new Event("vk-pair"));
function safeRead(k: string) {
  try {
    return localStorage.getItem(k) || "";
  } catch {
    return "";
  }
}
function store(k: string, s: string) {
  localStorage.setItem(k, s);
  emit();
}
// Chỉ đổi màn hình sau khi biểu mẫu đã xử lý yêu cầu quay lại.
function createRouter() {
  let current = typeof location === "undefined" ? "" : location.search || "?";
  return {
    read: () => current,
    listen(fn: () => void) {
      const sync = (event: Event) => {
        if (event.type === "popstate") {
          const draft = document.querySelector<HTMLDialogElement>(
            "dialog.kg-sheet[open][data-draft]",
          );
          if (draft) {
            history.pushState(history.state, "", current);
            draft.dispatchEvent(new Event("cancel", { cancelable: true }));
            return;
          }
        }
        current = location.search || "?";
        fn();
      };
      const events = ["vk-pair", "popstate", "pageshow"];
      events.forEach((name) => window.addEventListener(name, sync));
      return () =>
        events.forEach((name) => window.removeEventListener(name, sync));
    },
  };
}
const server = () => "";
const getData = () => safeRead(key);
function parse(s: string) {
  try {
    return s ? schema.parse(JSON.parse(s)) : seed();
  } catch {
    return null;
  }
}
export function Review({
  app,
  legacy,
  portable = false,
}: {
  app: "goal" | "workflow";
  legacy?: ReactNode;
  portable?: boolean;
}) {
  const [router] = useState(createRouter);
  const [sections] = useState(() => new Map<string,string>());
  const search = useSyncExternalStore(router.listen, router.read, server);
  const raw = useSyncExternalStore(subscribe, getData, server);
  const [light, toggle] = useTheme();
  const [compact, shrink] = useState(false),
    [menu, expand] = useState(false),
    [message, note] = useState(""),
    [query, find] = useState("");
  const q = new URLSearchParams(search),
    oldGoal = q.get("studio") === "goals" || (q.get("tab") === "goals" && !q.has("classic")),
    goal = app === "goal" || oldGoal;
  const nav = goal ? goals : workflow;
  const requested = q.has("actor") ? Number(q.get("actor")) : actorFor(q.get("role") || "manager");
  const validActor = requested !== undefined && people[requested];
  const user = requested ?? 0;
  const start = goal || manager(user) ? "home" : "mine";
  const shortcut =
    q.get("tab") === "desk"
      ? "mine"
      : q.get("tab") === "projects" && !q.has("view")
        ? "projects"
        : "";
  const page =
    nav.find((x) => x[0] === (q.get("page") || shortcut))?.[0] || start;
  const title = nav.find((x) => x[0] === page)?.[1];
  const pref = "vk.pair." + (goal ? "goal" : "flow") + "." + user;
  const visits = useRef(
    new Map<string, { query: string; fields: Change; scroll: number }>(),
  );
  const pin = useSyncExternalStore(subscribe, () => safeRead(pref), server);
  const [version, setVersion] = useState<number | null>(null);
  const appName = goal ? "Goal · Mục tiêu & KPI" : "Workflow";
  useEffect(() => {
    // Một số trình duyệt lưu dữ liệu file: theo từng tệp. Giữ sổ Workflow cũ tại chỗ.
    if (app === "workflow" && oldGoal && location.protocol !== "file:") {
      location.replace(goalHref(portable, search) + location.hash);
    }
  }, [app, oldGoal, portable, search]);
  useEffect(() => {
    document.title = appName + " · " + title + " · VinaKIN";
  }, [appName, title]);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => note(""), 4200);
      return () => clearTimeout(t);
    }
  }, [message]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const field =
        document.querySelector<HTMLInputElement>(".kg-search input");
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        field &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        if (goal) {
          const u = new URL(location.href);
          u.searchParams.set("panel", "search");
          history.replaceState(history.state, "", u);
          emit();
        }
        field.focus();
        field.select();
      }
      if (e.key === "Escape") {
        expand(false);
        if (goal && !document.querySelector("dialog[open]")) {
          const u = new URL(location.href);
          if (
            u.searchParams.has("panel") ||
            u.searchParams.has("show") ||
            u.searchParams.has("focus")
          ) {
            for (const k of ["panel", "focus", "show", "term"])
              u.searchParams.delete(k);
            history.replaceState(history.state, "", u);
            emit();
          }
        }
        if (document.activeElement === field) field?.blur();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goal]);
  if (!search)
    return (
      <div className="gx-loading" role="status">
        <p>Đang mở {appName}…</p>
        <i />
        <i />
        <i />
      </div>
    );
  // Trang Workflow hiện hành giữ nguyên các lối vào cũ. Bàn xử lý KPI nhận liên kết trực tiếp từ Goal.
  if (
    !goal &&
    legacy &&
    ((!q.has("actor") && !q.has("page")) ||
      (q.has("tab") && !shortcut) ||
      q.has("classic") ||
      q.has("studio") ||
      q.has("role") ||
      q.has("unit") ||
      q.has("quick"))
  )
    return <SectionHistory.Provider value={sections}>{legacy}</SectionHistory.Provider>;
  if (!validActor)
    return <p role="alert" className="kg-error">Chưa liên kết người xem với hồ sơ KPI.</p>;
  const m = parse(raw);
  if (!m)
    return (
      <div role="alert" className="kg-error">
        Không đọc được bản lưu. Dữ liệu được giữ nguyên. Thử mở bằng hồ sơ trình
        duyệt khác.
      </div>
    );
  const period = periodOf(m, q.get("period"));
  const go = (v: Change, replace = false) => {
    const u = new URL(location.href);
    for (const [k, value] of Object.entries(v))
      if (value) u.searchParams.set(k, value);
      else u.searchParams.delete(k);
    if (u.href === location.href) return;
    if (replace) history.replaceState(history.state, "", u);
    else history.pushState(null, "", u);
    emit();
  };
  const tab = (s: string, actor = user) => {
    expand(false);
    const keys = [
      ...filters.filter((k) => k !== "panel"),
      "layout",
      "stage",
      "pick",
      "owner",
      "flow",
      "sort",
      "scope",
      "pg",
      "project",
    ];
    const snapshot = Object.fromEntries(keys.map((k) => [k, q.get(k) || ""]));
    const previous =
      actor === user && s !== page
        ? visits.current.get(pref + "." + period.id + "." + s)
        : undefined;
    visits.current.set(pref + "." + period.id + "." + page, {
      query,
      fields: snapshot,
      scroll: window.scrollY,
    });
    find(previous?.query || "");
    setVersion(null);
    go({
      page: s,
      actor: String(actor),
      panel: "",
      show: "",
      focus: "",
      view: "",
      mode: "",
      ...Object.fromEntries(keys.map((k) => [k, previous?.fields[k] || ""])),
    });
    window.requestAnimationFrame(() =>
      window.scrollTo(0, previous?.scroll || 0),
    );
  };
  function open(id: string, mode = "") {
    if (goal && m!.goals.some((g) => g.id === id && viewable(m!, user, g))) {
      try {
        const k = "vk.g.recent." + user + "." + period.id;
        const ids = JSON.parse(safeRead(k) || "[]") as string[];
        localStorage.setItem(
          k,
          JSON.stringify([id, ...ids.filter((x) => x !== id)].slice(0, 8)),
        );
      } catch {}
    }
    setVersion(m!.version);
    go({ view: id, mode }, q.has("view"));
  }
  function send(a: Action, close = false) {
    try {
      const saved = getData();
      if (saved !== raw)
        throw Error("Bản khác đã cập nhật. Mở lại hồ sơ để đối chiếu.");
      const updated = execute(
        m!,
        user,
        a,
        new Date().toISOString(),
        q.has("view") ? (version ?? m!.version) : m!.version,
      );
      store(key, JSON.stringify(updated));
      setVersion(updated.version);
      if (close) go({ view: "", mode: "" }, true);
      note(
        a.kind === "proposal"
          ? a.draft
            ? "Đã lưu nháp"
            : "Đã gửi Giám đốc duyệt"
          : a.kind === "remedy"
            ? "Đã tạo việc khắc phục trong Workflow"
            : a.kind === "period"
              ? "Đã mở " + a.value.name
              : a.kind === "undo"
                ? "Đã hoàn tác check-in"
                : "Đã lưu trên máy · " +
                  (a.kind === "step" &&
                  a.to === 4 &&
                  updated.credits.length > m!.credits.length
                    ? "Đã ghi nhận KPI một lần"
                    : "Đã cập nhật"),
      );
      return true;
    } catch (e) {
      const text =
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Không lưu được. Kiểm tra các trường và quyền lưu trên máy.";
      if (q.has("view")) throw Error(text);
      note(text);
      return false;
    }
  }
  const d = {
    m,
    user,
    goal,
    portable,
    page,
    q,
    query: fold(goal ? q.get("term") || "" : query),
    go,
    tab,
    send,
    note,
    open,
  };
  const add = () => open("new", goal ? "goal" : "job");
  const mine = m.goals.filter(
    (g) => viewable(m, user, g) && g.cycle === period.id,
  );
  const jobs = assigned(m, user);
  const risk = goal
    ? mine.filter((g) => behind(m, g)).length
    : jobs.filter(late).length;
  const allowAdd = !goal || (manager(user) && !period.locked);
  const visible = nav.filter(
    (x) =>
      manager(user) ||
      (goal && x[0] === "review") ||
      (goal && auditor(m, user) && ["members", "ranking"].includes(x[0])) ||
      ![
        "team",
        "approval",
        "designer",
        "review",
        "members",
        "settings",
        "ranking",
      ].includes(x[0]),
  );
  const blocked = !visible.some((x) => x[0] === page);
  return (
    <SectionHistory.Provider value={sections}>
    <div
      className={
        "kg kg-unified " +
        (goal
          ? "kg-goals " +
            (q.has("focus") ? "gx-focus " : "") +
            (q.has("show") ? "gx-show " : "")
          : "") +
        (light ? "" : "kg-night ") +
        (compact ? "kg-small " : "") +
        (menu ? "kg-expanded" : "")
      }
    >
      <ApplicationPicker
        portable={portable}
        light={light}
        suite={goal ? "goal" : "workflow"}
      />
      <header className="kg-header">
        <button
          className="kg-mobile"
          aria-label="Mở menu"
          onClick={() => expand(!menu)}
        >
          <Menu />
        </button>
        <LauncherButton />
        <div className="kg-brand">
          <i />
          VinaKIN
        </div>
        {goal ? (
          <strong className="kg-goal-name">
            <Target aria-hidden /> Goal <span>Mục tiêu &amp; KPI</span>
          </strong>
        ) : (
          <>
            <strong>Workflow</strong>
            <WorkflowSections active="linked" actor={user} portable={portable} />
          </>
        )}
        <span className="kg-space" />
        <label className="kg-search">
          <Search size={17} />
          <input
            aria-label="Tìm trong danh sách"
            value={goal ? q.get("term") || "" : query}
            placeholder={
              goal
                ? "Tìm nhanh chỉ tiêu, nhân viên…    Ctrl K"
                : "Tìm mã phiếu, nhiệm vụ…"
            }
            onChange={(e) => {
              if (goal) go({ pg: "", term: e.target.value }, true);
              else {
                find(e.target.value);
                go({ pg: "" }, true);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                go({
                  page: goal ? "company" : "home",
                  panel: "",
                  area: "",
                  face: "",
                  isolate: "",
                  pg: "",
                  filter: "",
                  scope: "",
                  flow: "",
                  stage: "",
                  owner: "",
                  project: "",
                });
              }
            }}
          />
        </label>
        <button
          className="kg-ico"
          aria-label={light ? "Bật nền tối" : "Bật nền sáng"}
          onClick={toggle}
        >
          {light ? <Moon /> : <Sun />}
        </button>
        <button
          className="kg-ico"
          aria-label="Trợ lý phân tích"
          onClick={() => open("help")}
        >
          <Lightbulb />
        </button>
      </header>
      {menu && (
        <button
          className="kg-scrim"
          aria-label="Đóng menu"
          onClick={() => expand(false)}
        />
      )}
      <aside className="kg-rail">
        <div className="kg-navtop">
          <span>{goal ? "Quản trị mục tiêu" : "Việc gắn KPI"}</span>
          <button
            className="kg-ico"
            aria-label="Thu gọn hoặc mở rộng"
            onClick={() => {
              shrink(!compact);
              expand(false);
            }}
          >
            {compact ? <PanelLeftOpen /> : <PanelLeftClose />}
          </button>
        </div>
        {visible.map(([id, text, I], i) => (
          <button
            key={id}
            type="button"
            className={
              "kg-nav " + (i === 4 || id === "reports" ? "kg-break" : "")
            }
            aria-current={page === id ? "page" : undefined}
            aria-label={text}
            title={text}
            onClick={() => tab(id)}
          >
            <I />
            <span>{text}</span>
            {id === pin && <Star size={13} />}
          </button>
        ))}
      </aside>
      <main className="kg-main">
        <div className="kg-row kg-title">
          <div>
            <div className="kg-eyebrow">
              {goal
                ? nameRole(user) + "  /  " + when(period.asOf)
                : "Workflow ／ Tháng 12.2026"}
            </div>
            <h1>{blocked ? "Ngoài phạm vi" : title}</h1>
          </div>
          <div className="kg-row">
            {goal && <GoalHeader d={d} />}
            <button
              className="kg-btn gx-min"
              title="Ghim trang"
              aria-label="Ghim trang"
              aria-pressed={pin === page}
              onClick={() => {
                try {
                  store(pref, pin === page ? "" : page);
                } catch {
                  note("Không lưu được tùy chọn");
                }
              }}
            >
              <Star size={16} fill={pin === page ? "currentColor" : "none"} />
            </button>
            {manager(user) && (!goal || !period.locked) && (
              <button className="kg-btn" onClick={() => open("import")}>
                <Upload /> Nhập
              </button>
            )}
            {manager(user) && (
              <button className="kg-btn" onClick={() => open("export")}>
                <Download /> Xuất
              </button>
            )}
            {allowAdd && (
              <button className="kg-btn kg-mainbtn" onClick={add}>
                <Plus />
                {goal ? "Thêm mục tiêu" : "Tạo nhiệm vụ"}
              </button>
            )}
          </div>
        </div>
        {goal && q.has("show") && (
          <button className="kg-btn gx-exit" onClick={() => go({ show: "" })}>
            Thoát trình chiếu · Esc
          </button>
        )}
        {pin && page !== pin && visible.some((x) => x[0] === pin) && (
          <button className="kg-pin" onClick={() => tab(pin)}>
            <Star /> {visible.find((x) => x[0] === pin)?.[1]}
          </button>
        )}
        {blocked ? (
          <p className="kg-empty">
            Vai trò này không có quyền xem mục đã chọn.
          </p>
        ) : goal ? (
          <GoalDesk key={page + user + period.id} d={d} />
        ) : (
          <FlowDesk d={d} />
        )}
        <footer className="kg-row">
          <span>
            Dữ liệu giả định ·{" "}
            {goal ? when(period.asOf) : "16h ngày 28/12/2026"} · Chỉ lưu trên
            máy
          </span>
          <button onClick={() => open("help")}>
            <Lightbulb /> {risk} {goal ? "chỉ tiêu cần chú ý" : "việc quá hạn"}{" "}
            · Xem gợi ý
          </button>
        </footer>
        {q.has("view") && !blocked && (
          <Sheet key={(q.get("view") || "") + q.get("mode")} d={d} />
        )}
        {message && (
          <div role="status" className="kg-toast">
            {message}
          </div>
        )}
      </main>
    </div>
    </SectionHistory.Provider>
  );
}
export function Stats({
  items,
  d,
}: {
  items: [string, string | number, string, string][];
  d: Desk;
}) {
  return (
    <section className="kg-stats">
      {items.map(([name, val, sub, filter], i) => (
        <button
          key={name}
          className={"kg-card tone" + i}
          aria-pressed={(d.q.get("filter") || "") === filter}
          onClick={() =>
            d.go({
              filter: d.q.get("filter") === filter ? "" : filter,
              pg: "",
              stage: "",
            })
          }
        >
          <span>{name}</span>
          <strong key={val}>{val}</strong>
          <small>{sub}</small>
        </button>
      ))}
    </section>
  );
}
export function Empty({
  text = "Không có dữ liệu trong phạm vi đã chọn.",
}: {
  text?: string;
}) {
  return (
    <div className="kg-empty">
      <div className="kg-mascot" />
      {text}
    </div>
  );
}
export function Pager({ d, n }: { d: Desk; n: number }) {
  const p = Number(d.q.get("pg")) || 1;
  return n > 20 ? (
    <div className="kg-row kg-pages">
      <button disabled={p <= 1} onClick={() => d.go({ pg: String(p - 1) })}>
        <ChevronLeft />
      </button>
      {p} / {Math.ceil(n / 20)}
      <button
        disabled={p >= Math.ceil(n / 20)}
        onClick={() => d.go({ pg: String(p + 1) })}
      >
        <ChevronRight />
      </button>
    </div>
  ) : null;
}
export function timeline(m: Model, ids: string[]) {
  const rows = m.log.filter((x) => ids.includes(x.id));
  return rows.length ? (
    <div className="kg-timeline">
      {rows.map((x, i) => (
        <div key={i}>
          <b>
            {x.id} · {x.text}
          </b>
          <p>{x.reason}</p>
          <small>
            {people[x.user].name} ·{" "}
            {new Date(x.at).toLocaleString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
            })}
          </small>
        </div>
      ))}
    </div>
  ) : (
    <Empty text="Chưa ghi nhận thay đổi." />
  );
}
