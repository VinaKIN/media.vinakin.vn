"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Bell,
  Megaphone,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CircleEllipsis,
  CircleHelp,
  Menu,
  Search,
  Settings,
  SlidersHorizontal,
  UserPlus,
  X,
} from "lucide-react";
import { APP_NAME, preferenceKey } from "./config";
import { campaignLink, mailLink, marketingLink, originOf } from "./links";
import { accounts, type Message, type Location } from "./logic/inbox";
import { category, viewFromUrl, viewUrl } from "./logic/navigation";
import { defaults, readSettings, type Preferences } from "./logic/preferences";
import { sampleMail } from "./sample";
import { Avatar, Dialog, IconButton } from "./ui";
import { Sidebar } from "./Sidebar";
import { Inbox } from "./Inbox";
import { AppLinks, SettingsNav, Tools, settingsUrl, type Panel } from "./Tools";

function Brand() {
  return (
    <svg width="33" height="32" viewBox="0 0 34 32" aria-hidden>
      <path
        fill="#fff"
        d="M2 8 30 3q3-.5 2 3l-5 22-11-7-6 5v-9L2 11q-2-2 0-3Z"
      />
      <path fill="#a1d6ff" d="m10 17 19-11-13 15-6 5Z" />
      <path fill="#1745ad" d="m10 17 19-11-16 13-3 7Z" />
    </svg>
  );
}
function Assistant() {
  return (
    <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden>
      <circle cx="18" cy="18" r="17" fill="#7bafff" />
      <path d="m7 34 2-5q9-7 18 0l2 5" fill="#b6f7ff" />
      <path d="M18 10V5" stroke="white" strokeWidth="1.7" />
      <circle cx="18" cy="5" r="2.3" fill="#ffdd6e" />
      <rect x="5" y="8" width="26" height="19" rx="9" fill="#fff" />
      <rect x="8" y="12" width="20" height="11" rx="5.5" fill="#112f76" />
      <path
        stroke="#68f3ff"
        strokeWidth="2.4"
        strokeLinecap="round"
        d="M14 17v2m8-2v2"
      />
      <path
        fill="#ffe48e"
        d="m30 1 1.5 4L35 6l-3.5 1.5L30 11l-1-3.5L25 6l4-1Z"
      />
    </svg>
  );
}
type Options = { portable?: boolean; settingsPage?: boolean };
const subscribe = () => () => {};
// The disk preview has no server pass. Next.js must not render browser preferences on the server.
export function MailApp(props: Options) {
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return ready ? (
    <Mailbox {...props} />
  ) : (
    <div className="vm" role="status">
      Đang mở {APP_NAME}…
    </div>
  );
}

function initialSettings() {
  try {
    return {
      prefs: readSettings(localStorage.getItem(preferenceKey)),
      warning: "",
    };
  } catch {
    return {
      prefs: defaults,
      warning: "Không đọc được bố cục đã lưu. Đang dùng bố cục mặc định.",
    };
  }
}

function Mailbox({ portable = false, settingsPage = false }: Options) {
  const [initial] = useState(initialSettings);
  const [from] = useState(() => originOf(window.location.search));
  const campaign = campaignLink(portable, from);
  const [prefs, setPrefs] = useState(initial.prefs);
  const [warning, warn] = useState(initial.warning);
  const [mail, setMail] = useState(sampleMail);
  const [panel, open] = useState<Panel | null>(null);
  const [letter, read] = useState<Message | null>(null);
  const [mobile, drawer] = useState(false);
  const [searching, search] = useState(false);
  const [query, find] = useState("");
  const [notices, notify] = useState(2);
  const [{ location, tab }, setView] = useState<{
    location: Location;
    tab: number;
  }>(() => viewFromUrl(window.location.search));
  const [section] = useState(() => {
    const slug = new URLSearchParams(window.location.search).get("category");
    return settingsPage || (portable && slug)
      ? (category(slug) ?? category("general"))
      : undefined;
  });
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function restore() {
      setView(viewFromUrl(window.location.search));
      find("");
    }
    function hotkeys(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector(".vm dialog[open]")
      ) {
        e.preventDefault();
        search(true);
        requestAnimationFrame(() => input.current?.focus());
      }
    }
    window.addEventListener("popstate", restore);
    window.addEventListener("keydown", hotkeys);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener("keydown", hotkeys);
    };
  }, [settingsPage, portable]);

  function save(changes: Partial<Preferences>) {
    const next = { ...prefs, ...changes };
    setPrefs(next);
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(next));
    } catch {
      warn("Trình duyệt chặn lưu. Thay đổi chỉ áp dụng trong lần mở này.");
    }
  }
  function navigate(where: Location = { box: "inbox" }, index = 0) {
    setView({ location: where, tab: index });
    find("");
    search(false);
    drawer(false);
    open(null);
    const path = window.location.pathname + viewUrl(where, index, from);
    if (
      path !== window.location.pathname + window.location.search &&
      window.location.protocol !== "file:"
    )
      window.history.pushState(null, "", path);
  }
  function change(
    ids: string[],
    field: "starred" | "important" | "unread",
    value: boolean,
  ) {
    setMail(
      mail.map((m) => (ids.includes(m.id) ? { ...m, [field]: value } : m)),
    );
  }
  const compact = prefs.compact && !section;
  function sidebar(onPhone: boolean) {
    return section ? (
      <SettingsNav active={section[0]} portable={portable} />
    ) : (
      <Sidebar
        compact={!onPhone && compact}
        mobile={onPhone}
        prefs={prefs}
        save={save}
        mail={mail}
        current={query.trim() ? null : location}
        navigate={navigate}
        open={open}
      />
    );
  }
  function searchBox() {
    search(true);
    requestAnimationFrame(() => input.current?.focus());
  }
  const user = accounts[0];
  return (
    <div
      className="vm"
      data-dark={prefs.dark}
      data-small={compact}
      data-folded={prefs.folded}
      data-search={searching}
    >
      <div className="vm-header" role="banner">
        <div className="vm-brand">
          <IconButton
            className="vm-mobile"
            label="Mở menu thư"
            icon={Menu}
            onClick={() => drawer(true)}
          />
          <button
            className="vm-launcher"
            aria-label="Danh sách ứng dụng"
            title="Danh sách ứng dụng"
            onClick={() => open("apps")}
          >
            {Array.from({ length: 9 }, (_, i) => (
              <i key={i} />
            ))}
          </button>
          <a href={mailLink(portable, from)}>
            <Brand />
            {APP_NAME}
          </a>
        </div>
        {!section && (
          <div className="vm-search" role="search">
            <button
              role="switch"
              aria-label="Tìm kiếm bằng AI"
              aria-checked="false"
              title="Tìm kiếm bằng AI"
              onClick={() => open("ai")}
            >
              <i />
              AI
            </button>
            <Search />
            <input
              ref={input}
              aria-label="Tìm kiếm trong Tất cả thư"
              placeholder="Tìm kiếm trong Tất cả thư"
              value={query}
              onChange={(e) => find(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  find("");
                  search(false);
                  input.current?.blur();
                }
              }}
            />
            {query && (
              <IconButton
                label="Xóa từ khóa"
                icon={X}
                onClick={() => {
                  find("");
                  input.current?.focus();
                }}
              />
            )}
            <IconButton
              label="Lọc nâng cao"
              icon={SlidersHorizontal}
              onClick={() => open("filter")}
            />
            <IconButton
              className="vm-mobile"
              label="Đóng tìm kiếm"
              icon={X}
              onClick={() => {
                find("");
                search(false);
              }}
            />
          </div>
        )}
        <div className="vm-top-tools">
          {!section && (
            <IconButton
              className="vm-mobile"
              label="Tìm thư"
              icon={Search}
              onClick={searchBox}
            />
          )}
          <button
            className="vm-desktop"
            aria-label="Trợ lý AI"
            title="Trợ lý AI"
            onClick={() => open("ai")}
          >
            <Assistant />
          </button>
          <IconButton
            className="vm-desktop"
            label="Mời người dùng"
            icon={UserPlus}
            onClick={() => open("invite")}
          />
          <button
            aria-label={"Thông báo, " + notices + " chưa xem"}
            title="Thông báo"
            onClick={() => open("notifications")}
          >
            <Bell />
            {notices > 0 && <b>{notices}</b>}
          </button>
          <IconButton
            className="vm-desktop"
            label="Trợ giúp"
            icon={CircleHelp}
            onClick={() => open("help")}
          />
          <IconButton
            label="Tính năng khác"
            icon={CircleEllipsis}
            onClick={() => open("more")}
          />
          <a
            className="vm-desktop"
            href={settingsUrl(portable)}
            title="Thiết lập"
            aria-label="Thiết lập"
          >
            <Settings />
          </a>
          <button
            title={user.email}
            aria-label="Tài khoản cá nhân"
            onClick={() => open("profile")}
          >
            <Avatar text={user.initials} color={user.color} />
          </button>
        </div>
      </div>
      <div className="vm-side" role="navigation" aria-label="Thanh bên">
        {campaign && (
          <a
            className="vm-campaign"
            href={campaign}
            aria-label="Email Marketing"
            title="Mở chiến dịch Email Marketing"
          >
            <Megaphone />
            {!compact && (
              <>
                Email Marketing
                <ArrowUpRight />
              </>
            )}
          </a>
        )}
        {sidebar(false)}
      </div>
      <div className="vm-main" role="main" aria-label={APP_NAME}>
        {campaign && (
          <a className="vm-campaign vm-mobile" href={campaign}>
            <Megaphone />
            Email Marketing
            <ArrowUpRight />
          </a>
        )}
        {section ? (
          <div className="vm-setup">
            <h1>{section[1]}</h1>
            {section[0] === "account" &&
              accounts.map((a) => (
                <p className="vm-person" key={a.id}>
                  <Avatar text={a.initials} color={a.color} />
                  {a.email}
                </p>
              ))}
            <p>
              Phần cấu hình này thuộc giai đoạn {section[2]}. Bản hiện tại chỉ
              cho phép xem danh mục thiết lập.
            </p>
            <a className="vm-text" href={mailLink(portable, from)}>
              Về hộp thư
            </a>
          </div>
        ) : (
          <Inbox
            key={JSON.stringify([location, tab, query])}
            mail={mail}
            prefs={prefs}
            location={location}
            query={query}
            tab={tab}
            change={change}
            changeTab={(index) => navigate(location, index)}
            clear={() => navigate()}
            read={(m) => {
              change([m.id], "unread", false);
              read(m);
            }}
          />
        )}
      </div>
      <div className="vm-dock" role="navigation" aria-label="Ứng dụng liên kết">
        {!prefs.folded && (
          <>
            <div>
              <AppLinks portable={portable} prefs={prefs} dock />
            </div>
            <IconButton
              icon={Settings}
              label="Tùy chỉnh thanh ứng dụng"
              onClick={() => open("dock")}
            />
          </>
        )}
        <IconButton
          className="vm-fold"
          icon={prefs.folded ? ChevronLeft : ChevronRight}
          label={prefs.folded ? "Mở thanh ứng dụng" : "Thu gọn thanh ứng dụng"}
          onClick={() => save({ folded: !prefs.folded })}
        />
      </div>
      {mobile && (
        <Dialog
          title={section ? "Thiết lập" : APP_NAME}
          close={() => drawer(false)}
          drawer
        >
          {sidebar(true)}
        </Dialog>
      )}
      {panel && (
        <Tools
          key={panel}
          panel={panel}
          portable={portable}
          prefs={prefs}
          save={save}
          open={open}
          goto={(account) => navigate({ box: "inbox", account })}
          noticeCount={notices}
          mark={() => notify(0)}
        />
      )}
      {letter && (
        <Dialog title="Xem nhanh thư mẫu" close={() => read(null)}>
          <h2>{letter.subject}</h2>
          <p>
            {letter.from} · {letter.email}
          </p>
          <p>
            Hộp thư {accounts.find((a) => a.id === letter.account)?.email} ·{" "}
            {letter.time}
          </p>
          <div className="vm-preview">{letter.body}</div>
          {letter.file && <p>{letter.file} · Tên tệp minh họa</p>}
          {portable && from && letter.account === "projects" && (
            <p>
              <a className="vm-text" href={marketingLink(true, from) + "#email-inbox"}>
                Mở phản hồi và giao việc trong Email Marketing
              </a>
              <br />
              Chọn nhu cầu trong hộp thư chung. Nội dung và tệp của thư này được giữ trong Mail.
            </p>
          )}
        </Dialog>
      )}
      {warning && (
        <div role="alert" className="vm-warning">
          {warning}
          <IconButton label="Đóng cảnh báo" icon={X} onClick={() => warn("")} />
        </div>
      )}
    </div>
  );
}
