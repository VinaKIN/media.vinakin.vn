"use client";
import { SheetDrop } from "../../../shared/ui/SheetDrop";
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
  BriefcaseBusiness,
  UsersRound,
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
import { dayAt, schema, type Book } from "../logic/model";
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
import { Lifecycle, LifePanel, LifeTools } from "./Lifecycle";
import { SectionGroup, CompactSections } from "./SectionMenu";
import { currentSection } from "./sections";
import {
  Today,
  BranchMap,
  Movement,
  Allocation,
  Relief,
} from "./PeopleReports";
import { roster } from "../logic/workforce";
import { Overview, Alerts } from "./Overview";
import { Profile, RecordForm, SettingsForm } from "./Profile";
import { Messages, Connections, Pending } from "./Operations";
import { FieldManager } from "./Catalog";
import { ImportPeople } from "./ImportPeople";
import { PeopleLinks } from "./PeopleLinks";
import { Groups } from "./Groups";
import { withTeams } from "../logic/roster";
import { memberSample } from "../logic/groups";
import { intakeStages, exitStages } from "../logic/people-data";
import {
  areas,
  canVisit,
  primarySections,
  proposalSeat,
  inbox,
} from "./navigation";
import { load, store } from "../flow/logic/plan-store";

const pages = [
  ["dashboard", "Dashboard", LayoutDashboard, ""],
  ["proposals", "Phê duyệt & Đề xuất", ClipboardCheck, ""],
  ["list", "Danh sách nhân sự", Users, ""],
  ["groups", "Nhóm Công Ty", UsersRound, ""],
  ["alerts", "Cảnh báo", Bell, ""],
  ["notices", "Thông báo", Megaphone, ""],
  ["personal", "Hồ sơ cá nhân", ContactRound, ""],
  ["org", "Cơ cấu tổ chức", Network, ""],
  ["directory", "Danh bạ nội bộ", BookUser, "work"],
  ["contracts", "Hợp đồng lao động", FileText, "work"],
  ["changes", "Biến động nhân sự", ArrowLeftRight, "work"],
  ["equipment", "Đồng phục & Bảo hộ", Shirt, "work"],
  ["board", "Tiếp nhận", UserPlus, "work"],
  ["exit", "Nghỉ việc", LogOut, "work"],
  ["messages", "Trao đổi hồ sơ", MessagesSquare, "work"],
  ["sync", "Đấu nối", Cable, "tools"],
  ["settings", "Thiết lập", Settings, "tools"],
  ["history", "Nhật ký", History, "tools"],
] as const;
const titles = { work: "Nghiệp vụ nhân sự", tools: "Thiết lập nhân sự" };
const shortNames = {
  dashboard: "Dashboard",
  proposals: "Phê duyệt",
  list: "Nhân sự",
  groups: "Nhóm",
};

function useApprovalCount(actor: string, today: string, demo: boolean) {
  const [total, setTotal] = useState<number>();
  useEffect(() => {
    const key = demo ? store + ".sample" : store;
    function refresh() {
      try {
        setTotal(
          load(today, key).requests.filter((r) => inbox(r, actor, 4)).length,
        );
      } catch {
        setTotal(undefined);
      }
    }
    function changed(e: StorageEvent) {
      if (e.key === key || !e.key) refresh();
    }
    refresh();
    window.addEventListener("storage", changed);
    window.addEventListener("vk-plan-updated", refresh);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("vk-plan-updated", refresh);
    };
  }, [actor, demo, today]);
  return total;
}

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
      key={params.get("sample") || "shared"}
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
    [panel, menu] = useState<keyof typeof titles>(),
    [editing, change] = useState<Edit>(),
    [help, tips] = useState(false),
    [stale, flag] = useState(false);
  const separate = params.get("sample") === "25";
  const key = demo
    ? "vk.people.presentation.1"
    : separate
      ? "vk.people.groups.25"
      : "vk.teamspace.preview.1";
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
  const canView = canVisit(page[0], role);
  const area = areas[page[0]];
  const child = currentSection(area, tab, params, role);
  const section = child?.target.section;
  const heading =
    child && (section || child.target.box || tab !== area)
      ? child.title
      : page[1];
  const parent = pages.find(([id]) => id === area)!;
  function go(patch: Patch) {
    const next = new URL(location.href);
    if ("tab" in patch) {
      for (const k of [...next.searchParams.keys()])
        if (!["sample", "role", "seat"].includes(k))
          next.searchParams.delete(k);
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
    if ("tab" in patch) {
      document
        .querySelector<HTMLElement>(".pp-shell .vn-panel:popover-open")
        ?.hidePopover();
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    menu(undefined);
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
          withTeams(
            raw
              ? schema.parse(JSON.parse(raw))
              : demo
                ? presentation(date)
                : memberSample(date),
          ),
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
  const seat = proposalSeat(role, requested, book?.staff ?? []);
  const pending = useApprovalCount(seat, today, demo);
  const actor = tab === "proposals" ? seat : !editor ? role : requested || "hr";
  useEffect(() => {
    if (!book || demo || separate || stale) return;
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
  }, [book, demo, separate, today, pinned, stale]);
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
    roster(rows, d),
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
  if (!editor && !rows.length && !(role === "operations" && tab === "groups"))
    return (
      <div role="alert" className="ts-blocked">
        Không có quyền truy cập hồ sơ.
      </div>
    );
  const badges: Record<string, number> = {
    proposals: pending ?? 0,
    messages: outstanding,
    sync: d.packets?.filter((x) => x.status !== "Đã nhận").length ?? 0,
    contracts: rows.filter(
      (r) => !r.left && r.due !== undefined && r.due >= 0 && r.due <= 30,
    ).length,
    board: rows.filter((r) => !r.quit && r.info.stage < intakeStages.length - 1)
      .length,
    exit: rows.filter((r) => r.quit && r.info.exit < exitStages.length - 1)
      .length,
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
      <SheetDrop
        feature={15}
        target=".pp-list"
        label="hồ sơ nhân viên"
        open={
          canView &&
          editor &&
          tab === "list" &&
          !importing &&
          !view &&
          !savingMember &&
          !stale
            ? () => go({ excel: "list" })
            : undefined
        }
      >
      <div
        className={
          "shell ts pp-shell" +
          (light ? " light" : "") +
          (fold ? " pp-fold" : "")
        }
      >
        <LauncherMenu
          suite="people"
          fromOperations={role === "operations"}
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
            search={{
              label:
                role === "operations"
                  ? "Tìm nhóm…"
                  : "Tìm mã, tên nhân viên…",
              run: find,
            }}
            create={
              editor
                ? { label: "Thêm nhân viên", run: () => open("new") }
                : undefined
            }
            bell={
              role === "operations" ? undefined : (
                <HeaderPanel
                  actor={actor}
                  isolated={demo}
                  title="Thông báo"
                  count={count + outstanding}
                >
                  <button onClick={() => navigate("alerts")}>
                    {count} cảnh báo cần xử lý
                  </button>
                  <button onClick={() => navigate("messages")}>
                    {outstanding} yêu cầu hồ sơ đang mở
                  </button>
                  <button onClick={() => navigate("notices")}>
                    Thông báo công ty
                  </button>
                  <button onClick={() => navigate("proposals")}>
                    Phê duyệt & Đề xuất
                  </button>
                </HeaderPanel>
              )
            }
            settings={
              editor
                ? { label: titles.tools, run: () => menu("tools") }
                : undefined
            }
            extras={
              <>
                <button onClick={() => tips(true)}>
                  <HelpCircle size={17} />
                  Hướng dẫn nhân sự
                </button>
                {role !== "operations" && (
                  <>
                    <button onClick={() => navigate("dashboard")}>
                      Dashboard
                    </button>
                    <button onClick={() => menu("work")}>
                      {titles.work}
                    </button>
                    <button onClick={() => navigate("history")}>
                      Nhật ký
                    </button>
                  </>
                )}
              </>
            }
            account={
              <HeaderPanel
                title="Tài khoản"
                account={
                  editor || !rows.length ? (
                    editor ? (
                      "NS"
                    ) : (
                      "VH"
                    )
                  ) : (
                    <PersonImage token={photoOf(rows[0], "avatar")?.file.key}>
                      {initials(rows[0].name)}
                    </PersonImage>
                  )
                }
              >
                {role === "operations" ? (
                  <strong>Vận hành · Quản lý nhóm</strong>
                ) : (
                  <PeopleLinks />
                )}
              </HeaderPanel>
            }
          />
        </header>
        {panel && role !== "operations" && (
          <Drawer
            title={titles[panel]}
            dirty={false}
            error=""
            close={() => menu(undefined)}
          >
            <div className="ts-body pp-shortcuts">
              {pages
                .filter(
                  ([id, , , kind]) => kind === panel && canVisit(id, role),
                )
                .map(([id, name, Icon]) => (
                  <button key={id} onClick={() => navigate(id)}>
                    <Icon size={19} />
                    <span>{name}</span>
                    {!!badges[id] && <b>{badges[id]}</b>}
                    <ChevronRight size={16} />
                  </button>
                ))}
              {panel === "work" && !demo && (
                <a href={link("hr") + "#shifts"}>
                  <CalendarClock size={19} />
                  <span>Quản lý ca làm việc</span>
                  <ChevronRight size={16} />
                </a>
              )}
            </div>
          </Drawer>
        )}
        <aside className="pp-side">
          <nav aria-label="Thông tin nhân sự" key={area}>
            {primarySections
              .filter((id) => canVisit(id, role))
              .map((id) => {
                const [, name, Icon] = pages.find(([key]) => key === id)!;
                return (
                  <SectionGroup
                    key={id}
                    area={id}
                    name={name}
                    active={area === id}
                  >
                    <button
                      title={name}
                      aria-label={name}
                      aria-current={area === id ? "page" : undefined}
                      onClick={() => navigate(id)}
                    >
                      <Icon size={19} />
                      <span>{name}</span>
                      <span className="pp-short">{shortNames[id]}</span>
                      {badges[id] > 0 && <b>{badges[id]}</b>}
                    </button>
                  </SectionGroup>
                );
              })}
          </nav>
          <button
            className="pp-collapse"
            aria-label={fold ? "Mở rộng menu" : "Thu gọn menu"}
            title={fold ? "Mở rộng menu" : "Thu gọn menu"}
            onClick={() => collapse(!fold)}
          >
            <PanelLeft size={17} />
            <span>{fold ? "Mở rộng menu" : "Thu gọn menu"}</span>
          </button>
        </aside>
        <main className="pp-main" key={role}>
          <div className="pp-heading">
            <div className="pp-heading-title">
              {heading !== parent[1] && (
                <button
                  className="pp-link pp-parent"
                  onClick={() => navigate(area)}
                >
                  {parent[1]} <ChevronRight size={15} />
                </button>
              )}
              <h1>{heading}</h1>
            </div>
            <div className="pp-bar">
              {area === "list" && !importing && canView && (
                <button className="ts-btn" onClick={() => menu("work")}>
                  <BriefcaseBusiness size={17} /> Nghiệp vụ
                </button>
              )}
              {editor && !importing && tab === "list" && (
                <button
                  className="ts-btn"
                  onClick={() => go({ tab: "groups" })}
                >
                  Sắp xếp nhóm
                </button>
              )}
              {editor && !importing && tab === "board" && (
                <button
                  className="ts-btn"
                  onClick={() => go({ tab: "list", life: "trial" })}
                >
                  Xem thử việc
                </button>
              )}
              {editor &&
                !importing &&
                ["dashboard", "list", "board"].includes(tab) && (
                  <button
                    className="ts-btn ts-main"
                    onClick={() => open("new")}
                  >
                    <Plus size={17} />
                    Thêm nhân viên
                  </button>
                )}
            </div>
          </div>
          {canView && !importing && <CompactSections area={area} />}
          {demo && (
            <p className="pp-info">
              Hồ sơ giả định lưu riêng, không chuyển sang Chấm công hoặc Bảng
              lương.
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
          {editor && tab === "list" && !demo && !separate && !d.circles && (
            <div className="pp-info">
              Giữ nguyên danh sách đang có.{" "}
              <button
                className="pp-link"
                onClick={() => go({ tab: "list", sample: "25" })}
              >
                Xem riêng 25 hồ sơ mẫu
              </button>
            </div>
          )}
          {separate && (
            <div className="pp-info">
              25 hồ sơ mẫu · Vùng thử riêng{" "}
              <button
                className="pp-link"
                onClick={() => go({ tab: "list", sample: "" })}
              >
                Về danh sách chính
              </button>
            </div>
          )}
          {!canView ||
          (importing && !editor) ||
          (params.has("section") && !section) ? (
            <Empty>Không có quyền truy cập mục này.</Empty>
          ) : importing ? (
            <ImportPeople key={params.get("excel") ?? "list"} />
          ) : section === "today" ? (
            <Today waiting={pending} />
          ) : section === "distribution" ? (
            <BranchMap />
          ) : section === "movement" ? (
            <Movement />
          ) : section === "allocation" ? (
            <Allocation />
          ) : section === "relief" ? (
            <Relief />
          ) : page[0] === "proposals" ? (
            <Proposals key={params.get("seat") || role} />
          ) : page[0] === "notices" ? (
            <Bulletins />
          ) : page[0] === "personal" ? (
            <Personal />
          ) : page[0] === "groups" ? (
            <Groups />
          ) : page[0] === "directory" ? (
            <Directory />
          ) : page[0] === "dashboard" ? (
            <>
              {editor && <Lifecycle />}
              <Pending waiting={pending} />
              <Overview account={actor} />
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
              {editor && page[0] === "list" && <LifeTools />}
              {page[0] === "equipment" && (
                <div className="pp-bar">
                  <button
                    className="pp-chip"
                    aria-pressed={!params.has("assets")}
                    onClick={() => go({ assets: "" })}
                  >
                    Tất cả hồ sơ
                  </button>
                  <button
                    className="pp-chip"
                    aria-pressed={params.has("assets")}
                    onClick={() => go({ assets: "1" })}
                  >
                    Đang giữ tài sản
                  </button>
                  <small>
                    Mở hồ sơ để xem bảo hộ và mục Tài sản &amp; Bàn giao.
                  </small>
                </div>
              )}
              <DirectoryList key={page[0]} tab={page[0]} />
            </div>
          )}
          {editor &&
            canView &&
            !editing &&
            !importing &&
            !view &&
            !params.has("proposal") &&
            ["dashboard", "list", "groups"].includes(tab) && <LifePanel />}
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
              Từ Danh sách nhân sự, chọn Nghiệp vụ để xem hợp đồng, tiếp nhận
              và nghỉ việc. Mở chuông để xem thông báo, ảnh đại diện để xem hồ
              sơ cá nhân. Bấm vào biểu đồ để xem danh sách. Chọn nhân viên để
              mở hồ sơ. Có thể nhập hàng loạt trong Thêm nhân viên. Khi nhập
              Excel, dùng mã bộ phận VP, CT hoặc KHO và ca HC, CA_CT hoặc
              CA_KHO. Chỉ sử dụng dữ liệu giả định.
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
        {view &&
          !profile &&
          !["settings", "import", "new"].includes(view) && (
            <Drawer title="Hồ sơ" close={close} error="" dirty={false}>
              <Empty>Hồ sơ không có trong phạm vi được xem.</Empty>
            </Drawer>
          )}
      </div>
      </SheetDrop>
    </Context.Provider>
  );
}
