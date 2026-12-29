import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  Bell,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Ellipsis,
  Grid3X3,
  ListChecks,
  Mail,
  Settings,
  Target,
  UserRoundPlus,
  Workflow,
  UsersRound,
  SlidersHorizontal,
  LogOut,
  PanelLeft,
} from "lucide-react";
import { Avatar, Icon, Modal, Pop } from "./ui";
import { staff, who, type Snapshot, type Action } from "./logic/model";
export { waits } from "./waiting";
export type Save = (action: Action, files?: Map<string, File>) => Promise<void>;
export function Frame({
  s,
  children,
  section,
  go,
  save,
  switchTo,
  alert,
}: {
  s: Snapshot;
  children: ReactNode;
  section: string;
  go: (k: string) => void;
  save: Save;
  switchTo: (id: string) => void;
  alert: (s: string) => void;
}) {
  const [small, collapse] = useState(false),
    [menu, set] = useState(""),
    [modal, open] = useState(""),
    [unread, only] = useState(false),
    [kind, filter] = useState(""),
    [mobile, toggle] = useState(false),
    [quick, show] = useState(false);
  const count = s.notices.filter((n) => !s.pref.read.includes(n.id)).length;
  const choose = (k: string) => {
    set("");
    open(k);
  };
  const link = (k: string) => {
    set("");
    toggle(false);
    go(k);
  };
  const button = (
    k: string,
    label: string,
    icon: ReactNode,
    content: ReactNode,
  ) => (
    <div className="ganchor">
      <Icon label={label} onClick={() => set(menu === k ? "" : k)}>
        {icon}
      </Icon>
      {menu === k && (
        <Pop cls={k} close={() => set("")}>
          {content}
        </Pop>
      )}
    </div>
  );
  const list = s.notices.filter(
    (x) =>
      (!unread || !s.pref.read.includes(x.id)) && (!kind || x.kind === kind),
  );
  const mark = (ids: string[]) =>
    save({ op: "read", ids }).catch((e) => alert(e.message));
  const profile = staff.find((x) => x.id === s.user)!;
  return (
    <div
      className={
        "gframe" + (small ? " compact" : "") + (mobile ? " mobile-open" : "")
      }
    >
      <header className="ghead">
        <Icon
          label="Mở menu"
          className="mobile-nav"
          onClick={() => toggle(!mobile)}
        >
          <PanelLeft />
        </Icon>
        {button(
          "apps",
          "Ứng dụng",
          <Grid3X3 />,
          <>
            <h3>Ứng dụng VinaKIN</h3>
            <Link prefetch={false} href="/home">
              <Grid3X3 />
              Bàn làm việc
            </Link>
            <Link prefetch={false} href="/workflow">
              <Workflow />
              Workflow
            </Link>
            <Link prefetch={false} href="/people">
              <UsersRound />
              Thông tin nhân sự
            </Link>
            <Link prefetch={false} href="/hr">
              <BriefcaseBusiness />
              Chấm công
            </Link>
            <Link prefetch={false} href="/payroll">
              <ListChecks />
              Bảng lương
            </Link>
            <Link prefetch={false} href="/goals">
              <Target />
              Mục tiêu
            </Link>
          </>,
        )}
        <Link prefetch={false} className="gbrand" href="/home">
          <span />
          VinaKIN
        </Link>
        <strong>Mục tiêu</strong>
        <div className="gtools">
          <Icon
            label="Mời đồng nghiệp"
            className="wide"
            onClick={() => choose("Mời đồng nghiệp")}
          >
            <UserRoundPlus />
          </Icon>
          {button(
            "bell",
            "Thông báo",
            <>
              <Bell />
              {count > 0 && <sup>{count}</sup>}
            </>,
            <>
              <div className="grow">
                <h2>Thông báo</h2>
                <Icon label="Thiết lập" onClick={() => link("settings")}>
                  <Settings />
                </Icon>
              </div>
              <div className="grow">
                <button
                  className="text"
                  onClick={() => mark(s.notices.map((x) => x.id))}
                >
                  Đánh dấu đã đọc tất cả
                </button>
                <button onClick={() => show(!quick)}>
                  <SlidersHorizontal />
                  Lọc nhanh
                </button>
              </div>
              {quick && (
                <div className="grow">
                  <label>
                    Trạng thái
                    <select
                      value={unread ? 1 : 0}
                      onChange={(e) => only(e.target.value === "1")}
                    >
                      <option value={0}>Tất cả</option>
                      <option value={1}>Chưa đọc</option>
                    </select>
                  </label>
                  <label>
                    Loại thông báo
                    <select
                      value={kind}
                      onChange={(e) => filter(e.target.value)}
                    >
                      <option value="">Tất cả</option>
                      {["Hoạt động", "Hệ thống", "Khuyến mãi"].map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
              {list.map((n) => (
                <article key={n.id}>
                  <b>{n.text}</b>
                  <small>
                    {new Date(n.time)
                      .toLocaleString("vi-VN", {
                        timeZone: "Asia/Ho_Chi_Minh",
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                        hour12: false,
                      })
                      .split(" ")
                      .reverse()
                      .join(" lúc ")}
                  </small>
                  {!s.pref.read.includes(n.id) && (
                    <button className="text" onClick={() => mark([n.id])}>
                      Đánh dấu đã đọc
                    </button>
                  )}
                </article>
              ))}
              {!list.length && <p>Không có dữ liệu</p>}
            </>,
          )}
          <Icon
            className="wide"
            label="Trợ giúp"
            onClick={() => choose("Trợ giúp")}
          >
            <CircleHelp />
          </Icon>
          {button(
            "more",
            "Khác",
            <Ellipsis />,
            <>
              <button onClick={() => choose("Mời đồng nghiệp")}>
                Mời đồng nghiệp
              </button>
              <button onClick={() => choose("Trợ giúp")}>Trợ giúp</button>
              <Link prefetch={false} href="/workflow?studio=goals">
                Mục tiêu và KPI trong Workflow
              </Link>
            </>,
          )}
          <Icon label="Thiết lập" onClick={() => link("settings")}>
            <Settings />
          </Icon>
          {button(
            "account",
            "Tài khoản",
            <Avatar id={s.user} />,
            <>
              <b>{profile.name}</b>
              <small>{s.user.toLowerCase()}@example.test · VinaKIN</small>
              {["Đổi mật khẩu", "Thiết lập tài khoản", "Thiết lập bảo mật"].map(
                (k) => (
                  <button key={k} onClick={() => choose(k)}>
                    {k}
                  </button>
                ),
              )}
              <label>
                Ngôn ngữ
                <select
                  value={s.pref.language}
                  onChange={(e) =>
                    save({
                      op: "language",
                      value: e.target.value === "en" ? "en" : "vi",
                    }).catch((err) => alert(err.message))
                  }
                >
                  <option value="vi">Việt Nam</option>
                  <option value="en">English</option>
                </select>
              </label>
              <label>
                Tài khoản mẫu
                <select
                  value={s.user}
                  onChange={(e) => {
                    set("");
                    switchTo(e.target.value);
                  }}
                >
                  {staff.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.id === "NV01" ? " · Quản trị" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <button onClick={() => choose("Đăng xuất")}>
                <LogOut />
                Đăng xuất
              </button>
            </>,
          )}
        </div>
      </header>
      {mobile && (
        <button
          className="veil"
          aria-label="Đóng menu"
          onClick={() => toggle(false)}
        />
      )}
      <aside className="gnav">
        <div className="gspace">
          <span>
            <Target />
          </span>
          <div>
            VinaKIN<small>Quản trị mục tiêu</small>
          </div>
        </div>
        {(
          [
            ["goals", "Mục tiêu", Target],
            ["reports", "Báo cáo", ChartNoAxesCombined],
            ["settings", "Thiết lập", Settings],
          ] as const
        ).map(([k, label, I]) => (
          <button
            title={label}
            key={k}
            className={section === k ? "chosen" : ""}
            onClick={() => link(k)}
          >
            <I />
            <span>{label}</span>
          </button>
        ))}
        <div className="gbottom">
          <Link prefetch={false} href="/workflow?studio=goals" title="Workflow">
            <Workflow />
            <span>Workflow</span>
          </Link>
          <small>Dữ liệu mẫu</small>
          <button onClick={() => collapse(!small)} aria-label="Thu gọn menu">
            {small ? <ChevronRight /> : <ChevronLeft />}
            <span>Thu gọn</span>
          </button>
        </div>
      </aside>
      <main className="gmain">{children}</main>
      {modal && (
        <Modal
          title={modal}
          close={() => open("")}
          footer={
            <button className="primary" onClick={() => open("")}>
              Đóng
            </button>
          }
        >
          {modal === "Trợ giúp" ? (
            <p>
              Chọn đơn vị hoặc nhân viên, sau đó thêm mục tiêu cho kỳ cần theo
              dõi. Dùng bút chì để sửa. Dùng dấu cộng trên bản đồ để tạo mục
              tiêu theo viễn cảnh. Chỉ nhập dữ liệu minh họa.
            </p>
          ) : modal === "Mời đồng nghiệp" ? (
            <>
              <p>
                Bản nội bộ đang dùng sáu tài khoản giả định. Không gửi thư thật.
              </p>
              {staff
                .filter((x) => x.id !== s.user)
                .map((p) => (
                  <p key={p.id}>
                    <Mail /> {who(p.id)} · {p.id.toLowerCase()}@example.test
                  </p>
                ))}
            </>
          ) : modal === "Đăng xuất" ? (
            <button
              onClick={() => {
                open("");
                switchTo("");
              }}
            >
              Kết thúc phiên mẫu
            </button>
          ) : (
            <p>
              Chức năng thuộc VinaKIN ID. Không thay đổi tài khoản thật trong
              bản mẫu.
            </p>
          )}
        </Modal>
      )}
    </div>
  );
}
