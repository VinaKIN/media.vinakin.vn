"use client";
import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  BookOpen,
  Boxes,
  Bell,
  Users,
  Plug,
  MapPinned,
  ShieldCheck,
  Inbox,
  LayoutGrid,
} from "lucide-react";
import { Center } from "../settings/Center";
import { useDemoRole } from "../../components/crm/useGroup";
import { useTheme } from "../../components/crm/Appearance";
import {
  HeaderPanel,
  HeaderTools,
  SuiteBrand,
} from "../../components/crm/SuiteHeader";
import { LauncherMenu } from "../../components/crm/Launcher";
import { sellers } from "../settings/logic/territories";
import { titles, role as roles, type Role } from "./logic/control";
import { useHash, useOperations } from "./state";
import { previewChoice, remember, rememberDeputy } from "../settings/logic/preview-identity";
import { Grants, Tasks } from "./Access";
import { Accounting } from "./Accounting";
import { Directory, Profile, Alerts, History, MapPanel } from "./Overview";
const nav = [
  ["desk", "Thiết lập nhanh", LayoutGrid, "*"],
  ["links", "Kết nối và tích hợp", Plug, "director admin marketing finance"],
  [
    "desk/leads",
    "Tiếp nhận khách",
    Inbox,
    "admin marketing director sale manager deputy",
  ],
  ["desk/grants", "Phân quyền địa bàn", ShieldCheck, "admin manager director"],
  [
    "desk/clients",
    "Khách hàng 360°",
    Users,
    "director deputy finance manager sale",
  ],
  ["desk/map", "Phân bổ kinh doanh", MapPinned, "director manager"],
  ["desk/finance", "Kế toán và kho", Boxes, "director finance warehouse"],
  ["desk/alerts", "Cảnh báo vận hành", Bell, "*"],
  [
    "desk/log",
    "Nhật ký vận hành",
    BookOpen,
    "director finance warehouse admin marketing",
  ],
] as const;
export function SettingsRoot({ portable = false }: { portable?: boolean }) {
  const hash = useHash();
  const demo = useDemoRole(false);
  const center = hash === "links" || !nav.some(([key]) => key === hash);
  if (demo === "dealer")
    return (
      <main className="shell sc op">
        <article>
          <h1>Thiết lập nội bộ</h1>
          <p role="alert">Đại lý không có quyền truy cập mục này.</p>
          <a href={portable ? "home.html" : "/home"}>Về Bàn làm việc</a>
        </article>
      </main>
    );
  let actor;
  try {
    actor = previewChoice(sessionStorage)?.actor ?? demo;
  } catch {
    actor = null;
  }
  if (center && actor !== "deputy") return <Center portable={portable} />;
  const parsed = roles.safeParse(actor);
  if (!parsed.success)
    return (
      <main className="shell sc">
        <article role="alert">
          Vai trò này chưa có quyền vận hành.{" "}
          <a href="#overview">Về Thiết lập</a>
        </article>
      </main>
    );
  return (
    <Operations
      key={actor}
      demo={parsed.data}
      portable={portable}
      hash={hash}
    />
  );
}
function Operations({
  portable,
  hash,
  demo,
}: {
  portable: boolean;
  hash: string;
  demo: Role;
}) {
  const [role, choose] = useState<Role>(demo);
  const [person, pick] = useState(0);
  const [light, toggle] = useTheme();
  const { ctx, notice, say } = useOperations(role, person, portable);
  const pages = nav.filter(
    ([, , , who]) => who === "*" || who.split(" ").includes(role),
  );
  const page = pages.find(([id]) => id === hash);
  const [key, title, Icon] = page ?? nav[0];
  const main = useRef<HTMLElement>(null);
  const go = (key: string) => {
    location.hash = key;
  };
  const find = () => {
    go("desk");
    requestAnimationFrame(() =>
      main.current
        ?.querySelector<HTMLInputElement>('[aria-label="Tìm thiết lập"]')
        ?.focus(),
    );
  };
  useEffect(() => {
    const hot = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        go("desk");
        requestAnimationFrame(() =>
          main.current
            ?.querySelector<HTMLInputElement>('[aria-label="Tìm thiết lập"]')
            ?.focus(),
        );
      }
    };
    window.addEventListener("keydown", hot);
    return () => window.removeEventListener("keydown", hot);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [hash]);
  return (
    <div className={"shell sc op" + (light ? " light" : "")}>
      <LauncherMenu
        center
        portable={portable}
        light={light}
        showDock={role === demo && person === 0 && role === "director"}
      />
      <header className="vn-head">
        <SuiteBrand href="#overview">
          <span>Thiết lập</span>
        </SuiteBrand>
        <HeaderTools
          search={{ label: "Tìm thiết lập…", run: find }}
          light={light}
          toggle={toggle}
          bell={
            <HeaderPanel title="Thông báo">
              <a href="#desk/alerts">Cảnh báo vận hành</a>
            </HeaderPanel>
          }
          account={
            <HeaderPanel
              title="Vai trò thử"
              account={titles[role]
                .split(" ")
                .map((a) => a[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            >
              <p>{titles[role]} · Dữ liệu mẫu</p>
              <a href="#overview">Thiết lập toàn hệ thống</a>
            </HeaderPanel>
          }
        />
      </header>
      <nav className="sc-nav" aria-label="Vận hành">
        <a href="#overview">
          <ArrowLeft size={18} />
          Thiết lập hệ thống
        </a>
        <small>VẬN HÀNH</small>
        {pages.map(([to, label, Symbol]) => (
          <a
            key={to}
            aria-current={to === hash ? "page" : undefined}
            href={"#" + to}
          >
            <Symbol size={18} />
            {label}
          </a>
        ))}
        <p>Dữ liệu mẫu · 18/12/2026</p>
      </nav>
      <main className="sc-main" ref={main}>
        <div className="sc-top">
          <h1>
            <Icon size={23} />
            {page ? title : "Quyền truy cập"}
          </h1>
          <div className="sc-actions">
            <span className="sc-flag">Dữ liệu mẫu</span>
            <select
              aria-label="Vai trò thử"
              value={role}
              onChange={(e) => {
                const who = roles.parse(e.target.value);
                try {
                  if (who === "deputy") rememberDeputy(sessionStorage);
                  else remember(sessionStorage, who);
                } catch {
                  say("Không lưu được vai trò thử. Vui lòng kiểm tra quyền lưu của trình duyệt.");
                  return;
                }
                choose(who);
                say("");
                pick(0);
                if (
                  !nav.some(
                    ([to, , , list]) =>
                      to === hash &&
                      (list === "*" || list.split(" ").includes(who)),
                  )
                )
                  go("desk");
              }}
            >
              {Object.entries(titles).map(([k, name]) => (
                <option key={k} value={k}>
                  {name}
                </option>
              ))}
            </select>
            {["sale", "manager"].includes(role) && (
              <select
                aria-label="Phạm vi mẫu"
                value={person}
                onChange={(e) => {
                  pick(Number(e.target.value));
                  say("");
                }}
              >
                {sellers.map((s, i) => (
                  <option key={s.name} value={i}>
                    {role === "sale" ? s.name : s.team}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        <select
          className="sc-mobile"
          aria-label="Mục thiết lập"
          value={page ? key : ""}
          onChange={(e) => go(e.target.value)}
        >
          <option value="overview">← Thiết lập hệ thống</option>
          {!page && <option value="">Chọn mục</option>}
          {pages.map(([path, name]) => (
            <option key={path} value={path}>
              {name}
            </option>
          ))}
        </select>
        {notice && (
          <div className="sc-toast" role="status">
            {notice}
            <button onClick={() => say("")}>Đóng</button>
          </div>
        )}
        <div className="sc-content" key={hash + role + person}>
          {!ctx ? (
            <p role="alert">
              Không thể đọc bản lưu. Đã khóa ghi để bảo vệ dữ liệu.
            </p>
          ) : !page ? (
            <article>
              Vai trò này chưa được cấp quyền.{" "}
              <a href="#desk">Về thiết lập nhanh</a>
            </article>
          ) : key === "desk/finance" ? (
            <Accounting ctx={ctx} />
          ) : key === "desk/grants" ? (
            <Grants ctx={ctx} />
          ) : key === "desk/leads" ? (
            <Tasks ctx={ctx} />
          ) : key === "desk/clients" ? (
            <Profile ctx={ctx} />
          ) : key === "desk/map" ? (
            <MapPanel ctx={ctx} />
          ) : key === "desk/alerts" ? (
            <Alerts ctx={ctx} />
          ) : key === "desk/log" ? (
            <History ctx={ctx} />
          ) : (
            <Directory ctx={ctx} allow={pages.map((p) => p[0])} />
          )}
          <footer>
            Dữ liệu giả định ngày 18/12/2026 · Lưu tại trình duyệt · Các kênh
            thật đang tắt.
          </footer>
        </div>
      </main>
    </div>
  );
}
