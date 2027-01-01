import {MemberShortcuts} from "../../../shared/ui/MemberShortcuts";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Search, ArrowRight, ArrowDown, ArrowUp, Check, ExternalLink, X } from "lucide-react";
import { qr } from "../../../lib/group/qr";
import { ReleaseInfo, permissionURL } from "./ReleaseInfo";
import type { SystemState, Shortcut } from "../logic/system-preview";
import { initials } from "./UserDirectory";
import { systemSearch } from "../logic/system-preview";

export type Preferences = {
  mini: boolean;
  hidden: string[];
  order: string[];
  muted: string[];
  read: string[];
  small: boolean;
  reduced: boolean;
  compact: boolean;
  hue: string;
};
export type Context = {
  state: SystemState;
  prefs: Preferences;
  update: (changes: Partial<Preferences>) => void;
  apps: Shortcut[];
};
export const panels = {
  launch: "Ứng dụng của tôi",
  notice: "Thông báo",
  account: "Tài khoản",
  help: "Trợ giúp",
  tools: "Thiết lập thanh công cụ",
  files: "Tải tệp Excel",
  assistant: "Trợ lý hệ thống",
  menu: "Điều hướng",
  find: "Tìm chức năng",
};
export type Panel = keyof typeof panels;
export function Dialog({
  kind,
  close,
  children,
}: {
  kind: Panel;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className={"sys-panel sys-" + kind}
      ref={ref}
      aria-labelledby="sys-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sys-wrap">
        <div className="sys-title">
          <h2 id="sys-title">{panels[kind]}</h2>
          <button aria-label="Đóng" onClick={close}>
            <X size={19} />
          </button>
        </div>
        <div
          className="sys-body"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) close();
          }}
        >
          {children}
        </div>
      </div>
    </dialog>
  );
}
const changeSet = (list: string[], key: string) =>
  list.includes(key) ? list.filter((x) => x !== key) : [...list, key];
function FunctionSearch({ state, close }: { state: SystemState; close: () => void }) {
  const [query, change] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const list = systemSearch(state.parts, query);
  useEffect(() => {
    input.current?.focus();
  }, []);
  return (
    <>
      <form
        className="sys-lookup"
        onSubmit={(e) => {
          e.preventDefault();
          if (list.length) {
            location.hash = list[0].to;
            close();
          }
        }}
      >
        <Search size={17} />
        <input
          type="search"
          ref={input}
          aria-label="Tên hoặc mã chức năng"
          placeholder="Ví dụ   nhóm quyền, 3.10…"
          maxLength={100}
          value={query}
          onChange={(e) => change(e.target.value)}
        />
      </form>
      <p role="status">
        {list.length
          ? list.length + " chức năng · Enter mở kết quả đầu tiên"
          : "Không tìm thấy chức năng. Hãy thử tên hoặc mã khác."}
      </p>
      <div className="sys-links">
        {list.map((item) => (
          <a key={item.to} href={"#" + item.to}>
            <span>{item.to}</span>
            <div>
              {item.label}
              {item.alias && <small>{item.alias}</small>}
            </div>
            <ArrowRight size={15} />
          </a>
        ))}
      </div>
    </>
  );
}
export function DisplayOptions({ prefs, update }: Context) {
  return (
    <div className="sys-display">
      <label>
        <input
          type="checkbox"
          checked={prefs.compact}
          onChange={(e) => update({ compact: e.target.checked })}
        />
        <span>Thu gọn dòng bảng trên máy tính</span>
      </label>
      <label>
        <input
          type="checkbox"
          checked={prefs.reduced}
          onChange={(e) => update({ reduced: e.target.checked })}
        />
        <span>Giảm chuyển động</span>
      </label>
      <p>
        Áp dụng cho tài khoản mẫu trên trình duyệt này. Luôn tôn trọng chế độ giảm chuyển động của thiết
        bị.
      </p>
    </div>
  );
}
function Tools({ prefs, apps, update }: Context) {
  function move(i: number, j: number) {
    const order = apps.map((a) => a.code);
    order.splice(j, 0, ...order.splice(i, 1));
    update({ order });
  }
  return (
    <>
      <h3>Tùy chỉnh kích thước</h3>
      <label>
        <input
          type="checkbox"
          checked={prefs.small}
          onChange={(e) => update({ small: e.target.checked })}
        />
        Sử dụng biểu tượng ứng dụng nhỏ
      </label>
      <h3>Sắp xếp và ẩn hiện ứng dụng</h3>
      {!apps.length && <p>Không có ứng dụng nào để thiết lập.</p>}
      {apps.map((a, i) => (
        <div key={a.code} className="sys-line">
          <label>
            <input
              type="checkbox"
              checked={!prefs.hidden.includes(a.code)}
              onChange={() => update({ hidden: changeSet(prefs.hidden, a.code) })}
            />
            {a.name}
          </label>
          <button disabled={!i} aria-label={"Đưa lên " + a.name} onClick={() => move(i, i - 1)}>
            <ArrowUp size={17} />
          </button>
          <button
            disabled={i === apps.length - 1}
            aria-label={"Đưa xuống " + a.name}
            onClick={() => move(i, i + 1)}
          >
            <ArrowDown size={17} />
          </button>
        </div>
      ))}
      <button onClick={() => update({ order: [], hidden: [], small: false })}>Khôi phục mặc định</button>
    </>
  );
}
function Notifications({ state, apps, prefs, update }: Context) {
  const [tab, setTab] = useState(""),
    [unread, setUnread] = useState("Tất cả"),
    [kind, setKind] = useState("Tất cả");
  const notices = state.notices.filter((n) => !prefs.muted.includes(n.app));
  const unseen = notices.filter((n) => !prefs.read.includes(n.key));
  const visible = (unread === "Tất cả" ? notices : unseen).filter(
    (n) => kind === "Tất cả" || n.kind === kind,
  );
  const read = (keys: string[]) =>
    update({ read: [...new Set([...keys, ...prefs.read])].slice(0, 500) });
  return (
    <>
      <div className="sys-tabs">
        <button disabled={!unseen.length} onClick={() => read(unseen.map((n) => n.key))}>
          Đánh dấu đã đọc tất cả
        </button>
        {["Lọc nhanh", "Thiết lập"].map((t) => (
          <button aria-pressed={t === tab} key={t} onClick={() => setTab(t === tab ? "" : t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === "Lọc nhanh" && (
        <>
          <fieldset>
            <legend>Trạng thái</legend>
            {["Tất cả", "Chưa đọc"].map((v) => (
              <label key={v}>
                <input type="radio" name="read" checked={v === unread} onChange={() => setUnread(v)} />
                {v}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Loại thông báo</legend>
            {["Tất cả", "Hoạt động", "Hệ thống"].map((v) => (
              <label key={v}>
                <input type="radio" name="type" checked={v === kind} onChange={() => setKind(v)} />
                {v}
              </label>
            ))}
          </fieldset>
        </>
      )}
      {tab === "Thiết lập" && (
        <>
          <h3>Chọn ứng dụng hiển thị thông báo ở Hệ thống</h3>
          {apps
            .filter((a) => state.notices.some((n) => n.app === a.code))
            .map((a) => (
              <label key={a.code}>
                <input
                  type="checkbox"
                  checked={!prefs.muted.includes(a.code)}
                  onChange={() => update({ muted: changeSet(prefs.muted, a.code) })}
                />
                {a.name}
              </label>
            ))}
          <p>Các mục đang chờ duyệt vẫn giữ nguyên trong danh sách phê duyệt.</p>
        </>
      )}
      {!visible.length && <p>Không có thông báo phù hợp.</p>}
      {visible.map((n) => (
        <div className="sys-line" key={n.key}>
          <div>
            <a href={"#" + n.to} onClick={() => read([n.key])}>
              {n.title}
            </a>
            <small>
              {n.kind} ·{" "}
              {new Intl.DateTimeFormat("vi-VN", {
                timeZone: "Asia/Ho_Chi_Minh",
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              }).format(n.date)}{" "}
              lúc{" "}
              {new Date(n.date).toLocaleTimeString("vi-VN", {
                timeZone: "Asia/Ho_Chi_Minh",
                hour12: false,
              })}
            </small>
          </div>
          {!prefs.read.includes(n.key) && (
            <button
              title="Đánh dấu đã đọc"
              aria-label={"Đánh dấu đã đọc " + n.title}
              onClick={() => read([n.key])}
            >
              <Check size={18} />
            </button>
          )}
        </div>
      ))}
    </>
  );
}
function Help({ apps }: Context) {
  const url = permissionURL;
  const [message, set] = useState("");
  const code = qr(url);
  const chat = apps.find((a) => a.href === "chat.html");
  return (
    <>
      <h3>Hướng dẫn sử dụng · F1</h3>
      <ReleaseInfo simulator />
      <ol>
        <li>
          Chọn <a href="#3.10">Người dùng</a> để xem tài khoản trong phạm vi được giao.
        </li>
        <li>
          Trong <a href="#3.2">Ứng dụng</a>, chọn một ứng dụng để xem nhóm và quyền.
        </li>
        <li>
          Mở <a href="#3.4">Phê duyệt quyền</a> để đối chiếu người lập và cấp duyệt.
        </li>
      </ol>
      {chat && <a href={chat.href}>Trao đổi qua VinaKIN Chat ↗</a>}
      <h3>Bảo vệ dữ liệu</h3>
      <p>Chỉ sử dụng hồ sơ giả định. Không nhập mật khẩu hoặc thông tin cá nhân thật vào bản thử.</p>
      <h3>Mở trên điện thoại</h3>
      <p>Quét mã để mở <a href={url}>mục Người dùng trên CRM mẫu</a>. Trong menu trình duyệt, chọn Thêm vào màn hình chính.</p>
      <svg
        width="142"
        height="142"
        role="img"
        aria-label="Mã QR mở Hệ thống VinaKIN"
        viewBox={"-4 -4 " + (code.length + 8) + " " + (code.length + 8)}
        shapeRendering="crispEdges"
        style={{ background: "white" }}
      >
        <path
          fill="#102746"
          d={code
            .flatMap((row, y) => row.map((on, x) => (on ? "M" + x + " " + y + "h1v1h-1z" : "")))
            .join("")}
        />
      </svg>
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            set("Đã sao chép liên kết");
          } catch {
            set(url);
          }
        }}
      >
        Sao chép liên kết
      </button>
      <p role="status">{message}</p>
    </>
  );
}
export function PanelContent({ kind, ctx, close }: { kind: Panel; ctx: Context; close: () => void }) {
  const { state, prefs, apps, update } = ctx;
  const self = state.users.find((u) => u.id === state.who);
  const complete =
    [self?.id, self?.name, self?.team, self?.base, self?.roleName].filter(Boolean).length * 20;
  const profile = apps.find((a) => a.href === "people.html");
  if (kind === "tools")
    return (
      <>
        <Tools {...ctx} />
        <h3>Giao diện Hệ thống</h3>
        <DisplayOptions {...ctx} />
      </>
    );
  if (kind === "find") return <FunctionSearch state={state} close={close} />;
  if (kind === "notice") return <Notifications {...ctx} />;
  if (kind === "help") return <Help {...ctx} />;
  if (kind === "account")
    return (
      <>
        <MemberShortcuts/>
        <div className="sys-id">
          <b style={{ background: prefs.hue }}>{initials(state.name)}</b>
          <div>
            <strong>{state.name}</strong>
            <small>{state.who.toLowerCase()}@example.test · VinaKIN</small>
            <small>
              {state.role} · {state.team}
            </small>
          </div>
        </div>
        <div className="sys-tabs">
          {["#2458bc", "#096856", "#6c45ac", "#ae3b53"].map((hue, i) => (
            <button
              key={hue}
              aria-label={"Màu ảnh đại diện " + (i + 1)}
              aria-pressed={hue === prefs.hue}
              style={{ background: hue, color: "white", width: 32 }}
              onClick={() => update({ hue })}
            >
              {prefs.hue === hue ? "✓" : ""}
            </button>
          ))}
        </div>
        <div className="sys-info">
          Hồ sơ tài khoản mẫu · {complete}%
          <progress aria-label="Mức hoàn thiện tài khoản" max={100} value={complete} />
          {profile && <a href={profile.href}>Mở Thông tin nhân sự ↗</a>}
        </div>
        <div className="sys-links">
          <a href="#7.1">Tài khoản và thiết bị</a>
          <a href="#3.3">Quyền truy cập của tôi</a>
          <a href="#7.2">Nhật ký hoạt động</a>
        </div>
        <p>Mật khẩu do Google Workspace quản lý. Phiên này chỉ dùng tài khoản mẫu.</p>
        <a href="../settings.html#overview">Thoát bản mô phỏng</a>
      </>
    );
  if (kind === "files")
    return (
      <>
        <h3>Tệp trong bản xem thử</h3>
        <p>
          Chưa có tệp Excel để tải. Mẫu nhập và kết quả được tải trực tiếp tại ứng dụng có quyền sử dụng.
        </p>
        <button onClick={close}>Đóng</button>
      </>
    );
  if (kind === "assistant")
    return (
      <>
        <h3>Tra cứu nhanh</h3>
        <div className="sys-links">
          <a href="#3.3">Ai được xem dữ liệu nào?</a>
          <a href="#3.4">Những đề nghị nào đang chờ?</a>
          <a href="#7.1">Kiểm tra đăng nhập và thiết bị</a>
        </div>
        <p>Hướng dẫn tại chỗ. Chưa kết nối dịch vụ AI.</p>
      </>
    );
  return (
    <div className="sys-links">
      <a href="home.html">
        Bàn Làm Việc · VinaKIN <ExternalLink size={16} />
      </a>
      {apps.map((a) => (
        <a key={a.code} href={a.href}>
          {a.name}
          <ExternalLink size={15} />
        </a>
      ))}
    </div>
  );
}
