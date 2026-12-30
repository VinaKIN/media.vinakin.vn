"use client";
import { SystemLine, useSystemFeed } from "../../shared/ui/SystemNotices";
import { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  Boxes,
  PanelsTopLeft,
  Database,
  Calculator,
  Landmark,
  Wallet,
  ChartColumn,
  Users,
  ReceiptText,
  ChevronRight,
  ArrowLeft,
  Search,
  Bot,
  Bell,
  CircleHelp,
  Ellipsis,
  Settings,
  Menu,
  Moon,
  Sun,
  CalendarDays,
  ArrowUpRight,
  ShieldCheck,
} from "lucide-react";
import { LauncherButton, LauncherMenu } from "../../components/crm/Launcher";
import { Components } from "./Components";
import { Panel } from "./Panels";
import {
  destinations,
  navigation,
  options,
  searchMenu,
  sectionLink,
} from "./logic/navigation";

const icons = [
  LayoutDashboard,
  Boxes,
  PanelsTopLeft,
  Database,
  Calculator,
  Landmark,
  Wallet,
  ChartColumn,
  Users,
  ReceiptText,
];
const panels: Record<string, number> = {
  "policy/salary": 2,
  "setting/employee": 1,
  report: 3,
  "setting/connect": 6,
  "salary/summary": 7,
};
const hints: Record<string, string> = {
  help: "Bấm vào tên để xem chi tiết. Dùng ô tìm kiếm để tìm theo tên hoặc mã không dấu. Trong ô công thức, gõ = rồi dùng ↑ ↓ và Enter để chọn gợi ý.",
  alerts: "Chưa có thông báo mới về thành phần lương.",
  assistant:
    "Chọn loại thu nhập, đặt mã và khai báo công thức. Dùng Tính thử công thức để kiểm tra với số liệu minh họa trước khi lưu.",
};
const titles: Record<string, string> = {
  help: "Trợ giúp",
  alerts: "Thông báo",
  assistant: "Trợ lý công thức",
  more: "Chức năng khác",
  account: "Tài khoản",
  find: "Tìm kiếm",
  settings: "Thiết lập",
};
export function PayShell({
  portable,
  fixed,
}: {
  portable: boolean;
  fixed?: string;
}) {
  const params = new URLSearchParams(location.search);
  const role = fixed ?? params.get("role") ?? "finance";
  const system=useSystemFeed();
  const section = params.get("section") || "salarycomposition";
  const home = portable ? "payroll.html" : "/payroll";
  const link = (id: string) => sectionLink(id, portable, role);
  const run = (n = 0) =>
    home +
    "?tab=run&as=" +
    (role === "director" ? "director" : "finance") +
    "&panel=" +
    n;
  const [drawer, show] = useState(false),
    [open, set] = useState(""),
    [dialog, modal] = useState(""),
    [term, type] = useState("");
  const [night, dark] = useState(() => {
    try {
      return localStorage.getItem("vk.pay.night") === "1";
    } catch {
      return false;
    }
  });
  const config =
    section.startsWith("setting/") && section !== "setting/employee";
  const toggle = () => {
    dark(!night);
    try {
      localStorage.setItem("vk.pay.night", night ? "0" : "1");
    } catch {}
  };
  const nav = useRef<HTMLElement>(null),
    bar = useRef<HTMLElement>(null);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "Escape") {
        if (open)
          nav.current
            ?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')
            ?.focus();
        set("");
        show(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        modal("find");
      }
    }
    function dismiss(e: PointerEvent) {
      if (
        e.target instanceof Node &&
        !nav.current?.contains(e.target) &&
        !bar.current?.contains(e.target)
      ) {
        set("");
        show(false);
      }
    }
    document.addEventListener("keydown", keys);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      document.removeEventListener("keydown", keys);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, [open]);
  if (!["finance", "director"].includes(role))
    return (
      <main role="alert" className="ts-blocked">
        Bạn không có quyền xem thành phần lương.{" "}
        <a href={link("me")}>Phiếu lương của tôi</a>
      </main>
    );
  const label = destinations.find(([, id]) => id === section)?.[0];
  const panel = Object.hasOwn(panels, section)
    ? panels[section]
    : config
      ? 4
      : 0;
  const tools = [
    ["assistant", Bot],
    ["alerts", Bell],
    ["help", CircleHelp],
    ["more", Ellipsis],
    ["settings", Settings],
  ] as const;
  const studioLink = (t: string) =>
    link("salarycomposition") + "&studio=" + encodeURIComponent(t);
  const deskTab =
    section === "setting/connect"
      ? "Kế toán"
      : [
            "data/kpi",
            "data/attendance",
            "data/sales",
            "setting/employee",
          ].includes(section)
        ? "Nguồn dữ liệu"
        : section === "salary/budget"
          ? "Tác động"
          : undefined;
  function launch(id: string) {
    if (id === "assistant")
      location.assign(studioLink("Trợ lý"));
    else modal(id);
  }
  function indicate(target: EventTarget) {
    if (!(target instanceof Element) || !nav.current) return;
    const a = target.closest("a,button");
    if (!a || a.closest(".pay12-sub")) return;
    const { top, height } = a.getBoundingClientRect();
    nav.current.style.setProperty(
      "--pa-y",
      top - nav.current.getBoundingClientRect().top + height / 2 - 10 + "px",
    );
  }
  const allowed = role === "finance" || [3, 5, 7, 0].includes(panel);
  const close = () => {
    modal("");
    type("");
  };
  const matches = searchMenu(term);
  return (
    <div className={"shell ts pay12" + (night ? "" : " light")}>
      <LauncherMenu
        suite="payroll"
        portable={portable}
        light={!night}
        showDock={false}
      />
      <header className="pay12-head" ref={bar}>
        <button
          className="pay12-menu"
          aria-label="Mở điều hướng"
          aria-expanded={drawer}
          onClick={() => show(!drawer)}
        >
          <Menu />
        </button>
        <LauncherButton />
        <a href={link("dashboard")} className="pay12-brand">
          <span
            role="img"
            aria-label="VinaKIN"
            className="pay12-mark"
            style={{
              backgroundImage:
                "url(" +
                ((portable ? "" : "/") + "assets/logo/vinakin-logo.svg") +
                ")",
            }}
          />
          Tiền lương
        </a>
        <button
          className="pay12-search"
          onClick={() => modal("find")}
          aria-label="Tìm kiếm"
        >
          <Search />
          <span>Tìm kiếm</span>
          <kbd>Ctrl K</kbd>
        </button>
        {tools.map(([id, Icon]) => (
          <button
            key={id}
            title={titles[id]}
            aria-label={titles[id]}
            data-tool={id}
            onClick={() => launch(id)}
          >
            <Icon />
            {id==="alerts"&&system.unread.length>0&&<sup>{system.unread.length}</sup>}
          </button>
        ))}
        <button
          aria-label="Tài khoản"
          className="pay12-user"
          onClick={() => modal("account")}
        >
          {role === "director" ? "GĐ" : "KT"}
        </button>
      </header>
      <nav
        aria-label="Phân hệ tiền lương"
        ref={nav}
        onPointerOver={(e) => indicate(e.target)}
        onFocus={(e) => indicate(e.target)}
        className={"pay12-nav" + (drawer ? " is-open" : "")}
      >
        {config ? (
          <>
            <a href={link("salarycomposition")}>
              <ArrowLeft />
              Thiết lập
            </a>
            {options.map(([name, id]) => (
              <a
                key={id}
                href={link(id)}
                aria-current={section === id ? "page" : undefined}
              >
                {name}
              </a>
            ))}
          </>
        ) : (
          navigation.map(([name, id, children], i) => {
            const Icon = icons[i];
            const active = section === id || section.startsWith(id + "/");
            return children ? (
              <div
                key={id}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") set(id);
                }}
                onPointerLeave={(e) => {
                  if (
                    e.pointerType === "mouse" &&
                    !e.currentTarget.contains(document.activeElement)
                  )
                    set("");
                }}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) set("");
                }}
              >
                <button
                  aria-expanded={open === id}
                  aria-current={active ? "page" : undefined}
                  onClick={(e) =>
                    set(
                      open === id &&
                        (e.detail === 0 ||
                          window.matchMedia("(hover:none)").matches)
                        ? ""
                        : id,
                    )
                  }
                  onKeyDown={(e) => {
                    if (e.key === "ArrowRight") {
                      set(id);
                      const parent = e.currentTarget.parentElement;
                      requestAnimationFrame(() =>
                        parent?.querySelector("a")?.focus(),
                      );
                    }
                  }}
                >
                  <Icon />
                  {name}
                  <ChevronRight />
                </button>
                {open === id && (
                  <div className="pay12-sub">
                    {children.map(([child, slug]) => (
                      <a key={slug} href={link(id + "/" + slug)}>
                        {child}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <a
                key={id}
                href={link(id)}
                aria-current={active ? "page" : undefined}
                onFocus={() => set("")}
              >
                <Icon />
                {name}
              </a>
            );
          })
        )}
        <button className="pay12-theme" onClick={toggle}>
          {night ? <Sun /> : <Moon />}
          {night ? "Giao diện sáng" : "Giao diện tối"}
        </button>
      </nav>
      <main className="pay12-content">
        {section === "salarycomposition" ? (
          <Components
            role={role}
            server={!!fixed}
            back={() => location.assign(run())}
          />
        ) : (
          <section className="pay12-start">
            <p>Tiền lương / {config ? "Thiết lập" : "Nghiệp vụ"}</p>
            <h1>{label ?? "Không tìm thấy mục"}</h1>
            {section === "dashboard" ? (
              <div className="pay12-paths">
                <a href={link("salarycomposition")}>
                  <Boxes />
                  <b>Thành phần lương</b>
                  <span>Quản lý danh mục và công thức</span>
                </a>
                <a href={run()}>
                  <CalendarDays />
                  <b>Kỳ lương</b>
                  <span>Xem dữ liệu và kết quả theo kỳ</span>
                </a>
                <a href={link("me")}>
                  <ReceiptText />
                  <b>Phiếu lương của tôi</b>
                  <span>Tra cứu và phản hồi phiếu</span>
                </a>
              </div>
            ) : (
              <div className="pay12-destination">
                {section === "setting/option-setting" && (
                  <a href={link("salarycomposition") + "&custom=1"}>
                    <Settings />
                    Cá nhân hóa · Hiệu ứng, mật độ, bộ lọc và ghim
                  </a>
                )}
                {deskTab && (
                  <a href={studioLink(deskTab)}>
                    <Boxes />
                    Mô phỏng · {deskTab}
                  </a>
                )}
                <ShieldCheck />
                <h2>
                  {allowed
                    ? "Lối tắt tới màn hình hiện có"
                    : "Chỉ kế toán được phép mở mục này"}
                </h2>
                <p>
                  {allowed
                    ? "Màn hình riêng của mục này thuộc giai đoạn sau. Bạn có thể tiếp tục trong bản duyệt hiện có."
                    : "Bạn có thể xem các thành phần đang áp dụng."}
                </p>
                <a href={allowed ? run(panel) : link("salarycomposition")}>
                  {allowed
                    ? [
                        "Mở kỳ lương",
                        "Hồ sơ tính lương",
                        "Mẫu bảng lương",
                        "Báo cáo",
                        "Mở thiết lập",
                        "Nhật ký",
                        "Kết nối",
                        "Danh sách kỳ",
                      ][panel]
                    : "Thành phần lương"}
                  <ArrowUpRight />
                </a>
              </div>
            )}
          </section>
        )}
      </main>
      {dialog && (
        <div className="pc">
          <Panel title={titles[dialog]} close={close} compact>
            <div className="pay12-links">
              {dialog==="alerts"&&<><SystemLine/><a href={studioLink("Cảnh báo")}>Cảnh báo tiền lương</a></>}
              {dialog === "find" && (
                <>
                  <input
                    data-first
                    type="search"
                    placeholder="Tìm chức năng…"
                    aria-label="Tên chức năng"
                    value={term}
                    onChange={(e) => type(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.preventDefault();
                        e.stopPropagation();
                        close();
                        return;
                      }
                      if (e.key === "Enter" && matches.length)
                        location.assign(link(matches[0][1]));
                    }}
                  />
                  {!matches.length && <p role="status">Không có kết quả</p>}
                  {matches.map(([name, id]) => (
                    <a href={link(id)} key={id}>
                      {name}
                    </a>
                  ))}
                </>
              )}
              {dialog === "settings" &&
                options.map(([name, id]) => (
                  <a href={link(id)} key={id}>
                    {name}
                  </a>
                ))}
              {dialog === "more" && (
                <>
                  <button onClick={() => modal("help")}>Trợ giúp</button>
                  <button onClick={() => launch("alerts")}>Thông báo</button>
                  <button onClick={() => launch("assistant")}>
                    Trợ lý công thức
                  </button>
                  <a href={run(5)}>Nhật ký</a>
                  <a href={link("salarycomposition/system-category")}>
                    Danh mục của hệ thống
                  </a>
                  <button onClick={toggle}>Đổi giao diện</button>
                </>
              )}
              {dialog === "account" && (
                <>
                  <b>{role === "finance" ? "Kế toán" : "Giám đốc · Chỉ xem"}</b>
                  <a href={run()}>Mở bàn làm việc</a>
                </>
              )}
              {hints[dialog] && <p>{hints[dialog]}</p>}
              {dialog === "assistant" && (
                <a href={link("salarycomposition")}>Mở Thành phần lương</a>
              )}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
