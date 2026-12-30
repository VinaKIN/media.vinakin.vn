"use client";
import { SystemLine, useSystemFeed } from "../../shared/ui/SystemNotices";
import { useRef, useState, useEffect } from "react";
import { MarketingRecords } from "../../shared/shell/MarketingRecords";
import {
  Activity,
  ArrowRight,
  Bell,
  BriefcaseBusiness,
  CalendarClock,
  ChartNoAxesCombined,
  ChevronRight,
  CircleHelp,
  ContactRound,
  House,
  LogOut,
  Megaphone,
  MessagesSquare,
  Monitor,
  Moon,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  WalletCards,
  Workflow,
  X,
  Settings,
  Plug as NetworkIcon,
  UserRound,
} from "lucide-react";
import { LauncherButton, LauncherMenu } from "../../components/crm/Launcher";
import { marketingEntry } from "../../shared/shell/marketing-entry";
import { useTheme } from "../../components/crm/Appearance";
import { setDemoRole } from "../../components/crm/useGroup";
import { titles } from "../../lib/group/model";
import { useHub, useReady, useValue, put, type Hub } from "./state";
import { href, link, searchRows } from "./logic/overview";
import { initials } from "./logic/inbox";
import { Dock } from "./Dock";
import { HomeBoard } from "./HomeBoard";
import { norm } from "../../lib/crm/relations";
export const apps = [
  {
    label: "CRM Marketing",
    file: "marketing-v10",
    path: "/marketing-v10.html",
    Icon: Megaphone,
    tone: "#8754dc",
  },
  {
    label: "CRM Kinh doanh",
    file: "business",
    path: "/crm/workspace",
    Icon: BriefcaseBusiness,
    tone: "#0c65cf",
  },
  {
    label: "VINAKIN CHAT",
    file: "chat",
    path: "/crm/chat",
    Icon: MessagesSquare,
    tone: "#008982",
  },
  {
    label: "Chấm công & Đơn từ",
    file: "hr",
    path: "/hr",
    Icon: CalendarClock,
    tone: "#c45b19",
  },
  {
    label: "Thông tin nhân sự",
    file: "people",
    path: "/people",
    Icon: ContactRound,
    tone: "#4465df",
  },
  {
    label: "Workflow",
    file: "workflow",
    path: "/workflow",
    Icon: Workflow,
    tone: "#ae4197",
  },
  {
    label: "Bảng lương",
    file: "payroll",
    path: "/payroll",
    Icon: WalletCards,
    tone: "#168059",
  },
];
const views = ["Tổng quan", "Cảnh báo", "Khách hàng", "Vận hành"] as const;
export type View = (typeof views)[number];
export const openDock = (tab: string, room?: string) =>
  window.dispatchEvent(new CustomEvent("vh-open", { detail: { tab, room } }));
export function Home({ portable }: { portable: boolean }) {
  const ready = useReady();
  const [light, toggle] = useTheme();
  return (
    <div className={"vh vh-home " + (light ? "vh-day" : "vh-night")}>
      {ready ? (
        <Screen portable={portable} light={light} toggle={toggle} />
      ) : (
        <p role="status">Đang mở bàn làm việc…</p>
      )}
    </div>
  );
}
function Screen({
  portable,
  light,
  toggle,
}: {
  portable: boolean;
  light: boolean;
  toggle: () => void;
}) {
  const h = useHub(portable);
  const news=useSystemFeed();
  const [view, setView] = useState<View>("Tổng quan");
  const [panel, show] = useState("");
  const [start, setStart] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const ready = !!h;
  useEffect(()=>{
    if(!portable || !ready || "vkV5" in window) return;
    const openPanel=()=>{
      const target=location.hash;
      if (target==="#suite-alerts") {
        show(""); setStart(""); setView("Cảnh báo");
      } else if(target==="#suite-search") show("Tìm kiếm");
      else if(target==="#suite-account") show("Tài khoản");
      else return;
      history.replaceState(null,"",location.pathname+location.search);
    };
    openPanel();
    window.addEventListener("hashchange",openPanel);
    return ()=>window.removeEventListener("hashchange",openPanel);
  },[portable,ready]);
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show("Tìm kiếm");
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, []);
  useEffect(() => {
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);
  if (!h)
    return (
      <main className="vh-error">
        <ShieldCheck />
        <h1>Chưa mở được Bàn Làm Việc</h1>
        <p>
          Kiểm tra vai trò nội bộ và dữ liệu trình duyệt. Không ghi đè dữ liệu
          đã lưu.
        </p>
        <a href={href(portable, "workspace")}>Về CRM Kinh doanh</a>
      </main>
    );
  const { me, x, role } = h;
  const urgent = news.unread.length+x.alerts.filter((a) => a.urgent).length;
  return (
    <>
      <LauncherMenu portable={portable} light={light} previews home />
      <header className="vh-top">
        <LauncherButton />
        <span className="vh-brand">
          <i />
          <span>VinaKIN</span> <b>Bàn Làm Việc</b>
        </span>
        <button
          className="vh-find"
          onClick={() => show("Tìm kiếm")}
          aria-label="Tìm kiếm"
        >
          <Search />
          <span>Tìm hồ sơ, tin nhắn, công việc…</span>
          <kbd>Ctrl K</kbd>
        </button>
        <button
          title="Đổi giao diện"
          aria-label="Đổi giao diện"
          onClick={toggle}
        >
          {light ? <Moon /> : <Sun />}
        </button>
        <button
          title="Thông báo"
          aria-label="Thông báo"
          onClick={() => setView("Cảnh báo")}
        >
          <Bell />
          {urgent > 0 && <em>{urgent}</em>}
        </button>
        <button
          aria-label="Trợ giúp"
          title="Trợ giúp"
          onClick={() => show("Trợ giúp")}
        >
          <CircleHelp />
        </button>
        <button
          aria-label="Thiết lập"
          title="Thiết lập"
          onClick={() => show("Thiết lập")}
        >
          <Settings />
        </button>
        <button
          className="vh-user"
          aria-label="Tài khoản cá nhân"
          onClick={() => show("Tài khoản")}
        >
          {initials(me.name)}
        </button>
      </header>
      <main>
        <section className="vh-hero">
          <picture className="vh-greeter">
            <img
              src={portable ? "assets/welcome/vk-greeting.webp" : "/assets/welcome/vk-greeting.webp"}
              width={520}
              height={482}
              alt=""
              draggable={false}
            />
          </picture>
          <div className="vh-kicker">
            <Activity /> 18 THÁNG 12, 2026 <span>•</span> {titles[role]}
          </div>
          <h1>Xin chào, {me.name.split(" ").slice(-2).join(" ")}!</h1>
          <p>
            {urgent ? (
              <>
                Có <b>{urgent} mục ưu tiên</b> cần theo dõi hôm nay.
              </>
            ) : (
              "Đã xử lý hết các mục ưu tiên."
            )}{" "}
            {h.totalPending > 0 && (
              <>{h.totalPending} yêu cầu đang chờ bạn duyệt.</>
            )}
          </p>
          <div className="vh-row">
            <button className="vh-gold" onClick={() => openDock("AI")}>
              <Sparkles />
              Tóm tắt hôm nay
            </button>
            <button className="vh-glass" onClick={() => openDock("Việc")}>
              Việc của tôi <ArrowRight />
            </button>
          </div>
        </section>
        <nav className="vh-apps" aria-label="Ứng dụng của tôi">
          {apps.map(({ file, Icon, tone, label, path }) => (
            <a
              key={file}
              href={file === "marketing-v10" ? marketingEntry(portable) : portable ? file + ".html" : path}
              onClick={(e) => {
                if (file === "chat" && !h.syncPerson()) e.preventDefault();
              }}
            >
              <i style={{ background: tone }}>
                <Icon />
                {file === "chat" && h.unread > 0 && <em>{h.unread}</em>}
              </i>
              {label}
            </a>
          ))}
        </nav>
        <div className="vh-nav">
          <div className="vh-pages">
          {views.map((id, i) => {
            const Icon = [House, Bell, UserRound, ChartNoAxesCombined][i];
            return (
              <button
                key={id}
                aria-pressed={view === id}
                onClick={() => {
                  setStart("");
                  setView(id);
                  if (window.matchMedia("(max-width: 767px)").matches)
                    document.querySelector(".vh-nav")?.scrollIntoView({block:"start"});
                }}
              >
                <Icon />
                {id}
              </button>
            );
          })}
          </div>
          <select
            aria-label="Vai trò bản thử"
            value={role}
            onChange={(e) => {
              const r = e.target.value;
              if (r === "sale" || r === "manager" || r === "director") {
                setDemoRole(r);
                setView("Tổng quan");
                setStart("");
              }
            }}
          >
            {(["director", "manager", "sale"] as const).map((r) => (
              <option key={r} value={r}>
                {titles[r]}
              </option>
            ))}
          </select>
        </div>
        {(view==="Cảnh báo"||view==="Vận hành") && <a className="vh-line" href={(portable?"settings.html":"/settings")+"#desk/alerts"}><Bell/>Kiểm tra tiếp nhận, công nợ và giao hàng <ChevronRight/></a>}
        {view==="Cảnh báo" && <SystemLine/>}
        {portable && view==="Cảnh báo" && <MarketingRecords role={role} mode="alerts"/>}
        <HomeBoard
          key={view + role + start}
          h={h}
          view={view}
          start={start}
          change={(next, filter = "") => {
            setStart(filter);
            setView(next);
          }}
        />
        <footer>Dữ liệu giả định · VinaKIN Group</footer>
      </main>
      <dialog
        className="vh-card vh-modal"
        ref={dialog}
        onCancel={() => show("")}
        aria-label={panel}
      >
        <div className="vh-row">
          <h2>{panel}</h2>
          <button aria-label="Đóng" onClick={() => show("")}>
            <X />
          </button>
        </div>
        {panel && (
          <Panel
            key={panel + role}
            h={h}
            panel={panel}
            open={(id) => {
              show("");
              openDock("Chat", id);
            }}
          />
        )}
      </dialog>
      <Dock key={me.id} h={h} light={light} />
    </>
  );
}
function Panel({
  h,
  panel,
  open,
}: {
  h: Hub;
  panel: string;
  open: (id: string) => void;
}) {
  const [q, find] = useState("");
  const [saved, note] = useState("");
  const session = "vh.session." + h.me.id;
  const blocked = useValue(session) === "revoked";
  const quiet = useValue("vh.quiet." + h.me.id) === "1";
  const [confirm, ask] = useState(false);
  const results = searchRows(h.db, q).slice(0, 10);
  const rooms = h.threads.filter((t) =>
    norm(
      [
        t.name,
        ...t.messages.map((m) => m.text),
        ...t.room.todos.map((m) => m.text),
      ].join(" "),
    ).includes(norm(q)),
  );
  if (panel === "Tìm kiếm")
    return (
      <>
        <input
          ref={(e) => {
            if (e && document.activeElement !== e) e.focus();
          }}
          type="search"
          aria-label="Tìm trong phạm vi của tôi"
          value={q}
          onChange={(e) => find(e.target.value)}
          placeholder="Mã, tên, nội dung tin hoặc công việc"
        />
        {rooms.slice(0, 4).map((t) => (
          <button
            className="vh-line"
            key={t.room.id}
            onClick={() => open(t.room.id)}
          >
            <MessagesSquare />
            {t.name}
            <ChevronRight />
          </button>
        ))}
        {results.map((r) => (
          <a className="vh-line" key={r.id} href={link(r, h.portable)}>
            {r.id} · {r.name}
            <ChevronRight />
          </a>
        ))}
        {h.portable && <MarketingRecords role={h.role} mode="search" query={q}/>}
        {!rooms.length && !results.length && (
          <p>Chưa có kết quả từ Kinh doanh và Chat trong phạm vi của bạn.</p>
        )}
      </>
    );
  if (panel === "Trợ giúp")
    return (
      <>
        <p>
          Nhấn Ctrl K để tìm hồ sơ, nhóm chat hoặc nhiệm vụ. Chọn linh vật để
          nhắn tin ngay khi đang xem hồ sơ.
        </p>
        <p>
          Giữ linh vật để mở thao tác nhanh. Kéo sang cạnh còn lại để đổi vị
          trí. Nhấn Esc để thu nhỏ.
        </p>
      </>
    );
  return (
    <>
      <h3>{h.me.name}</h3>
      <p>
        {titles[h.role]} · {h.me.team}
      </p>
      {panel === "Thiết lập" && (
        <a className="vh-line" href={h.portable ? "settings.html" : "/settings"}>
          <Settings />
          Thiết lập hệ thống
          <ChevronRight />
        </a>
      )}
      {panel==="Thiết lập"&&<><a className="vh-line" href={(h.portable?"settings.html":"/settings")+"#desk"}><Settings/>Thiết lập nhanh<ChevronRight/></a>
      {h.role==="director"&&<a className="vh-line" href={(h.portable?"settings.html":"/settings")+"#links"}><NetworkIcon/>Kết nối đa kênh<ChevronRight/></a>}</>}
      <h3>
        <ShieldCheck /> Bảo mật tài khoản
      </h3>
      <p>
        Google Workspace · Xác thực lại bằng ứng dụng khi thực hiện việc nhạy
        cảm.
      </p>
      <div className="vh-line">
        <Monitor />
        Trình duyệt này · Phiên mẫu
      </div>
      <div className="vh-line">
        <Monitor />
        Thiết bị mới · 08:15
        {blocked ? (
          <b>Đã thu hồi</b>
        ) : (
          <button onClick={() => ask(true)}>Không phải tôi</button>
        )}
      </div>
      {confirm && !blocked && (
        <div>
          <p>Thu hồi phiên giả định trên thiết bị này?</p>
          <button onClick={() => ask(false)}>Quay lại</button>
          <button
            className="vh-primary"
            onClick={() =>
              note(
                put(session, "revoked")
                  ? "Đã ghi nhận cảnh báo trên máy."
                  : "Không lưu được.",
              )
            }
          >
            Thu hồi phiên mẫu
          </button>
        </div>
      )}
      <label className="vh-line">
        <input
          type="checkbox"
          checked={quiet}
          onChange={() =>
            note(
              put("vh.quiet." + h.me.id, quiet ? "0" : "1")
                ? "Đã lưu thiết lập."
                : "Không lưu được.",
            )
          }
        />
        Ẩn số tin nhắn trên linh vật
      </label>
      <p role="status">{saved}</p>
      {h.portable && (
        <a
          className="vh-line"
          href="vinakin-id.html"
        >
          <LogOut />
          Quay về VinaKIN ID
        </a>
      )}
    </>
  );
}
