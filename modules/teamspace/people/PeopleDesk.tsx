"use client";
import {useSystemFeed} from "../../../shared/ui/SystemNotices";
import { Proposals } from "./Proposals";
import { Bulletins } from "./Bulletins";
import { Personal } from "./Personal";
import { Directory } from "./ContactCard";
import {
  PersonImage,
  refreshPerson,
  usePinned,
  pinPerson,
} from "../../../shared/ui/PersonImage";
import { photoOf } from "../logic/personal";
import { useEffect, useState, useRef, useSyncExternalStore } from "react";
import {
  ContactRound,
  BookUser,
  Bell,
  LayoutDashboard,
  Users,
  Network,
  FileText,
  ArrowLeftRight,
  Shirt,
  MessagesSquare,
  Cable,
  UserPlus,
  LogOut,
  Settings,
  History,
  PanelLeft,
  Menu,
  CalendarClock,
  ClipboardCheck,
  Megaphone,
  Plus,
  ChevronRight,
  HelpCircle,
  X,
} from "lucide-react";
import {
  SuiteBrand,
  HeaderPanel,
  HeaderTools,
} from "../../../components/crm/SuiteHeader";
import { LauncherMenu } from "../../../components/crm/Launcher";
import { useTheme } from "../../../components/crm/Appearance";
import { payrollLinks } from "../../payroll/public";
import { linkedPeople } from "../../hr/public";
import { dayAt, schema, seed, type Book } from "../logic/model";
import {
  applyChange,
  emptyDirectory,
  presentation,
  dueNotices,
  scoped,
  type Change,
} from "../logic/directory";
import { Drawer } from "../Forms";
import { NewEmployee } from "./IntakeFields";
import { Audit, Context, Empty, initials, type Edit, type Patch } from "./Desk";
import { DirectoryList, Board, Structure } from "./DirectoryList";
import { Overview, Alerts } from "./Overview";
import { Profile, RecordForm, SettingsForm } from "./Profile";
import { Messages, Connections, Pending } from "./Operations";
import { FieldManager } from "./Catalog";
import { ExcelAction } from "./Documents";
import { ImportPeople } from "./ImportPeople";
const pages = [
  ["dashboard", "Dashboard", LayoutDashboard, "Tổng quan"],
  ["alerts", "Cảnh báo", Bell, ""],
  ["proposals", "Đề xuất & Phê duyệt", ClipboardCheck, ""],
  ["notices","Thông báo",Megaphone,""],
  ["personal", "Hồ sơ cá nhân", ContactRound, "Cá nhân"],
  ["directory", "Danh bạ nội bộ", BookUser, ""],
  ["list", "Danh sách nhân sự", Users, "Quản lý nhân sự"],
  ["org", "Cơ cấu tổ chức", Network, ""],
  ["contracts", "Hợp đồng lao động", FileText, ""],
  ["changes", "Biến động nhân sự", ArrowLeftRight, ""],
  ["equipment", "Đồng phục & Bảo hộ", Shirt, ""],

  ["board", "Tiếp nhận", UserPlus, "Quy trình"],
  ["exit", "Nghỉ việc", LogOut, ""],
  ["messages", "Trao đổi hồ sơ", MessagesSquare, ""],
  ["sync", "Đấu nối", Cable, "Hệ thống"],
  ["settings", "Thiết lập", Settings, ""],
  ["history", "Nhật ký", History, ""],
] as const;
function listen(callback: () => void) {
  window.addEventListener("popstate", callback);
  window.addEventListener("people-view", callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener("people-view", callback);
  };
}
const url = () => location.search;
export function PeopleDesk({ portable = false }: { portable?: boolean }) {
  const query = useSyncExternalStore(listen, url, () => "");
  const params = new URLSearchParams(query);
  const demo = params.get("sample") === "248";
  return (
    <Workspace
      key={String(demo)}
      demo={demo}
      portable={portable}
      params={params}
    />
  );
}
function Workspace({
  demo,
  portable,
  params,
}: {
  demo: boolean;
  portable: boolean;
  params: URLSearchParams;
}) {
  const [light, toggle] = useTheme(),
    [book, setBook] = useState<Book>(),
    [today, day] = useState(() => dayAt(Date.now())),
    [issue, fail] = useState(""),
    [error, warn] = useState(""),
    [note, message] = useState(""),
    [payroll, pay] = useState<Map<string, boolean>>(),
    [linked, links] = useState(new Set<string>()),
    [fold, collapse] = useState(false),
    [mobile, menu] = useState(false),
    [editing, change] = useState<Edit>(),
    [help, tips] = useState(false),
    [stale, flag] = useState(false);
  const key = demo ? "vk.people.presentation.1" : "vk.teamspace.preview.1";
  const busy = useRef(false);
  const [savingMember, setSavingMember] = useState(false);
  const view = params.get("view") || "";
  const tab =
    view === "import"
      ? "import"
      : view === "settings"
        ? "settings"
        : params.get("tab") || "dashboard";
  const role = params.get("role") || "hr";
  const editor = role === "hr";
  const importing = tab === "import" || params.has("excel");
  const page =
    pages.find((x) => x[0] === (tab === "import" ? "list" : tab)) ?? pages[0];
  const link = (s: string) => (portable ? s + ".html" : "/" + s);
  const canView =
    editor ||
    [
      "proposals","notices",
      "dashboard",
      "personal",
      "directory",
      "list",
      "contracts",
      "changes",
      "equipment",
      "messages",
      "history",
      "alerts",
    ].includes(page[0]);
  function go(patch: Patch) {
    const next = new URL(location.href);
    if ("tab" in patch) {
      for (const k of [...next.searchParams.keys()])
        if (!["sample", "role","seat"].includes(k)) next.searchParams.delete(k);
    }
    for (const [k, v] of Object.entries(patch))
      if (v) next.searchParams.set(k, v);
      else next.searchParams.delete(k);
    history[
      "tab" in patch || ("view" in patch && !!patch.view && !view)
        ? "pushState"
        : "replaceState"
    ](null, "", next);
    window.dispatchEvent(new Event("people-view"));
    menu(false);
    warn("");

    change(undefined);
  }
  const navigate = (tab: string) => go({ tab });
  function find() {
    const focus = () => {
      const input = document.querySelector<HTMLInputElement>(
        ".pp-main input[type=search]",
      );
      input?.focus();
      input?.select();
      return !!input;
    };
    if (!focus()) {
      navigate("list");
      requestAnimationFrame(focus);
    }
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        document
          .querySelector<HTMLButtonElement>(".pp-shell .vn-find")
          ?.click();
      }
      if (e.key === "Escape") menu(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    function load() {
      try {
        const raw = localStorage.getItem(key);
        const date = dayAt(Date.now());
        setBook(
          raw
            ? schema.parse(JSON.parse(raw))
            : demo
              ? presentation(date)
              : seed(date),
        );
        flag(false);
        fail("");
      } catch {
        fail(
          "Không đọc được dữ liệu. Bản lưu được giữ nguyên. Kiểm tra quyền lưu hoặc khôi phục bản sao.",
        );
      }
    }
    function check() {
      day(dayAt(Date.now()));
      try {
        links(demo ? new Set() : linkedPeople());
      } catch {
        links(new Set());
      }
      try {
        pay(!demo && editor ? payrollLinks() : undefined);
      } catch {
        pay(undefined);
      }
    }
    load();
    check();
    const sync = (e: StorageEvent) => {
      if (e.key === key) {
        if (
          document.querySelector(
            "dialog[open],.pp-importing,.pp-settings:focus-within,.pc-personal",
          )
        )
          flag(true);
        else load();
      }
      check();
    };
    const timer = setInterval(check, 60000);
    window.addEventListener("storage", sync);
    window.addEventListener("focus", check);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", check);
      clearInterval(timer);
    };
  }, [key, demo, editor]);
  useEffect(() => {
    if (note) {
      const t = setTimeout(() => message(""), 3800);
      return () => clearTimeout(t);
    }
  }, [note]);
  const pinned = usePinned();
  const requested = params.get("seat") || pinned;
  const actor = !editor ? role : tab === "proposals"
    ? (["manager", "accounting", "director"].includes(requested) || book?.staff.some(p => p.id === requested && p.phase === 2)
      ? requested : book?.staff.find(p => p.phase === 2)?.id || "manager")
    : requested || "hr";
  const feed=useSystemFeed(actor,demo);
  useEffect(() => {
    if (!book || demo || stale) return;
    try {
      const all = scoped(book, "hr", today);
      if (pinned && !all.some((p) => p.id === pinned && p.active))
        pinPerson("");
      for (const p of all)
        refreshPerson(
          p.id,
          photoOf(p, "avatar")?.file.key ?? "",
          p.active,
          !!p.info.personal?.about?.listed,
        );
    } catch {
      const warning = setTimeout(
        () => message("Chưa thể đồng bộ ảnh nội bộ trong trình duyệt này."),
        0,
      );
      return () => clearTimeout(warning);
    }
  }, [book, demo, today, pinned, stale]);
  if (!book || issue)
    return (
      <div role="status" className="ts-blocked">
        {issue || "Đang mở Thông tin nhân sự…"}
      </div>
    );
  const b = book,
    d = b.directory ?? emptyDirectory(),
    rows = scoped(b, role, today);
  const alerts = dueNotices(
    rows,
    d,
    today,
    editor && !demo ? linked : undefined,
    editor,
    editor && !demo ? payroll : undefined,
  );
  const outstanding = rows
    .flatMap((x) => x.info.requests ?? [])
    .filter((x) => x.state !== "Đã xác minh").length;
  const count = alerts.filter((a) => !a.done).length;
  const profile = rows.find((p) => p.id === view);
  const open = (id: string, index = 0) =>
    go({ view: id, panel: String(index) });
  const edit = (e: Edit) => {
    warn("");
    change(e);
  };
  const close = () => go({ view: "", panel: "" });
  async function save(id: string, c: Change) {
    if (busy.current) return false;
    busy.current = true;
    const adding = c.kind === "import" && view === "new";
    if (adding) setSavingMember(true);
    warn("");
    const commit = () => {
      const raw = localStorage.getItem(key);
      const rev = raw ? schema.parse(JSON.parse(raw)).rev : 0;
      if (stale || rev !== b.rev)
        throw Error("Đã có thay đổi ở trang khác. Hãy tải lại trước khi lưu.");
      const next = applyChange(b, role, id, c, new Date().toISOString(), rev);
      localStorage.setItem(key, JSON.stringify(next));
      setBook(next);
      if (c.kind !== "catalog") change(undefined);
      if (c.kind === "import") {
        if (params.has("excel")) go({ excel: "" });
        else navigate("list");
      }
      message("Đã lưu · " + next.directory?.events[0]?.action);
      return true;
    };
    try {
      return navigator.locks
        ? await navigator.locks.request(key, commit)
        : commit();
    } catch (e) {
      warn(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Chưa lưu được. Kiểm tra dữ liệu và dung lượng trình duyệt.",
      );
      return false;
    } finally {
      busy.current = false;
      if (adding) setSavingMember(false);
    }
  }
  const roles = {
    hr: "Nhân sự",
    ...Object.fromEntries(
      rows.filter((p) => p.active).map((p) => [p.id, p.name]),
    ),
  };
  if (!editor && !rows.length)
    return (
      <div role="alert" className="ts-blocked">
        Không có quyền truy cập hồ sơ.
      </div>
    );
  const badges: Record<string, number> = {
    alerts:count,
    notices:feed.unread.length,
    proposals:feed.unread.filter(i=>i.target==="proposals").length,
    personal: editor
      ? rows.filter((p) =>
          p.info.personal?.changes.some((c) => c.status === "Chờ duyệt"),
        ).length
      : 0,
    messages: outstanding,
    sync: d.packets?.filter((x) => x.status !== "Đã nhận").length ?? 0,
    contracts: rows.filter(
      (r) => !r.left && r.due !== undefined && r.due >= 0 && r.due <= 30,
    ).length,
    board: rows.filter((r) => !r.quit && r.info.stage < 6).length,
    exit: rows.filter((r) => r.quit && r.info.exit < 4).length,
  };
  return (
    <Context.Provider
      value={{
        book: b,
        rows,
        today,
        d,
        params,
        role,
        editor,
        demo,
        linked,
        payroll: editor && !demo ? payroll : undefined,
        alerts,
        go,
        open,
        edit,
        save,
        link,
        message,
        error,
      }}
    >
      <div
        className={
          "shell ts pp-shell" +
          (light ? " light" : "") +
          (fold ? " pp-fold" : "") +
          (mobile ? " pp-mobile" : "")
        }
      >
        <LauncherMenu
          suite="people"
          portable={portable}
          light={light}
          showPinned={!demo}
        />
        <header className="ts-head vn-head">
          <SuiteBrand href={link("people")}>
            <span>Thông tin nhân sự</span>
          </SuiteBrand>
          <HeaderTools
            light={light}
            toggle={toggle}
            center={link("settings")}
            search={{ label: "Tìm mã, tên nhân viên…", run: find }}
            create={
              editor
                ? { label: "Thêm nhân viên", run: () => open("new") }
                : undefined
            }
            bell={
              <HeaderPanel actor={actor} isolated={demo} title="Thông báo" count={count + outstanding}>
                <button onClick={() => navigate("alerts")}>
                  {count} cảnh báo cần xử lý
                </button>
                <button onClick={() => navigate("messages")}>
                  {outstanding} yêu cầu hồ sơ đang mở
                </button>
                <button onClick={()=>navigate("proposals")}>Đề xuất & Phê duyệt</button>
              </HeaderPanel>
            }
            settings={
              editor
                ? { label: "Thiết lập", run: () => navigate("settings") }
                : undefined
            }
            extras={
              <>
                <button onClick={() => tips(true)}>
                  <HelpCircle size={17} />
                  Hướng dẫn nhân sự
                </button>
                <button onClick={() => navigate("dashboard")}>Dashboard</button>
              </>
            }
            account={
              <HeaderPanel
                title="Tài khoản"
                account={
                  editor ? (
                    "NS"
                  ) : (
                    <PersonImage token={photoOf(rows[0], "avatar")?.file.key}>
                      {initials(rows[0].name)}
                    </PersonImage>
                  )
                }
              >
                <button
                  onClick={(e) => {
                    e.currentTarget
                      .closest<HTMLElement>("[popover]")
                      ?.hidePopover();
                    navigate("personal");
                  }}
                >
                  Hồ sơ cá nhân
                </button>
                <label>
                  Vai trò
                  <select
                    aria-label="Vai trò"
                    value={role}
                    onChange={(e) => {
                      e.target.closest<HTMLElement>("[popover]")?.hidePopover();
                      go({ tab: "dashboard", role: e.target.value });
                    }}
                  >
                    {Object.entries(roles).map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              </HeaderPanel>
            }
          />
        </header>
        {mobile && (
          <button
            aria-label="Đóng điều hướng"
            className="pp-shade"
            onClick={() => menu(false)}
          />
        )}
        <aside className="pp-side">
          <nav aria-label="Thông tin nhân sự">
            {pages
              .filter(
                ([id]) =>
                  editor ||
                  !["org", "sync", "board", "exit", "settings"].includes(id),
              )
              .map(([id, name, Icon, group]) => (
                <div key={id}>
                  {group && <small>{group}</small>}
                  <button
                    title={name}
                    aria-label={name}
                    aria-current={tab === id ? "page" : undefined}
                    onClick={() => navigate(id)}
                  >
                    <Icon size={18} />
                    <span>{name}</span>
                    {badges[id] > 0 && <b>{badges[id]}</b>}
                  </button>
                </div>
              ))}
          </nav>
          <a
            title="Quản lý ca làm việc"
            aria-label="Quản lý ca làm việc"
            href={link("hr") + "#shifts"}
          >
            <CalendarClock size={18} />
            <span>Quản lý ca làm việc</span>
          </a>
          <button
            className="pp-collapse"
            title="Thu gọn menu"
            onClick={() => collapse(!fold)}
          >
            <PanelLeft size={17} />
            <span>Thu gọn menu</span>
          </button>
        </aside>
        <main className="pp-main" key={role}>
          <div className="pp-heading">
            <button
              className="pp-hamb ts-btn"
              aria-label="Mở menu nhân sự"
              onClick={() => menu(!mobile)}
            >
              <Menu size={18} />
            </button>
            <div className="pp-heading-title">
              <span>
                Nhân sự <ChevronRight size={15} />
              </span>
              <h1>{page[1]}</h1>
            </div>
            <div className="pp-bar">
              {!importing &&
                [
                  "list",
                  "org",
                  "contracts",
                  "changes",
                  "equipment",
                  "board",
                  "exit",
                ].includes(page[0]) && <ExcelAction topic={page[0]} />}
              {editor && !importing && !["proposals","notices"].includes(tab) && (
                <button className="ts-btn ts-main" onClick={() => open("new")}>
                  <Plus size={17} />
                  Thêm nhân viên
                </button>
              )}
            </div>
          </div>
          {demo && (
            <p className="pp-info">
              Hồ sơ giả định lưu riêng, không chuyển sang Chấm công
              hoặc Bảng lương.
            </p>
          )}
          {stale && (
            <div role="alert" className="pp-info">
              Dữ liệu đã thay đổi ở tab khác.{" "}
              <button onClick={() => location.reload()}>Tải lại</button>
            </div>
          )}
          {error && !editing && (!view || importing) && (
            <div role="alert" className="ts-error">
              {error}
            </div>
          )}
          {!canView || (importing && !editor) ? (
            <Empty>Không có quyền truy cập mục này.</Empty>
          ) : importing ? (
            <ImportPeople key={params.get("excel") ?? "list"} />
          ) : page[0] === "proposals" ? (
            <Proposals key={params.get("seat")||role}/>
          ) : page[0] === "notices" ? (
            <Bulletins/>
          ) : page[0] === "personal" ? (
            <Personal />
          ) : page[0] === "directory" ? (
            <Directory />
          ) : page[0] === "dashboard" ? (
            <>
              <Pending />
              <Overview />
            </>
          ) : page[0] === "alerts" ? (
            <Alerts />
          ) : page[0] === "org" ? (
            <Structure />
          ) : page[0] === "messages" ? (
            <Messages />
          ) : page[0] === "sync" ? (
            <Connections />
          ) : page[0] === "settings" ? (
            <>
              <FieldManager />
              <SettingsForm />
            </>
          ) : page[0] === "history" ? (
            <Audit />
          ) : page[0] === "board" || page[0] === "exit" ? (
            <Board exit={page[0] === "exit"} />
          ) : (
            <div style={{ display: savingMember ? "none" : "contents" }}>
              <DirectoryList key={page[0]} tab={page[0]} />
            </div>
          )}
          {editor && !mobile && !demo && (
            <a className="pp-shift-link" href={link("hr") + "#shifts"}>
              <CalendarClock size={17} />
              Quản lý ca làm việc
            </a>
          )}
          <footer>Dữ liệu giả định · VinaKIN Group</footer>
        </main>
        {note && (
          <div className="pp-toast" role="status">
            {note}
            {editor && d.undoUpdate?.revision === book.rev && (
              <button
                onClick={() => {
                  message("");
                  navigate("history");
                }}
              >
                Xem hoàn tác
              </button>
            )}
            <button aria-label="Đóng thông báo" onClick={() => message("")}>
              <X size={16} />
            </button>
          </div>
        )}
        {help && (
          <Drawer
            title="Hướng dẫn nhân sự"
            dirty={false}
            error=""
            close={() => tips(false)}
          >
            <div className="ts-body">
              Bấm vào biểu đồ để xem danh sách. Chọn nhân viên để mở hồ sơ.
              Có thể nhập hàng loạt trong Thêm nhân viên. Khi nhập Excel, dùng mã bộ phận
              VP, CT hoặc KHO và ca HC, CA_CT hoặc CA_KHO. Chỉ sử dụng dữ liệu
              giả định.
            </div>
          </Drawer>
        )}
        {profile && !importing && (
          <Profile key={view} p={profile} close={close} />
        )}
        {editing && editor && (
          <RecordForm
            key={editing.action}
            state={editing}
            close={() => {
              change(undefined);
              warn("");
            }}
          />
        )}
        {view === "new" && !importing && editor && (
          <NewEmployee close={close} saving={savingMember} />
        )}
        {view && !profile && !["settings", "import", "new"].includes(view) && (
          <Drawer title="Hồ sơ" close={close} error="" dirty={false}>
            <Empty>Hồ sơ không có trong phạm vi được xem.</Empty>
          </Drawer>
        )}
      </div>
    </Context.Provider>
  );
}
