import { useState } from "react";
import { SuiteLinks } from "../../shared/shell/SuiteLinks";
import { useLayout } from "../../shared/shell/appearance";
import { appNames, menu } from "../../shared/shell/layout";
import { mailLink, marketingLink, originOf } from "./links";
import {
  ArrowLeft,
  Bell,
  Check,
  ChevronRight,
  CircleHelp,
  Info,
  Inbox,
  Menu,
  Moon,
  PanelRightClose,
  Plus,
  Settings,
  Sun,
  UserPlus,
  WandSparkles,
} from "lucide-react";
import { apps, APP_NAME, settings } from "./config";
import { accounts, normalize, type Account } from "./logic/inbox";
import {
  colors,
  move,
  preferences,
  toggle,
  type Preferences,
} from "./logic/preferences";
import { appIcons, Avatar, Dialog, SortItem } from "./ui";
export type Panel =
  | "apps"
  | "help"
  | "invite"
  | "notifications"
  | "more"
  | "dock"
  | "profile"
  | "compose"
  | "add-account"
  | "ai"
  | "filter"
  | "folder"
  | "label"
  | Account;
type Props = {
  panel: Panel;
  portable: boolean;
  prefs: Preferences;
  save: (changes: Partial<Preferences>) => void;
  open: (p: Panel | null) => void;
  goto: (id?: Account) => void;
  noticeCount: number;
  mark: () => void;
};
const notes = {
  compose: [
    "Soạn thư",
    "Cửa sổ soạn, lưu nháp và đính kèm thuộc giai đoạn 3. Hiện chỉ có thể xem thư mẫu.",
  ],
  ai: [
    "Trợ lý Mail",
    "Tìm kiếm bằng AI và hỗ trợ soạn thư thuộc giai đoạn 8. Ô tìm kiếm hiện tra từ khóa ngay trên máy.",
  ],
  filter: [
    "Lọc nâng cao",
    "Bộ lọc nhiều điều kiện thuộc giai đoạn 2. Anh chị có thể lọc nhanh theo trạng thái, sao, mức quan trọng và tệp ngay trên danh sách.",
  ],
  invite: [
    "Mời người dùng",
    "Bản duyệt chưa mở quản lý người dùng. Không có lời mời nào được gửi.",
  ],
  "add-account": [
    "Thêm tài khoản",
    "Bản duyệt dùng hai hộp thư mẫu. Thiết lập tài khoản thuộc giai đoạn 4, kết nối nhà cung cấp thuộc giai đoạn 7.",
  ],
} as const;

export function settingsUrl(portable: boolean, slug = "general") {
  return mailLink(portable, originOf(window.location.search), slug);
}
export function SettingsNav({
  portable,
  active,
}: {
  portable: boolean;
  active: string;
}) {
  return (
    <div className="vm-settings-nav">
      <a href={mailLink(portable, originOf(window.location.search))}>
        <ArrowLeft />
        Quay lại {APP_NAME}
      </a>
      <strong>Thiết lập</strong>
      {settings.map(([key, title]) => (
        <a
          key={key}
          aria-current={active === key ? "page" : undefined}
          href={settingsUrl(portable, key)}
        >
          {title}
        </a>
      ))}
    </div>
  );
}
export function AppLinks({
  portable,
  prefs,
  dock = false,
}: {
  portable: boolean;
  prefs: Preferences;
  dock?: boolean;
}) {
  const config=useLayout(portable);
  const ids={people:"hr",sales:"business",work:"workflow",home:"home",settings:"settings",chat:"chat",marketing:"marketing"};
  return (
    <>
      {(dock
        ? prefs.dock.filter((id) => prefs.visible.includes(id))
        : apps.map((a) => a.id).sort((a,b)=>config.apps.findIndex(x=>x.id===ids[a])-config.apps.findIndex(x=>x.id===ids[b]))
      ).map((id) => {
        const app = apps.find((a) => a.id === id)!;
        const entry=menu(config,ids[id]);
        if(entry?.hidden)return null;
        const label=entry&&entry.name!==appNames[entry.id]?entry.name:app.label;
        const Icon = appIcons[id];
        const from = id === "marketing" && originOf(window.location.search);
        return (
          <a
            key={id}
            className="vm-app"
            aria-label={label}
            title={label}
            href={
              from
                ? marketingLink(portable, from)
                : portable
                  ? app.file
                  : app.path
            }
          >
            <span style={{ background: app.color }}>
              <Icon />
              {(id === "chat" || id === "work") && (
                <i aria-label="Có tin mới" />
              )}
            </span>
            {!dock && label}
          </a>
        );
      })}
      {portable && !dock && <SuiteLinks/>}
    </>
  );
}
export function Tools({
  panel,
  portable,
  save,
  prefs,
  open,
  goto,
  noticeCount,
  mark,
}: Props) {
  const [draft, set] = useState(prefs);
  const [name, rename] = useState("");
  const [color, pick] = useState<(typeof colors)[number]>(colors[0]);
  const [error, showError] = useState("");
  function close() {
    open(null);
  }
  function commit(changes: Partial<Preferences>) {
    save(changes);
    close();
  }
  const cancel = (
    <button className="vm-secondary" onClick={close}>
      Hủy
    </button>
  );
  if (panel === "folder" || panel === "label") {
    const folder = panel === "folder";
    const title = folder ? "Thêm thư mục" : "Thêm nhãn";
    function create() {
      const value = name.trim();
      if (!value)
        return showError("Vui lòng nhập tên " + (folder ? "thư mục" : "nhãn"));
      const entries = folder ? prefs.folders : prefs.labels.map((a) => a.name);
      if (entries.some((n) => normalize(n) === normalize(value)))
        return showError("Tên này đã được sử dụng");
      const changes = folder
        ? { folders: [...prefs.folders, value] }
        : { labels: [...prefs.labels, { name: value, color }] };
      if (!preferences.safeParse({ ...prefs, ...changes }).success)
        return showError("Tên chưa hợp lệ. Vui lòng bỏ ký tự đặc biệt.");
      commit(changes);
    }
    return (
      <Dialog
        title={title}
        close={close}
        actions={
          <>
            {cancel}
            <button form="vm-create" className="vm-primary">
              Lưu
            </button>
          </>
        }
      >
        <form
          id="vm-create"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <label>
            Tên {folder ? "thư mục" : "nhãn"} <span className="vm-red">*</span>
            <input
              type="text"
              required
              maxLength={40}
              autoFocus
              value={name}
              aria-invalid={!!error}
              aria-describedby="vm-error"
              onChange={(e) => {
                rename(e.target.value);
                showError("");
              }}
            />
          </label>
          <span role="alert" id="vm-error" className="vm-red">
            {error}
          </span>
          {!folder && (
            <div className="vm-colors">
              Màu nhãn{" "}
              {colors.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  aria-label={["Đỏ", "Cam", "Xanh lá", "Xanh dương", "Tím"][i]}
                  aria-pressed={color === c}
                  style={{ background: c }}
                  onClick={() => pick(c)}
                >
                  {color === c && <Check />}
                </button>
              ))}
            </div>
          )}
        </form>
      </Dialog>
    );
  }
  if (panel === "dock")
    return (
      <Dialog
        title="Tùy chỉnh thanh ứng dụng"
        close={close}
        actions={
          <>
            {cancel}
            <button
              className="vm-primary"
              onClick={() =>
                commit({ dock: draft.dock, visible: draft.visible })
              }
            >
              Lưu
            </button>
          </>
        }
      >
        {draft.dock.map((id, i) => {
          const a = apps.find((item) => item.id === id)!;
          return (
            <SortItem
              key={id}
              group="dock"
              label={a.label}
              index={i}
              total={draft.dock.length}
              reorder={(from, to) =>
                set({ ...draft, dock: move(draft.dock, from, to) })
              }
            >
              <label>
                <input
                  type="checkbox"
                  checked={draft.visible.includes(id)}
                  onChange={() =>
                    set({ ...draft, visible: toggle(draft.visible, id) })
                  }
                />
                {a.label}
              </label>
            </SortItem>
          );
        })}
      </Dialog>
    );
  if (panel === "apps")
    return (
      <Dialog title="Ứng dụng VinaKIN" close={close}>
        <AppLinks prefs={prefs} portable={portable} />
      </Dialog>
    );
  if (panel === "more")
    return (
      <Dialog title="Tính năng khác" close={close}>
        <button
          onClick={() => {
            save({ dark: !prefs.dark });
            close();
          }}
        >
          {prefs.dark ? <Sun /> : <Moon />}Giao diện{" "}
          {prefs.dark ? "sáng" : "tối"}
        </button>
        <button onClick={() => open("dock")}>
          <PanelRightClose />
          Tùy chỉnh thanh ứng dụng
        </button>
        <button onClick={() => open("ai")}>
          <WandSparkles />
          Trợ lý AI
        </button>
        <button onClick={() => open("invite")}>
          <UserPlus />
          Mời người dùng
        </button>
        <button onClick={() => open("help")}>
          <CircleHelp />
          Trợ giúp
        </button>
        <a href={settingsUrl(portable)}>
          <Settings />
          Thiết lập
        </a>
      </Dialog>
    );
  if (panel === "notifications")
    return (
      <Dialog title="Thông báo" close={close}>
        {noticeCount ? (
          <>
            <button
              onClick={() => {
                mark();
                goto("projects");
              }}
            >
              <Bell />
              Hộp thư Dự án có bản vẽ cần duyệt
              <ChevronRight />
            </button>
            <button
              onClick={() => {
                mark();
                goto("personal");
              }}
            >
              <Bell />
              Có lịch khảo sát showroom mới
              <ChevronRight />
            </button>
            <button className="vm-text" onClick={mark}>
              <Check />
              Đánh dấu tất cả đã xem
            </button>
          </>
        ) : (
          <p>Đã xem hết thông báo mẫu.</p>
        )}
      </Dialog>
    );
  if (panel === "help")
    return (
      <Dialog title={"Trợ giúp " + APP_NAME} close={close}>
        <p>
          <Menu /> Mở thanh bên để chuyển tài khoản. Dùng nút cạnh Soạn thư để
          ghim và sắp xếp các mục.
        </p>
        <p>
          Nhấn Ctrl K để tìm thư và Esc để đóng hộp thoại. Dùng mũi tên cạnh
          từng mục để đổi thứ tự bằng bàn phím.
        </p>
        <p>
          <Info /> Thư giả định được đặt lại khi tải trang. Bố cục, nhãn và thư
          mục được lưu trên trình duyệt này.
        </p>
      </Dialog>
    );
  const a = accounts.find(
    (a) => a.id === panel || (panel === "profile" && a.id === "personal"),
  );
  if (a)
    return (
      <Dialog
        title={panel === "profile" ? "Tài khoản cá nhân" : "Tùy chọn hộp thư"}
        close={close}
      >
        <p className="vm-person">
          <Avatar text={a.initials} color={a.color} />
          <strong>{a.name}</strong> {a.email}
        </p>
        <button onClick={() => goto(a.id)}>
          <Inbox />
          Hộp thư đến
        </button>
        <a href={settingsUrl(portable, "account")}>
          <Settings />
          Thiết lập tài khoản
        </a>
        <button onClick={() => open("add-account")}>
          <Plus />
          Thêm tài khoản
        </button>
      </Dialog>
    );
  if (panel === "personal" || panel === "projects" || panel === "profile")
    return null;
  const [title, description] = notes[panel];
  return (
    <Dialog title={title} close={close}>
      <p>{description}</p>
    </Dialog>
  );
}
