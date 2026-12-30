import { createRoot } from "react-dom/client";
import { ApplicationPicker, LauncherButton } from "../../../components/crm/ApplicationPicker";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
export * as operationPolicy from "../logic/operations-preview";
export {chosen, remember, fromAccount, verifyChoice} from "../logic/preview-identity";
export {companySnapshot, companyFields, commitCompany} from "../logic/company-preview";
import {
  Search,
  Settings,
  House,
  Shapes,
  ShieldCheck,
  ChartColumn,
  Mail,
  LockKeyhole,
  SlidersHorizontal,
  History,
  Trash2,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  CalendarDays,
  Megaphone,
  Box,
  ChartNoAxesColumn,
  Clock,
  WalletCards,
  MessagesSquare,
  ClipboardList,
  Users,
  LayoutDashboard,
  Bell,
  FileDown,
  Sparkles,
  CircleHelp,
  Menu,
  Moon,
  Sun,
  Ellipsis,
  Network,
  MapPinned,
  LayoutGrid,
} from "lucide-react";
import { themeKey, themeName } from "../../../components/crm/theme";
import { systemLinks, systemRoute, appOrder, type SystemState } from "../logic/system-preview";
import { permissionMenu, permissionSection } from "../logic/system-preview";
import {
  Dialog,
  PanelContent,
  DisplayOptions,
  panels,
  type Panel,
  type Context,
  type Preferences,
} from "./SystemPanels";
import { UserDirectory, initials } from "./UserDirectory";
export { systemRoute, permissionMenu, permissionSection };
export { operationTitles, activeOperations, directoryRows } from "../logic/system-preview";
const icons = [
  House,
  Shapes,
  ShieldCheck,
  ChartColumn,
  Mail,
  LockKeyhole,
  SlidersHorizontal,
  History,
  Trash2,
];
const apps = [
  CalendarDays,
  Megaphone,
  Box,
  ChartNoAxesColumn,
  Clock,
  WalletCards,
  MessagesSquare,
  ShieldCheck,
  ClipboardList,
  Users,
];
const actions = {
  files: FileDown,
  assistant: Sparkles,
  notice: Bell,
  help: CircleHelp,
  tools: SlidersHorizontal,
};
const key = (id: string) => "vk.system.ui." + id;
function preferences(id: string): Preferences {
  const base = {
    compact: false,
    reduced: false,
    mini: false,
    small: false,
    order: [],
    hidden: [],
    muted: [],
    read: [],
    hue: "#2458bc",
  };
  try {
    const saved = JSON.parse(localStorage.getItem(key(id)) || "null");
    if (saved && ["hidden", "order", "muted", "read"].every((k) => Array.isArray(saved[k])))
      return { ...base, ...saved };
  } catch {}
  return base;
}
// Chỉ nhận liên kết đã được mountSystem lọc theo quyền, kể cả các bảng tự thêm.
function SystemPicker({ ctx }: { ctx: Context }) {
  const extra = new Set(["NHAN-SU", "WORKFLOW", "LUONG", "THIET-LAP"]);
  const visible = ctx.apps.filter((a) => !ctx.prefs.hidden.includes(a.code));
  const links = visible.map((a) => ({
    id: a.code, label: a.name, href: a.href, Icon: apps[a.icon] || LayoutGrid,
  }));
  const restricted = {
    scope: "permissions." + ctx.state.who,
    main: links.filter((a) => !extra.has(a.id)),
    extra: links.filter((a) => extra.has(a.id)),
  };
  // Khi danh sách thay đổi, gắn lại bộ tìm kiếm và ghim với các liên kết mới.
  return <ApplicationPicker key={JSON.stringify(visible)} portable restricted={restricted} />;
}
function TopBar({
  ctx,
  open,
  toggle,
  dark,
}: {
  ctx: Context;
  open: (p: Panel) => void;
  toggle: () => void;
  dark: boolean;
}) {
  const { state, prefs } = ctx;
  const count = state.notices.filter(
    (n) => !prefs.muted.includes(n.app) && !prefs.read.includes(n.key),
  ).length;
  return (
    <div className="sys-top" role="banner">
      <LauncherButton />
      <a href="#so-do" className="sys-brand" aria-label="VinaKIN · Sơ đồ chức năng">
        <span />
        <strong>VinaKIN</strong>
        <Settings size={18} />
        Hệ thống
      </a>
      <span className="sys-sample">Dữ liệu mẫu</span>
      <div className="sys-flex" />
      <button
        className="sys-find-button"
        onClick={() => open("find")}
        title="Tìm chức năng (Ctrl K)"
        aria-label="Tìm chức năng"
      >
        <Search size={16} />
        <span>Tìm chức năng</span>
        <kbd>Ctrl K</kbd>
      </button>
      <button
        onClick={toggle}
        aria-label={dark ? "Nền sáng" : "Nền tối"}
        title={dark ? "Nền sáng" : "Nền tối"}
      >
        {dark ? <Sun size={18} /> : <Moon size={18} />}
      </button>
      {(Object.keys(actions) as (keyof typeof actions)[]).map((name) => {
        const Icon = actions[name];
        return (
          <button
            key={name}
            className={"sys-btn-" + name}
            title={panels[name]}
            aria-label={panels[name]}
            onClick={() => open(name)}
          >
            <Icon size={19} />
            {name === "notice" && count > 0 && <sup>{count}</sup>}
          </button>
        );
      })}
      <button className="sys-other" title="Khác" aria-label="Khác" onClick={() => open("menu")}>
        <Ellipsis size={20} />
      </button>
      <button className="sys-more" aria-label="Mở trình đơn" onClick={() => open("menu")}>
        <Menu size={20} />
      </button>
      <button
        aria-label="Tài khoản"
        className="sys-avatar"
        style={{ background: prefs.hue }}
        onClick={() => open("account")}
      >
        {initials(state.name)}
      </button>
    </div>
  );
}
function Sidebar({
  state,
  mini = false,
  collapse,
}: {
  state: SystemState;
  mini?: boolean;
  collapse?: () => void;
}) {
  const [group, setGroup] = useState(-1);
  const section = +state.path.split(".")[0];
  const active = [-1, 3, 1, 2, 4, 0, 1, 5][section];
  const selected =
    ({ "7.2": 7, "7.3": 6, "7.4": 8, "7.5": 6, "1.1": -1 } as Record<string, number>)[state.path] ??
    active;
  const tree = state.parts;
  function branch(s: number) {
    return tree[s].map((label, i) => ({ label, to: s + "." + (i + 1) }));
  }
  const nested: Record<number, { label: string; to: string }[]> = {
    1: [...branch(2), ...branch(6)],
    2: permissionMenu,
    3: branch(1).slice(1),
    8: [
      { label: "Thùng rác", to: "7.4" },
      { label: "Sao lưu và khôi phục", to: "7.3" },
    ],
  };
  return (
    <nav aria-label="Menu Hệ thống" className="sys-nav">
      <a href="#1.1" aria-current={state.path === "1.1" ? "page" : undefined} title="Tổng quan hệ thống">
        <LayoutDashboard size={18} />
        <span>Tổng quan hệ thống</span>
      </a>
      <div className="sys-nav-label">Quản trị</div>
      {systemLinks.map(({ label, to }, i) => {
        const Icon = icons[i],
          opened = group === i;
        return (
          <div key={to}>
            <div className={"sys-nav-item" + (i === selected ? " sys-selected" : "")}>
              <a href={"#" + to} title={label} aria-current={state.path === to ? "page" : undefined}>
                <Icon size={18} />
                <span>{label}</span>
              </a>
              {!mini && nested[i] && (
                <button
                  aria-label={"Menu " + label}
                  aria-expanded={opened}
                  onClick={() => setGroup(opened ? -1 : i)}
                >
                  <ChevronDown size={15} />
                </button>
              )}
            </div>
            {opened && !mini && (
              <div className="sys-sub">
                {nested[i].map((x) => (
                  <a
                    key={x.to}
                    href={"#" + x.to}
                    aria-current={(i === 2 ? permissionSection(state.path)?.to : state.path) === x.to ? "page" : undefined}
                  >
                    {x.label}
                  </a>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <div className="sys-nav-label">VinaKIN</div>
      <a href="#6.1" title="Địa bàn và phân công">
        <MapPinned size={18} />
        <span>Địa bàn và phân công</span>
      </a>
      <a href="#so-do" title="Sơ đồ chức năng">
        <Network size={18} />
        <span>Sơ đồ chức năng</span>
      </a>
      <div className="sys-flex" />
      {collapse && (
        <button
          className="sys-collapse"
          title={mini ? "Mở rộng menu" : "Thu gọn menu"}
          onClick={collapse}
        >
          {mini ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          <span>Thu gọn menu</span>
        </button>
      )}
    </nav>
  );
}
function AppRail({ ctx, open }: { ctx: Context; open: (p: Panel) => void }) {
  const [collapsed, shrink] = useState(false);
  return (
    <aside
      aria-label="Lối tắt ứng dụng"
      className={"sys-rail" + (ctx.prefs.small ? " sys-small" : "") + (collapsed ? " sys-shrunk" : "")}
    >
      {!collapsed && (
        <>
          <div className="sys-apps">
            {ctx.apps
              .filter((a) => !ctx.prefs.hidden.includes(a.code))
              .map((a) => {
                const Icon = apps[a.icon] || LayoutGrid;
                return (
                  <a
                    key={a.code}
                    aria-label={a.name}
                    title={a.name}
                    href={a.href}
                    className={"sys-color-" + a.icon}
                  >
                    <Icon size={18} />
                  </a>
                );
              })}
          </div>
          <button
            title="Thiết lập thanh công cụ"
            aria-label="Thiết lập thanh công cụ"
            onClick={() => open("tools")}
          >
            <Settings size={18} />
          </button>
        </>
      )}
      <button
        title={collapsed ? "Mở rộng thanh công cụ" : "Thu nhỏ thanh công cụ"}
        onClick={() => shrink(!collapsed)}
      >
        {collapsed ? <PanelRightOpen size={17} /> : <PanelRightClose size={17} />}
      </button>
    </aside>
  );
}
function AppShell({ state, container }: { state: SystemState; container: HTMLElement | null }) {
  const [prefs, save] = useState(() => preferences(state.who));
  const [error, fail] = useState(false);
  const [panel, open] = useState<Panel | null>(null);
  const [dark, switchMode] = useState(() => {
    try {
      return themeName(localStorage.getItem(themeKey)) === "dark";
    } catch {
      return false;
    }
  });
  const trigger = useRef<HTMLElement | null>(null);
  const update = (patch: Partial<Preferences>) => {
    const next = { ...prefs, ...patch };
    save(next);
    try {
      localStorage.setItem(key(state.who), JSON.stringify(next));
    } catch {
      fail(true);
    }
  };
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key === themeKey) switchMode(themeName(e.newValue) === "dark");
      if (e.key === key(state.who)) save(preferences(state.who));
    }
    function help(e: KeyboardEvent) {
      const find = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k";
      if ((e.key === "F1" || find) && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        trigger.current = document.activeElement as HTMLElement;
        open(find ? "find" : "help");
      }
    }
    addEventListener("storage", sync);
    addEventListener("keydown", help);
    return () => {
      removeEventListener("storage", sync);
      removeEventListener("keydown", help);
    };
  }, [state.who]);
  useEffect(() => {
    document.body.classList.toggle("sys-dark", dark);
  }, [dark]);
  useEffect(() => {
    document.body.classList.toggle("sys-mini", prefs.mini);
    document.body.classList.toggle("sys-compact", prefs.compact);
    document.body.classList.toggle("sys-reduced", prefs.reduced);
  }, [prefs.mini, prefs.compact, prefs.reduced]);
  const toggle = () => {
    switchMode(!dark);
    try {
      localStorage.setItem(themeKey, dark ? "light" : "dark");
    } catch {
      fail(true);
    }
  };
  const order = appOrder(
    state.apps.map((a) => a.code),
    prefs.order,
  );
  const ctx = { state, prefs, update, apps: order.map((c) => state.apps.find((a) => a.code === c)!) };
  const options = document.getElementById("system-options");
  const show = (p: Panel) => {
    if (!panel) trigger.current = document.activeElement as HTMLElement;
    open(p);
  };
  const close = () => {
    open(null);
    requestAnimationFrame(() => trigger.current?.focus());
  };
  return (
    <>
      <TopBar ctx={ctx} open={show} dark={dark} toggle={toggle} />
      <SystemPicker ctx={ctx} />
      <div className="sys-left">
        <Sidebar state={state} mini={prefs.mini} collapse={() => update({ mini: !prefs.mini })} />
      </div>
      <AppRail ctx={ctx} open={show} />
      {panel && (
        <Dialog key={panel} kind={panel} close={close}>
          {panel === "menu" ? (
            <>
              <div className="sys-tabs">
                {(["find", "files", "assistant", "help", "tools", "launch"] as Panel[]).map((p) => (
                  <button onClick={() => show(p)} key={p}>
                    {panels[p]}
                  </button>
                ))}
              </div>
              <Sidebar state={state} />
            </>
          ) : (
            <PanelContent kind={panel} close={close} ctx={ctx} />
          )}
          {error && <p role="alert">Tùy chọn chỉ áp dụng trong phiên hiện tại.</p>}
        </Dialog>
      )}
      {container && createPortal(<UserDirectory state={state} />, container)}
      {options &&
        createPortal(
          <>
            <h2>Giao diện cá nhân</h2>
            <DisplayOptions {...ctx} />
            <button className="primary" onClick={() => show("tools")}>
              Thiết lập thanh công cụ
            </button>
            {error && <p role="alert">Tùy chọn chỉ áp dụng trong phiên hiện tại.</p>}
          </>,
          options,
        )}
    </>
  );
}
const root = createRoot(document.getElementById("vk-system")!);
export function mount(state: SystemState) {
  const heading = document.querySelector("#main h1");
  const item = systemLinks.find((x) => x.to === state.path);
  if (heading && item && !location.hash.startsWith("#app.")) heading.textContent = item.label;
  root.render(
    <AppShell key={state.who} state={state} container={document.getElementById("system-users")} />,
  );
}
