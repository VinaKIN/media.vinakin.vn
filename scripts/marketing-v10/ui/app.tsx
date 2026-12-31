import { inReport, receiptLabel } from "../period";
import { SheetDrop } from "../../../shared/ui/SheetDrop";
import { SystemLine, useSystemFeed } from "../../../shared/ui/SystemNotices";
import "../../file-assist";
import "../../../shared/ui/local-tools.css";
import { Workbench } from "./Workbench";
import {AnalyticsB,FlowB} from "./AnalyticsB";
import {CustomersB,journeys,Resolve} from "./CustomersB";
import {trial} from "./field";
import {OfflineEntry} from "./CaptureB";
import "./journey-b.css";

import { OperationMap } from "./OperationMap";
import { LauncherButton, ApplicationPicker } from "../../../components/crm/ApplicationPicker";
import { Follow } from "./Follow";
import { alarms } from "../operations";
import { useState, useEffect, useRef, useCallback } from "react";
import { PageStudio } from "../../../shared/shell/PageStudio";
import { createRoot } from "react-dom/client";
import {
  Menu,
  Bell,
  Presentation,
  LayoutDashboard,
  Network,
  Users,
  BriefcaseBusiness,
  Globe2,
  Radio,
  Search,
  Sun,
  Moon,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  ArrowUpRight,
  Info,
  Ellipsis,
  Settings,
  CircleHelp,
  PanelLeftClose,
  PanelLeftOpen,
  AlertTriangle,
  X,
} from "lucide-react";
import {
  team,
  type Brand,
  type Lead,
  type Criteria,
  type Fault,
  type Role,
  access,
  filterRows,
  issues,
  pending,
  action,
  start,
  tiers,
} from "./logic";
import { Dash } from "./Dashboard";
import { Table, Drawer, Item, Blank, Pill, remembered, save } from "./Leads";
import { Portal, Monitor, Show, stateLabel } from "./Journey";
import { Upload, Create } from "./Intake";
import type { Lead as Contact } from "./imports/logic";
import { Alerts, WorkCard, isTicket } from "./Controls";
import { useReview } from "./client";
import { needsSelection, profileChanged } from "../browser";
import {
  empty,
  roleOf,
  seatName,
  canPortal,
  time,
  type Seat,
  type Command,
  type Place,
} from "../operations";
import "./style.css";
import { previewB } from "../flag";
import {Studio,studioRoute} from "../../../modules/marketing/studio/Studio";
import {groups,sections,routeTab} from "./routes-b";
import {Funnel} from "./Funnel";
import {ToolsB} from "./ToolsB";
import "./funnel.css";
import "./intake.css";
import "./review.css";
import { tools, areas, icons, isTool, todo, type Ctx } from "./kit";
import { Suite, Overview, Connectors } from "./Suite";
import "./creative/workbench.css";
import "./suite.css";
import "./follow.css";
import "./operations.css";
import "../../../shared/ui/marketing-device.css";
import "../../../shared/ui/phone-nav.css";
import "./system.css";
import "./map.css";
import "./chatbot.css";
import "./editorial.css";
import { themeKey, themeName } from "../../../components/crm/theme";
declare const LOGO: string;
declare const MASCOT: string;
import { EmailHub, SaleTasks } from "../../email-hub/Hub";
const pages = [
  "Dashboard",
  "Lead Data",
  "CRM Kinh doanh",
  "GERTIO",
  "ROMADIO",
  "Trung tâm kết nối",
  ...tools,
] as const;
type Page = (typeof pages)[number];
const anchors: Record<Page, string> = {
  Dashboard: "dashboard",
  "Báo cáo": "reports",
  "Chi phí": "cost",
  "Bắt đầu sử dụng": "started",
  "Lead Data": "lead",
  "Liên hệ": "contact",
  "Nhóm liên hệ": "contact-group",
  "Điểm tiềm năng": "scoring",
  "Chiến dịch": "campaign",
  "Studio nội dung": "studio",
  "Lịch đăng": "calendar",
  "Hộp thư": "social-media",
  "Landing page": "landing-page",
  Form: "form",
  Banner: "banner",
  CTA: "cta",
  Email: "email",
  "SMS Brandname": "sms",
  "Zalo ZNS": "zalozns",
  Workflow: "workflow",
  "URL tracking": "url-tracking",
  "Tri thức AI": "knowledge",
  "Trung tâm Chatbot": "chatbot",
  "Trung tâm kết nối": "connect",
  "Cài đặt": "settings",
  "CRM Kinh doanh": "sales",
  GERTIO: "gertio",
  ROMADIO: "romadio",
};
const anchored = (): Page =>
  location.hash.startsWith("#studio-") ? "Studio nội dung" :
  location.hash.startsWith("#reports-") ? "Báo cáo" :
  previewB&&routeTab(location.hash.slice(1))?routeTab(location.hash.slice(1))![1]:
  ["#email-groups", "#email-inbox"].includes(location.hash)
    ? "Email"
    : pages.find((p) => anchors[p] === location.hash.slice(1)) ?? "Dashboard";
type Pane =
  "search" | "guide" | "alerts" | "records" | "reset" | "apps" | "more" | "account" | "";
const navIcons = [
  LayoutDashboard,
  Users,
  BriefcaseBusiness,
  Globe2,
  Globe2,
  Radio,
];
const canVisit = (u: Seat, p: Page) =>
  u === "Huy"
    ? p === "Email" || p === "Workflow"
    : isTool(p)
      ? u === "Giám đốc" || u === "Marketing"
      : pages.indexOf(p) > 2
        ? canPortal(u)
        : u !== "Quản trị";

function initialDark() {
  try {
    const saved = localStorage.getItem(themeKey);
    if (saved !== null) return themeName(saved) === "dark";
  } catch {
    // Chế độ riêng tư có thể chặn bộ nhớ của trình duyệt.
  }
  return remembered("dark", false, (v): v is boolean => typeof v === "boolean");
}

if ("serviceWorker" in navigator) {
  if (trial) void navigator.serviceWorker.register("/sw.js").catch(() => {});
  else if (previewB && location.pathname.endsWith("/marketing-pheu.html") && /^https?:$/.test(location.protocol))
    void navigator.serviceWorker.register("./marketing-pheu-sw.js", { scope: "./marketing-pheu.html" }).catch(() => {});
}
function App() {
  const systemFeed=useSystemFeed();
  const { snapshot, run, error, dismiss, saving, offline, refresh } =
    useReview();
  const seat = snapshot?.seat ?? "Giám đốc",
    role = roleOf(seat),
    s = snapshot?.flow ?? start(),
    data = snapshot?.data ?? [],
    now = snapshot?.now ?? 0;
  const [cid, setCid] = useState("C1");
  const [fold, setFold] = useState<string[]>([]);
  const [requested, setPage] = useState<Page>(anchored);
  const page = canVisit(seat,requested) ? requested :
    seat === "Huy" ? "Email" : seat === "Quản trị" ? "Trung tâm kết nối" : "Dashboard";
  const [mapping,setMapping] = useState(location.hash === "#map");
  const [sub,subPage]=useState(location.hash.slice(1));
  const [range,periodB]=useState(28),[scope,scopeB]=useState("");
  const group=groups.find(([,tabs])=>tabs.some(([,p,h])=>p===page&&(h??anchors[p])===sub))??groups.find(([,tabs])=>tabs.some(([,p,h])=>p===page&&!h));
  const heading = mapping ? "Sơ đồ vận hành" : previewB&&group?group[0]:page;
  const route=previewB&&routeTab(sub)?.[1]===page?sub:anchors[page];
  const dashboardB=previewB&&(route==="dashboard"||route==="funnel");
  const toolsB=previewB&&!!routeTab(route)&&!["map","channels","funnel","workflow/email"].includes(route);
  const jumpB=(key:string,studioFocus="")=>{
   const next=routeTab(key)?.[1]??pages.find(p=>anchors[p]===key);
   if(!next||!canVisit(seat,next))return;
   if(location.hash==="#"+key){close();return}
   close();
   history.pushState({studioFocus},"",location.pathname+"#"+key);
   setMapping(key==="map");
   setPage(next);
   subPage(key);
   apply({});
   show(false);
   intakeMode("");
   window.scrollTo(0,0)
  };
  function go(next: Page) {
    subPage(anchors[next]);
    setMapping(false);
    if (location.hash !== "#" + anchors[next] || location.search)
      history.pushState(null, "", location.pathname + "#" + anchors[next]);
    setPage(next);
  }
  const [mobile, expand] = useState(false),
    [slim, compact] = useState(false),
    [pane, drawer] = useState<Pane>(""),
    [present, show] = useState(false);
  const [reason, filterAlerts] = useState("");
  const [salesOnly, limitSales] = useState(false);
  const [selected, pick] = useState<Pick<Lead, "id"> | null>(() => {
    const id = new URLSearchParams(location.search).get("ticket");
    return !previewB && id && /^(NK|TN)-\d+$/.test(id) && location.hash === "#sales" ? {id} : null;
  }),
    [q, query] = useState(""),
    [label, title] = useState(""),
    [focus, setFocus] = useState<Criteria>({}),
    [dash, period] = useState<Criteria>({}),
    [f, apply] = useState<Criteria>(() => {
      const id = new URLSearchParams(location.search).get("ticket");
      return id && /^(NK|TN|SL)-\d+$/.test(id) && location.hash==="#sales" ? {query:id}: {};
    });

  const [dark, night] = useState(initialDark);
  function toggleTheme() {
    night(!dark);
    save("dark", !dark);
    try {
      localStorage.setItem(themeKey, dark ? "light" : "dark");
    } catch {
      // Vẫn cho đổi giao diện trong phiên đang mở.
    }
  }
  useEffect(() => {
    function syncTheme(e: StorageEvent) {
      if (e.key === themeKey) night(themeName(e.newValue) === "dark");
    }
    window.addEventListener("storage", syncTheme);
    return () => window.removeEventListener("storage", syncTheme);
  }, []);
  const [toast, message] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [mode, intakeMode] = useState("");
  const canAdd =
    page === "Lead Data" && (role === "Giám đốc" || role === "Marketing");
  const lead = data.find((r) => r.id === selected?.id);
  const tickets = data.filter(isTicket);
  async function finish(
    contacts: Contact[],
    queue: boolean,
    place: Place = empty,
  ) {
    const entries = contacts.map(
      ({
        name,
        last,
        email,
        phone,
        brand,
        interest,
        source,
        company,
        job,
        office,
        prefix,
        product,
        region,
        proof,
        opt,
      }) => ({
        name,
        last,
        email,
        phone,
        brand: brand || "Chưa xác định",
        interest,
        source: source || "Nhập tệp",
        company,
        job,
        office,
        prefix,
        product,
        region,
        proof,
        opt,
      }),
    );
    await send({ op: "add", entries, place, queue });
  }
  async function send(cmd: Command) {
    const next = await run(cmd);
    if (!next) return;
    if (cmd.op === "add" || cmd.op === "need") {
      intakeMode("");
      const fresh = next.data.find((r) => r.id.startsWith("NK-"));
      navigate("Lead Data", { query: "NK-" });
      if (fresh && (cmd.op === "need" || cmd.entries.length === 1)) pick(fresh);
      else if (cmd.op === "add")
        message("Đã nhập " + cmd.entries.length + " Lead");
    } else if (cmd.op === "return") {
      close();
      message("Đã trả về Marketing · Chờ bổ sung");
    } else if (cmd.op === "follow" || cmd.op === "reply") {
      message(cmd.nextAt ? "Đã lưu lịch gọi lại" : "Đã lưu kết quả");
    } else if (cmd.op === "round") {
      setScenarios({ GERTIO: "Thành công", ROMADIO: "Thành công" });
      close();
    } else if (cmd.op === "step")
      message(next.flow.log.at(-1)?.title ?? "Đã lưu bước " + (cmd.step + 1));
  }
  const tasks = snapshot?.marketing
    ? todo(snapshot.marketing).filter(([, n]) => n)
    : [];
  const overdue =
    snapshot?.marketing?.desk?.work.filter(
      (w) => w.state !== "Hoàn tất" && w.owner === seat,
    ) ?? [];
  const alerts = issues(s),
    waiting = pending(s, role),
    due = tickets.filter((r) => alarms(r, now).length),
    n =
      systemFeed.unread.length +
      overdue.length +
      alerts.length +
      waiting.length +
      due.length +
      tasks.reduce((s, [, v]) => s + v, 0);
  const display =
    page === "CRM Kinh doanh" ? data.filter((r) => r.stage >= 4) : data;
  const canSee = access(role, "leads");
  const open = useCallback((p: Pane) => {
    pick(null);
    filterAlerts("");
    limitSales(false);
    expand(false);
    query("");
    drawer(p);
  }, []);
  const close = () => open("");
  useEffect(() => {
    const sync = () => {
      const next = anchored();
      subPage(location.hash.slice(1));
      setMapping(location.hash === "#map");
      if (/^#(studio|calendar|reports)\b/.test(location.hash)) window.scrollTo(0, 0);
      setPage(
        canVisit(seat, next)
          ? next
          : seat === "Quản trị"
            ? "Trung tâm kết nối"
            : "Dashboard",
      );
      open("");
      apply({});
      show(false);
      intakeMode("");
    };
    // A tab can return from the browser cache with a different shared profile.
    function checkProfile(){
      if(profileChanged()) location.reload();
    }
    const listen = ["pageshow","focus","vk-group","hashchange"];
    for(const event of listen) window.addEventListener(event,checkProfile);
    window.addEventListener("hashchange", sync);
    return () => {
      for(const event of listen) window.removeEventListener(event,checkProfile);
      window.removeEventListener("hashchange", sync);
    };
  }, [seat, open]);
  function navigate(p: Page, criteria: Criteria = {}) {
    close();
    go(
      canVisit(seat, p)
        ? p
        : canPortal(seat)
          ? "Trung tâm kết nối"
          : "Dashboard",
    );
    if (
      p === "Báo cáo" &&
      snapshot?.marketing &&
      !snapshot.marketing.steps.includes(p)
    )
      void run({ op: "marketing", task: { kind: "read", page: p } });
    apply(criteria);
    window.scrollTo(0, 0);
  }

  async function selectRole(r: Seat, id?: string) {
    const next = await run(r);
    if (!next) return;
    close();
    apply({});
    period({});
    if (previewB){scopeB("");periodB(28);setCid("C1");if(canVisit(r,page))go(page)}
    if (!canVisit(r, page))
      go(
        r === "Huy"
          ? "Email"
          : canPortal(r)
            ? "Trung tâm kết nối"
            : "Dashboard",
      );
    if (id) {
      const row = next.data.find((t) => t.id === id);
      if (row) {
        go("CRM Kinh doanh");
        apply({ query: id });
        pick(row);
      }
    }
    message(seatName(r));
  }
  function explore(name: string, filter: Criteria) {
    setFocus(filter);
    title(name);
    open("records");
  }
  function advance(b: Brand, i: number, who: Role, fault: Fault) {
    if (who !== role && who !== "Cổng" && who !== "Hệ thống") return;
    void send({ op: "step", brand: b, step: i, fault });
  }
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => message(""), 2900);
      return () => clearTimeout(t);
    }
  }, [toast]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") expand(false);
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !present &&
        !document.querySelector("dialog")
      ) {
        e.preventDefault();
        open("search");
      }
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [present, open]);
  useEffect(() => {
    if (pane === "search") input.current?.focus();
  }, [pane]);
  const navigation = useRef<HTMLElement>(null);
  const ready = !!snapshot;
  useEffect(() => {
    const nav = navigation.current;
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !current || !nav.clientHeight) return;
    const box = nav.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.top < box.top || item.bottom > box.bottom) {
      nav.scrollTop += item.top - box.top - (box.height - item.height) / 2;
    }
  }, [ready, page, seat, mobile, slim, present]);

  useEffect(() => {
    if (!mobile) return;
    const opener = document.querySelector<HTMLElement>(
      '[aria-controls="marketing-nav"]',
    );
    navigation.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.focus({ preventScroll: true });
    return () => opener?.focus({ preventScroll: true });
  }, [mobile]);

  const launcher = <LauncherButton className="icon gridicon" label="Chuyển khu vực" />;
  const brand = (
    <a className="brand" href="home.html" aria-label="Bàn Làm Việc · VinaKIN">
      <i aria-hidden="true" className="brandMark" style={{ backgroundImage: "url(" + LOGO + ")" }} />
      <b>VinaKIN</b>
    </a>
  );
  function menu(p: Page, j: number) {
    const Icon = isTool(p) ? icons[p] : navIcons[j];
    return (
      <button
        className="navitem"
        key={p}
        aria-label={p}
        aria-current={!mapping && p === page ? "page" : undefined}
        title={p}
        onClick={() => navigate(p)}
      >
        <Icon />
        <span>{p}</span>
        {p === "Lead Data" && <em>{data.length}</em>}
        {p === "Trung tâm kết nối" && alerts.length > 0 && (
          <em>{alerts.length}</em>
        )}
      </button>
    );
  }
  const resultList =
    pane === "search"
      ? filterRows(data, { query: q })
      : filterRows(data, focus);
  const portal = page === "ROMADIO" || page === "GERTIO" ? page : null;
  const [scenarios, setScenarios] = useState<Record<Brand, Fault>>({
    GERTIO: "Thành công",
    ROMADIO: "Thành công",
  });
  const ctx: Ctx | null = snapshot?.marketing
    ? {
        m: snapshot.marketing,
        reportScope: previewB ? {campaign:scope,days:range} : undefined,
        tickets,
        seat,
        now,
        go: navigate,
        pick,
        cid,
        setCid,
        clock: () => void send({ op: "clock" }),
        canExport: access(role, "export"),
        act: async (task) => {
          const next = await run({ op: "marketing", task });
          if (!next) return false;
          if (task.kind === "capture" && next.data.find(isTicket)?.id === tickets[0]?.id) {
            message("Đã giữ yêu cầu để xác minh liên hệ. Xem " + (previewB ? "Lỗi và đối soát." : "Lead Data."));
            return false;
          }
          message(
            task.kind === "capture"
              ? "Đã tạo nhu cầu · " + (next.data.find(isTicket)?.id ?? "")
              : trial?"Đã lưu trong phòng thử":"Đã lưu trong trình duyệt",
          );
          return true;
        },
      }
    : null;
  const source = snapshot?.marketing ?? snapshot?.emailSources;
  if (needsSelection()) return <main className="loading">
    <h1>Chưa có quyền Marketing</h1>
    <p>Tài khoản hiện tại chưa có phạm vi Marketing tương ứng. Không hiển thị hồ sơ.</p>
    <a href="home.html">Bàn Làm Việc</a>
  </main>;
  if (!snapshot && trial && offline)return <OfflineEntry/>;
  if (!snapshot)
    return (
      <main className="loading">
        {offline ? (
          <>
            <p>
              Chưa mở được dữ liệu thử. Hãy kiểm tra quyền lưu dữ liệu của trình
              duyệt.
            </p>
            <button onClick={() => location.reload()}>Tải lại</button>
          </>
        ) : (
          "Đang tải CRM Marketing…"
        )}
      </main>
    );
  return (
    <SheetDrop feature={3} target=".shell main" label="khách hàng tiềm năng"
      open={canAdd && !mode && !pane && !saving && !lead && !previewB ? () => intakeMode("upload") : undefined}>
    <div
      className={
        (dark ? "dark " : "light ") +
        (slim ? "slim " : "") +
        (mobile ? "mobile " : "") +
        "shell mkt" + (previewB?" mkt11":"")
      }
    >
      {present ? (
        <Show data={previewB&&dashboardB?data.filter(r=>inReport(r,29-range)&&(!scope||snapshot?.marketing?.attribution[r.id]===scope)):data} exit={() => show(false)} />
      ) : (
        <>
          <ApplicationPicker showPinned portable marketing marketingV10 light={!dark} />
          {mobile && (
            <button
              aria-label="Đóng thanh bên"
              className="backdrop"
              onClick={() => expand(false)}
            />
          )}
          <aside className="sidebar" id="marketing-nav">
            <div className="identity">
              {launcher}
              {brand}
              <button
                aria-label="Đóng menu"
                className="icon compactOnly push"
                onClick={() => expand(false)}
              >
                <X />
              </button>
            </div>
            {!previewB&&<button className="navitem op-toggle" title="Sơ đồ vận hành" aria-label="Sơ đồ vận hành"
              aria-current={mapping?"page":undefined} onClick={()=>{
                close(); setMapping(true); history.pushState(null,"","#map"); window.scrollTo(0,0);
              }}>
              <Network/><span>Sơ đồ vận hành</span>
            </button>}
            <nav ref={navigation} aria-label="CRM Marketing">
              {previewB?sections.map(([section,items])=>{
 const shown=items.map(([name,tabs])=>({name,tab:tabs.find(([,p,h])=>canVisit(seat,p)&&(!h||h!=="map"||canVisit(seat,"Báo cáo")))})).filter(it=>it.tab);
 const active=shown.some(it=>it.name===group?.[0]);
 const collapsed=!slim&&!active&&fold.includes(section);
 return shown.length?<section key={section}><button className="navhead" disabled={active} aria-expanded={!collapsed} onClick={()=>setFold(collapsed?fold.filter(n=>n!==section):[...fold,section])}>{section}{collapsed?<ChevronRight size={14}/>:<ChevronDown size={14}/>}</button>
 {!collapsed&&shown.map(({name,tab})=>{
 if(!tab)return null;
 const [,p,h]=tab;
 const Icon=name==="Tiếp nhận dữ liệu"?icons["Hộp thư"]:name==="Đăng đa kênh"?Network:isTool(p)?icons[p]:navIcons[pages.indexOf(p)];
 return <button className="navitem" key={name} title={name} aria-label={name} aria-current={group?.[0]===name?"page":undefined} onClick={()=>h?jumpB(h):navigate(p)}><Icon/><span>{name}</span>{name==="Khách hàng"&&tickets.length>0&&<em>{tickets.length}</em>}</button>
 })}</section>:null
 }):areas.map(([name, list]) => {
                const available = list.filter((p) => canVisit(seat, p));
                const closed =
                  !slim && fold.includes(name) && !list.includes(page);
                return available.length ? (
                  <section key={name}>
                    <button
                      className="navhead"
                      aria-expanded={!closed}
                      disabled={list.includes(page)}
                      onClick={() =>
                        setFold(
                          closed
                            ? fold.filter((v) => v !== name)
                            : [...fold, name],
                        )
                      }
                    >
                      {name}
                      {closed ? (
                        <ChevronRight size={14} />
                      ) : (
                        <ChevronDown size={14} />
                      )}
                    </button>
                    {!closed && available.map((p) => menu(p, pages.indexOf(p)))}
                  </section>
                ) : null;
              })}
            </nav>
            <button
              className="navitem fold"
              onClick={() => compact(!slim)}
              aria-expanded={!slim}
              aria-label={slim ? "Mở rộng menu" : "Thu gọn menu"}
            >
              {slim ? <PanelLeftOpen /> : <PanelLeftClose />}
              <span>Thu gọn menu</span>
            </button>
          </aside>
          <div className="content">

            <header>
              <div className="compactOnly phoneBrand">
                {launcher}
                {brand}
              </div>
              <span className="crumb">CRM Marketing</span>
              <ChevronRight className="crumb" size={15} />
              <strong title={heading}>{heading}</strong>
              <button
                className="icon compactOnly"
                aria-label="Mở menu"
                aria-controls="marketing-nav"
                aria-expanded={mobile}
                onClick={() => expand(true)}
              >
                <Menu />
              </button>
              <div className="push actions">
                <button
                  className="finder"
                  aria-label="Tìm kiếm"
                  onClick={() => open("search")}
                >
                  <Search size={17} />
                  <span>Tìm Lead, chức năng…</span>
                  <kbd>Ctrl K</kbd>
                </button>
                {canPortal(seat) && (
                  <button
                    className="btn show"
                    title="Trình bày"
                    aria-label="Trình bày"
                    onClick={() => show(true)}
                  >
                    <Presentation />
                    <span>Trình bày</span>
                  </button>
                )}
                <button
                  className="icon extra"
                  aria-label="Đổi giao diện"
                  title="Đổi giao diện"
                  onClick={toggleTheme}
                >
                  {dark ? <Sun /> : <Moon />}
                </button>
                <button
                  className="icon"
                  aria-label="Thông báo"
                  title="Thông báo"
                  onClick={() => open("alerts")}
                >
                  <Bell />
                  {n > 0 && <sup>{n}</sup>}
                </button>
                <button
                  className="icon extra"
                  aria-label="Hướng dẫn"
                  title="Hướng dẫn"
                  onClick={() => open("guide")}
                >

                  <CircleHelp />
                </button>
                {canVisit(seat, "Cài đặt") && (
                  <button className="icon extra" title="Cài đặt" aria-label="Cài đặt Marketing" onClick={() => navigate("Cài đặt")}>
                    <Settings />
                  </button>
                )}
                <button className="icon" title="Chức năng mở rộng" aria-label="Chức năng mở rộng" onClick={() => open("more")}>
                  <Ellipsis />
                </button>
                <button
                  className="avatar"
                  title={"Tài khoản · " + seatName(seat)}
                  aria-label={"Tài khoản · " + seatName(seat)}
                  onClick={() => open("account")}
                >
                  <span>
                    {["GĐ", "MK", "S", "QL", "QT"][team.indexOf(role)]}
                  </span>
                </button>
              </div>
            </header>
            <main>
              {previewB && !trial && <div className="bline bPublic"><span>Bản dùng thử · Chỉ nhập dữ liệu giả định</span>{canVisit(seat, "CRM Kinh doanh") && <a className="link" href="business-pheu.html#crm-customers">Kinh doanh B ↗</a>}</div>}
              {offline && (
                <p className="notice" role="alert">
                  Chưa đọc được dữ liệu trên máy · Đang hiện lần tải cuối.{" "}
                  <button className="link" onClick={() => location.reload()}>
                    Tải lại
                  </button>
                </p>
              )}
              {previewB&&group&&group[1].length>1&&<div className="bnav" aria-label="Chức năng trong mục">{group[1].filter(([,p,h])=>canVisit(seat,p)&&(h!=="permissions"||seat==="Quản trị")&&(h!=="capture"||role==="Sale")&&(!h||h!=="work"||ctx)).map(([name,p,h])=><button key={name} aria-pressed={route===(h??anchors[p])} onClick={()=>h?jumpB(h):navigate(p)}>{name}</button>)}</div>}
 {previewB&&route==="map"&&<FlowB snap={snapshot} go={jumpB}/>}
 {previewB&&route==="campaign"&&<AnalyticsB campaign snap={snapshot} cid={cid} days={range} go={jumpB} pick={pick}/>}
 {previewB&&role==="Sale"&&["dashboard","sales"].includes(route)&&<div className="bview"><div className="bline"><strong>CRM Kinh doanh · {seatName(seat)}</strong><button className="bmain" onClick={()=>jumpB("capture")}>Ghi nhận khách</button></div></div>}
 {previewB&&studioRoute(route)?<Studio unsubscribe={async id => !!(await run({ op: "marketing", task: {
                   kind: "consent", id, channel: "Email", grant: false, proof: "Hủy nhận tại Phân nhóm",
                 } }))} marketing={snapshot.marketing} focus={history.state?.studioFocus} key={seat+route} route={route} user={seat} rows={tickets} go={jumpB} pick={id=>pick(tickets.find(x=>x.id===id)??null)}/>:previewB&&journeys.includes(route)?<CustomersB key={seat+route} snap={snapshot} rows={tickets} route={route} run={run} pick={pick} go={jumpB} refresh={refresh}/>:dashboardB?<Funnel analytics={route==="dashboard"?<AnalyticsB snap={snapshot} cid={scope} days={range} go={jumpB} pick={pick}/>:null} key={seat+route} ctx={ctx} rows={data} route={route} open={pick} goto={jumpB} present={()=>show(true)} cid={scope} choose={(value)=>{scopeB(value);if(value)setCid(value)}} days={range} period={periodB}/>:toolsB&&ctx?<ToolsB key={seat+route+cid} ctx={ctx} route={route} goto={jumpB} exec={async(action)=>!!(await run({op:"desk",action}))}/>:mapping ? <OperationMap key={seat} visit={navigate} allowed={tag=>canVisit(seat,tag)}
                canImport={seat==="Giám đốc"||seat==="Marketing"} data={tickets} busy={saving}
                submit={async cmd=>!!(await run(cmd))}/> : <>
              {ctx && page !== "Email" && page !== "Workflow" && (
                <Workbench
                  key={`workbench:${seat}:${page}`}
                  ctx={ctx}
                  page={page}
                  exec={async (action) => !!(await run({ op: "desk", action }))}
                />
              )}
              {canSee &&
                (page === "Lead Data" || page === "CRM Kinh doanh") && (
                  <Follow
                    items={due}
                    now={now}
                    sales={page === "CRM Kinh doanh"}
                    choose={(value) => {
                      open("alerts");
                      filterAlerts(value);
                      limitSales(page === "CRM Kinh doanh");
                    }}
                  />
                )}
              {page === "CRM Kinh doanh" && (
                <SaleTasks
                  origin="marketing-v10"
                  tasks={snapshot.emailTasks}
                  tickets={tickets}
                  user={seat}
                  open={(id) => pick(tickets.find((x) => x.id === id) ?? null)}
                  act={async (action) => !!(await run({ op: "email", action }))}
                />
              )}
              {previewB&&ctx&&page==="Workflow"&&route==="workflow"?<><ToolsB ctx={ctx} route={route} goto={jumpB} exec={async(action)=>!!(await run({op:"desk",action}))}/><Suite page="Workflow" ctx={ctx}/></>:source &&
              snapshot.email &&
              (page === "Email" || page === "Workflow") ? (
                <EmailHub
                  key={page}
                  hub={snapshot.email}
                  origin="marketing-v10"
                  workflow={page === "Workflow"}
                  now={now}
                  user={seat}
                  tickets={tickets}
                  posts={source.posts}
                  campaigns={source.campaigns}
                  env={{ marketing: source }}
                  canExport={access(role, "export") && seat !== "Huy"}
                  exec={async (action) =>
                    !!(await run({ op: "email", action }))
                  }
                  change={selectRole}
                  go={navigate}
                  open={(id) => pick(tickets.find((t) => t.id === id) ?? null)}
                  upload={() => {
                    navigate("Lead Data");
                    intakeMode("upload");
                  }}
                >
                  {ctx && (
                    <>
                      <Workbench
                        ctx={ctx}
                        page={page}
                        exec={async (action) =>
                          !!(await run({ op: "desk", action }))
                        }
                      />
                      <Suite key={page + seat} page={page} ctx={ctx} />
                    </>
                  )}
                </EmailHub>
              ) : (
                ctx &&
                isTool(page) && (
                  <Suite key={page + seat} page={page} ctx={ctx} />
                )
              )}
              {ctx && page === "Trung tâm kết nối" && <Connectors ctx={ctx} />}
              {page === "Dashboard" && (
                <Dash
                  profile={seat}
                  overview={ctx && <Overview ctx={ctx} />}
                  mascot={MASCOT}
                  portals={canPortal(seat)}
                  notify={() => open("alerts")}
                  waiting={waiting}
                  portal={navigate}
                  data={data}
                  s={s}
                  open={explore}
                  filter={dash}
                  setFilter={period}
                  logs={() => navigate("Trung tâm kết nối")}
                  present={() => show(true)}
                  table={() => navigate("Lead Data", dash)}
                />
              )}
              {canAdd && !previewB && snapshot.holds.filter(h => !h.result && "kind" in h.input)
                .map(h => <Resolve key={h.id} item={h} rows={tickets} run={run} />)}
              {(page === "Lead Data" || page === "CRM Kinh doanh") && (
                <Table
                  create={canAdd ? () => intakeMode("create") : undefined}
                  upload={canAdd ? () => intakeMode("upload") : undefined}
                  key={`leads:${seat}:${page}`}
                  sales={page === "CRM Kinh doanh"}
                  data={display}
                  f={f}
                  apply={apply}
                  select={pick}
                  canExport={access(role, "export")}
                  saveKey={seat + page}
                  notify={message}
                />
              )}
              {portal && (
                <Portal
                  fault={scenarios[portal]}
                  set={(v) => setScenarios({ ...scenarios, [portal]: v })}
                  key={portal + s.round}
                  s={s}
                  brand={portal}
                  pick={navigate}
                  role={role}
                  switchTo={selectRole}
                  logs={() => navigate("Trung tâm kết nối")}
                  reset={() => open("reset")}
                  openLead={() => {
                    const r = data.find((r) => r.ref === portal);
                    if (r) pick(r);
                  }}
                  next={advance}
                />
              )}
              {page === "Trung tâm kết nối" && (
                <Monitor s={s} role={role} open={navigate} />
              )}
              </>}
              <footer>
                {previewB&&<>{!trial && <><a className="link" href={"marketing-v10.html#"+anchors[page]}>Về bản V10</a> · </>}{canVisit(seat, "CRM Kinh doanh") && (!trial || 'trialAdmin' in snapshot && snapshot.trialAdmin === true) && <><a className="link" href="business-pheu.html#crm-customers">Kinh doanh B</a> · </>}Bản thử B · </>}
                Dữ liệu giả định · VinaKIN Marketing V10 · Lưu riêng ở trình
                duyệt này · Không gửi ra ngoài ·{" "}
                <a className="link" href="home.html">
                  Bàn Làm Việc · VinaKIN
                </a>{" "}
                {canVisit(seat, "Studio nội dung") && <a className="link" href="#studio">Studio nội dung</a>}{" "}
                <button className="link" onClick={refresh}>
                  Làm mới · {time(now)}
                </button>{" "}
                <button className="link" onClick={() => open("guide")}>
                  Hướng dẫn kiểm tra
                </button>
              </footer>
            </main>
            {!mobile && !pane && !lead && (
              <nav className="vk-phone-bar" aria-label="Lối tắt Marketing">
                {(previewB?["Dashboard","Studio nội dung","Lịch đăng","Email","Lead Data"] as const:["Dashboard", "Lead Data", "Chiến dịch", "Báo cáo"] as const)
                  .filter((p) => canVisit(seat, p))
                  .map((p) => {
                    const Icon = isTool(p)
                      ? icons[p]
                      : navIcons[pages.indexOf(p)];
                    return (
                      <button
                        key={p}
                        type="button"
                        aria-current={p === page ? "page" : undefined}
                        onClick={() => previewB&&p==="Studio nội dung"?jumpB("board"):previewB&&p==="Email"?jumpB("schedule"):previewB&&p==="Lịch đăng"?jumpB("planner"):navigate(p)}
                      >
                        <Icon />
                        {previewB&&p==="Studio nội dung"?"Nội dung":p === "Dashboard"
                          ? previewB?"Hôm nay":"Dashboard"
                          : previewB&&p==="Lịch đăng"?"Lịch":p === "Lead Data"
                            ? previewB?"Lead":"Khách hàng"
                            : p}
                      </button>
                    );
                  })}
                <button type="button" onClick={() => expand(true)}>
                  <Menu />
                  Thêm
                </button>
              </nav>
            )}
          </div>
          {canAdd &&
            mode !== "" &&
            (() => {
              const Form = mode === "upload" ? Upload : Create;
              return (
                <Form
                  extraSources={snapshot?.marketing?.settings.filter(s=>s.name==="Nguồn").map(s=>s.title)}
                  existing={tickets.flatMap((v) =>
                    v.intake ? [v.intake] : [],
                  )}
                  finish={finish}
                  exit={() => intakeMode("")}
                />
              );
            })()}
          {pane && !lead && (
            <Drawer
              title={
                {
                  alerts: "Thông báo",
                  search: "Tìm kiếm",
                  account: "Tài khoản",
                  guide: "Hướng dẫn kiểm tra",
                  records: label,
                  apps: "Các mục Marketing",
                  more: "Chức năng mở rộng",
                  reset: "Bắt đầu lượt thử mới?",
                }[pane]
              }
              close={close}
            >
              {pane === "apps" && (
                <>
                  {pages.map((p, i) => {
                    const Icon = isTool(p) ? icons[p] : navIcons[i];
                    return (
                      canVisit(seat, p) && (
                        <button
                          key={p}
                          className="task"
                          onClick={() => navigate(p)}
                        >
                          <Icon />
                          {p}
                          <ChevronRight className="push" />
                        </button>
                      )
                    );
                  })}
                </>
              )}
              {pane === "account" && (
                <>
                  {previewB&&ctx&&<><button className="item" onClick={()=>navigate("Bắt đầu sử dụng")}>Bắt đầu sử dụng</button><button className="item" onClick={()=>jumpB("audit")}>Rà soát chiến dịch</button></>}
                  <a href="people.html?tab=personal&role=VNK01" className="item">Hồ sơ cá nhân</a>
                  <a href="people.html?tab=groups&mine=1&role=VNK01" className="item">Nhóm của tôi</a>
                  <a href="home.html#suite-account" className="item">Tài khoản cá nhân · Bàn Làm Việc</a>
                </>
              )}
              {(pane === "more" || pane === "account") && (
                <>
                  <button className="task" onClick={() => open("apps")}>
                    <Menu />Các mục Marketing
                  </button>
                  {canPortal(seat) && (
                    <button className="task" onClick={() => { close(); show(true); }}>
                      <Presentation />Trình bày hành trình đại lý
                    </button>
                  )}
                  {canVisit(seat, "Cài đặt") && (
                    <button className="task" onClick={() => navigate("Cài đặt")}>
                      <Settings />Cài đặt Marketing
                    </button>
                  )}
                  <button className="task" onClick={() => open("search")}>
                    <Search />
                    Tìm kiếm
                  </button>
                  <button className="task" onClick={toggleTheme}>
                    {dark ? <Sun /> : <Moon />}Đổi giao diện
                  </button>
                  <button className="task" onClick={() => open("guide")}>
                    <Info />
                    Hướng dẫn
                  </button>
                </>
              )}
              {pane === "reset" && (
                <>
                  <p>
                    Khôi phục hai cổng thử về hạng Bạc. Phiếu và nhật ký của
                    lượt thử này sẽ được thay bằng lượt mới. Lead nhập riêng và
                    bộ lọc đã lưu được giữ nguyên.
                  </p>
                  <div className="actions">
                    <button className="btn" onClick={close}>
                      Hủy
                    </button>
                    <button
                      className="btn primary"
                      onClick={() =>
                        seat === "Giám đốc"
                          ? send({ op: "round" })
                          : selectRole("Giám đốc")
                      }
                    >
                      {seat === "Giám đốc"
                        ? "Bắt đầu lượt mới"
                        : "Chuyển vai Giám đốc"}
                    </button>
                  </div>
                </>
              )}
              {pane === "guide" && (
                <>
                  <h3>1. Xem nhanh</h3>
                  <p>
                    Chọn Trình bày, chọn cổng và tình huống rồi bấm Chạy thử.
                    Tạm dừng, lùi bước hoặc bấm Gửi lại để xem cách xử lý lỗi.
                  </p>
                  <p>
                    Trong Trình bày, chọn Biểu đồ Lead để phân tích theo nguồn
                    và ngày. Ở Lead Data, có thể tạo hoặc nhập hồ sơ thử từ
                    Excel. Địa bàn còn thiếu sẽ chờ phân công.
                  </p>
                  <h3>2. Làm từng bước</h3>
                  <p>
                    Mở GERTIO hoặc ROMADIO. Chọn tình huống trước khi gửi hạng.
                    Làm theo nút chuyển vai, sau đó bấm hành động của từng
                    người. Giám đốc duyệt, hệ thống trả hạng về đúng cổng. Bấm
                    Đối soát hạng để kết thúc.
                  </p>
                  <h3>3. Kiểm tra</h3>
                  <p>
                    Vào Trung tâm kết nối với vai Giám đốc hoặc Quản trị. Bấm
                    từng dòng để kiểm tra mã và phiên bản. Khi gửi lại, số lần
                    ghi phải là 1. Mỗi cổng có mã đại lý riêng.
                  </p>
                  <p className="notice">
                    Chế độ Trình bày minh họa riêng. Thao tác ngoài Trình bày
                    lưu ở trình duyệt này. Lịch được kiểm tra khi mở trang. Tải
                    lại sẽ về vai Giám đốc. Chỉ nhập dữ liệu giả.
                  </p>
                  {canPortal(seat) && (
                    <div className="tools">
                      <button
                        className="btn primary"
                        onClick={() => {
                          close();
                          show(true);
                        }}
                      >
                        Trình bày
                      </button>
                      <button className="btn" onClick={() => open("reset")}>
                        Lượt thử mới
                      </button>
                    </div>
                  )}
                </>
              )}
              {pane === "alerts" && (
                <>
                  <SystemLine/>
                  <a href="home.html#suite-alerts" className="item">Cảnh báo liên ứng dụng</a>
                  {tasks.map(([p, num, label]) => (
                    <button
                      key={p}
                      className="task"
                      onClick={() => navigate(p)}
                    >
                      {num} {label}
                      <ArrowRight className="push" />
                    </button>
                  ))}
                  {overdue.map((w) => (
                    <button
                      className="task"
                      key={w.id}
                      onClick={() => navigate("Dashboard")}
                    >
                      <AlertTriangle />
                      {now > w.due ? "Quá hạn" : "Việc cần làm"} · {w.title} ·{" "}
                      {w.page}
                    </button>
                  ))}
                  {alerts.map((c) => (
                    <button
                      className="task"
                      key={c.brand}
                      onClick={() => navigate(c.brand)}
                    >
                      <AlertTriangle />
                      {c.brand} · {c.fault}
                      <ArrowRight className="push" />
                    </button>
                  ))}
                  {waiting.map((c) => (
                    <button
                      className="task"
                      key={c.brand}
                      onClick={() => navigate(c.brand)}
                    >
                      <BriefcaseBusiness />
                      {c.brand} · {action[c.step]}
                      <ArrowRight className="push" />
                    </button>
                  ))}
                  {canSee && (
                    <Alerts
                      items={salesOnly ? due.filter((r) => r.stage >= 4) : due}
                      label={reason}
                      set={filterAlerts}
                      salesQueue={salesOnly}
                      now={now}
                      seat={seat}
                      pick={pick}
                      send={send}
                    />
                  )}
                  {!n && !canSee && <Blank />}
                </>
              )}
              {(pane === "search" || pane === "records") && (
                <>
                  {pane === "search" ? (
                    <label className="search">
                      <Search />
                      <input
                        ref={input}
                        placeholder="Tên, mã, thương hiệu, khu vực…"
                        aria-label="Từ khóa"
                        value={q}
                        onChange={(e) => query(e.target.value)}
                      />
                    </label>
                  ) : (
                    <button
                      className="btn primary"
                      onClick={() => navigate("Lead Data", focus)}
                    >
                      Mở bảng · {resultList.length} hồ sơ
                      <ArrowUpRight />
                    </button>
                  )}
                  {pane === "search" && <a href="home.html#suite-search" className="item">Tìm trên Bàn Làm Việc</a>}
                  {pane === "search" &&
                    pages
                      .filter(
                        (p) =>
                          canVisit(seat, p) &&
                          p.toLowerCase().includes(q.toLowerCase()),
                      )
                      .map((p) => (
                        <button
                          key={p}
                          className="task"
                          onClick={() => navigate(p)}
                        >
                          {p}
                          <ChevronRight className="push" />
                        </button>
                      ))}
                  {canSee && (
                    <>
                      <p>{resultList.length} hồ sơ phù hợp</p>
                      {resultList.map((r) => (
                        <Item key={r.id} r={r} select={() => pick(r)} />
                      ))}
                      {!resultList.length && (
                        <Blank reset={() => navigate("Lead Data")} />
                      )}
                    </>
                  )}
                </>
              )}
            </Drawer>
          )}
          {lead && (
            <Drawer title="Hồ sơ Lead" close={() => pick(null)}>
              {pane && (
                <button className="link" onClick={() => pick(null)}>
                  <ChevronLeft />
                  Quay lại danh sách
                </button>
              )}
              <div className="profile">
                <span className="profileIcon">
                  <Users />
                </span>
                <div>
                  <h2>{lead.name}</h2>
                  <small>{lead.id}</small>
                </div>
              </div>
              <div className="flex">
                <Pill row={lead} />
                {lead.late && <span className="badge amber">Quá hạn</span>}
              </div>
              <div className="props">
                {[
                  ["Nhu cầu", lead.interest],
                  ["Thương hiệu", lead.brand],
                  ["Địa bàn", lead.region],
                  ...(isTicket(lead) && lead.firstSource && lead.firstSource !== lead.source
                    ? [["Nguồn đầu tiên", lead.firstSource]] : []),
                  ["Nguồn", [lead.source, snapshot?.marketing?.threads.find(t=>t.lead===lead.id && t.source==="Chatbot")?.source].filter(Boolean).join(" · ")],
                  ["Phụ trách", lead.owner],
                  ["Ngày nhận", receiptLabel(lead)],
                  ["Điểm tiềm năng", lead.points || "Chưa chấm"],
                ].map(([k, v]) => (
                  <div key={k}>
                    <span>{k}</span>
                    <b>{v}</b>
                  </div>
                ))}
              </div>
              {lead.intake && (
                <div className="props">
                  {[
                    ["Email", lead.intake.email],
                    ["Điện thoại", lead.intake.phone],
                    ["Công ty", lead.intake.company],
                    ["Hàng hóa", lead.intake.product],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <span>{k}</span>
                      <b>{v || "—"}</b>
                    </div>
                  ))}
                </div>
              )}
              {lead.ref && (
                <>
                  <p className="notice">
                    Hạng CRM · {tiers[s.cases[lead.ref].crm]}
                    <br />
                    {stateLabel(s.cases[lead.ref])}
                  </p>
                  <button
                    className="btn primary"
                    onClick={() => navigate(lead.ref!)}
                  >
                    Mở cổng {lead.ref}
                    <ArrowRight />
                  </button>
                </>
              )}
              {isTicket(lead) && (
                <WorkCard
                  key={[lead.id, lead.stage, lead.callAt].join(":")}
                  row={lead}
                  seat={seat}
                  now={now}
                  send={send}
                  switchTo={selectRole}
                  tickets={tickets}
                  pick={pick}
                />
              )}
              {lead.stage >= 4 && page !== "CRM Kinh doanh" && (
                <button
                  className="task"
                  onClick={() => navigate("CRM Kinh doanh", { query: lead.id })}
                >
                  <BriefcaseBusiness />
                  Xem phiếu bàn giao <ArrowRight className="push" />
                </button>
              )}
            </Drawer>
          )}
          {error && (
            <Drawer title="Chưa thể lưu" close={dismiss}>
              <p role="alert">{error}</p>
              <button className="btn" onClick={dismiss}>
                Kiểm tra lại
              </button>
            </Drawer>
          )}
          {saving && (
            <div className="toast" role="status">
              Đang lưu…
            </div>
          )}
          {toast && !saving && (
            <div className="toast" role="status">
              {toast}
            </div>
          )}
        </>
      )}
    </div>
    </SheetDrop>
  );
}
createRoot(document.getElementById("app")!).render(<><App /><PageStudio standalone /></>);
