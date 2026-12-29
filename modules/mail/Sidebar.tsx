import { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  Folder,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  PencilLine,
  Plus,
  SlidersHorizontal,
  Tag,
  X,
} from "lucide-react";
import { boxes, primaryCount, type Box, type Quick } from "./config";
import { move, toggle, type Preferences } from "./logic/preferences";
import {
  accounts,
  unreadCount,
  type Location,
  type Message,
  type Account,
} from "./logic/inbox";
import { Avatar, boxIcons, IconButton, SortItem } from "./ui";

type Props = {
  prefs: Preferences;
  mail: Message[];
  current: Location | null;
  navigate: (where: Location) => void;
  save: (changes: Partial<Preferences>) => void;
  compact: boolean;
  mobile: boolean;
  open: (
    name: "folder" | "label" | "compose" | "add-account" | Account,
  ) => void;
};
const quickName = (key: Quick) =>
  key === "unified"
    ? "Tất cả thư đến"
    : key === "inbox"
      ? "Hộp thư"
      : boxes[key];
function EditMenu({
  prefs,
  save,
  cancel,
}: {
  prefs: Preferences;
  save: Props["save"];
  cancel: () => void;
}) {
  const [draft, set] = useState(prefs);
  const [more, show] = useState(true);
  function quick(key: Quick, index: number) {
    const title = quickName(key);
    return (
      <SortItem
        group="quick"
        label={title}
        key={key}
        index={index}
        total={draft.order.length}
        reorder={(from, to) =>
          set({ ...draft, order: move(draft.order, from, to) })
        }
      >
        <label>
          <input
            type="checkbox"
            checked={draft.pins.includes(key)}
            onChange={() => set({ ...draft, pins: toggle(draft.pins, key) })}
          />
          {title}
        </label>
      </SortItem>
    );
  }
  return (
    <>
      <div className="vm-compose">
        <strong className="vm-grow">Tùy chỉnh menu</strong>
        <IconButton
          label="Hủy tùy chỉnh"
          icon={X}
          className="vm-red"
          onClick={cancel}
        />
        <IconButton
          label="Lưu tùy chỉnh"
          className="vm-green"
          icon={Check}
          onClick={() =>
            save({
              order: draft.order,
              pins: draft.pins,
              accounts: draft.accounts,
            })
          }
        />
      </div>
      <div className="vm-side-scroll">
        <p className="vm-hint">
          Chọn mục để ghim. Kéo hoặc dùng mũi tên để đổi thứ tự.
        </p>
        {draft.order.slice(0, primaryCount).map(quick)}
        <button
          className="vm-divider"
          aria-expanded={more}
          onClick={() => show(!more)}
        >
          <ChevronDown />
          {more ? "Ẩn bớt" : "Hiện thêm"}
        </button>
        {more &&
          draft.order
            .slice(primaryCount)
            .map((key, i) => quick(key, i + primaryCount))}
        <div className="vm-group">TÀI KHOẢN</div>
        {draft.accounts.map((id, i) => {
          const account = accounts.find((a) => a.id === id)!;
          return (
            <SortItem
              key={id}
              label={account.name}
              group="accounts"
              index={i}
              total={accounts.length}
              reorder={(from, to) =>
                set({ ...draft, accounts: move(draft.accounts, from, to) })
              }
            >
              <span className="vm-cut" title={account.email}>
                {account.email}
              </span>
            </SortItem>
          );
        })}
      </div>
    </>
  );
}

export function Sidebar({
  prefs,
  mail,
  current,
  navigate,
  save,
  open,
  compact,
  mobile,
}: Props) {
  const [edit, editing] = useState(false);
  const [expanded, expand] = useState<Account[]>([]);
  const [folders, showFolders] = useState(true);
  const [labels, showLabels] = useState(true);
  function row(location: Location, title: string, unified = false) {
    const { box, account } = location;
    const Icon = unified ? Layers : boxIcons[box];
    const active =
      current?.box === box &&
      current.account === account &&
      !current.folder &&
      !current.label;
    const count = box === "inbox" ? unreadCount(mail, account) : 0;
    return (
      <button
        key={account ?? box}
        className="vm-link"
        aria-label={title + (count ? ", " + count + " thư chưa đọc" : "")}
        aria-current={active ? "page" : undefined}
        onClick={() => navigate(location)}
        title={title}
      >
        <Icon className={box === "trash" ? "vm-red" : ""} />
        <span className="vm-grow vm-cut">{title}</span>
        {count > 0 && <b>{count}</b>}
      </button>
    );
  }
  function pinned(key: Quick) {
    if (key === "inbox")
      return prefs.accounts.map((id) =>
        row(
          { box: "inbox", account: id },
          accounts.find((a) => a.id === id)!.name,
        ),
      );
    return row(
      { box: key === "unified" ? "inbox" : key },
      quickName(key),
      key === "unified",
    );
  }
  if (edit)
    return (
      <EditMenu
        prefs={prefs}
        cancel={() => editing(false)}
        save={(changes) => {
          save(changes);
          editing(false);
        }}
      />
    );
  return (
    <>
      <div className="vm-compose">
        <button
          className="vm-primary"
          aria-label="Soạn thư"
          title="Soạn thư"
          onClick={() => open("compose")}
        >
          <PencilLine />
          {!compact && "Soạn thư"}
        </button>
        {!compact && (
          <IconButton
            icon={SlidersHorizontal}
            label="Tùy chỉnh menu"
            onClick={() => editing(true)}
          />
        )}
      </div>
      <div className="vm-side-scroll">
        {prefs.order.filter((key) => prefs.pins.includes(key)).map(pinned)}
        {!compact && (
          <>
            <div className="vm-section">
              <button
                aria-expanded={folders}
                onClick={() => showFolders(!folders)}
              >
                <ChevronDown />
                Thư mục
              </button>
              <IconButton
                label="Thêm thư mục"
                icon={Plus}
                onClick={() => {
                  showFolders(true);
                  open("folder");
                }}
              />
            </div>
            {folders &&
              prefs.folders.map((name) => (
                <button
                  key={name}
                  className="vm-link"
                  aria-current={current?.folder === name ? "page" : undefined}
                  onClick={() => navigate({ box: "all", folder: name })}
                >
                  <Folder />
                  <span className="vm-cut">{name}</span>
                </button>
              ))}
            <div className="vm-section">
              <button
                aria-expanded={labels}
                onClick={() => showLabels(!labels)}
              >
                <ChevronDown />
                Nhãn
              </button>
              <IconButton
                label="Thêm nhãn"
                icon={Plus}
                onClick={() => {
                  showLabels(true);
                  open("label");
                }}
              />
            </div>
            {labels &&
              prefs.labels.map(({ name, color }) => (
                <button
                  key={name}
                  className="vm-link"
                  aria-current={current?.label === name ? "page" : undefined}
                  onClick={() => navigate({ box: "all", label: name })}
                >
                  <Tag color={color} fill={color} className="vm-tag" />
                  <span className="vm-cut">{name}</span>
                </button>
              ))}
            <div className="vm-section vm-accounts">
              <span>TÀI KHOẢN</span>
              <button className="vm-text" onClick={() => open("add-account")}>
                <Plus /> Thêm
              </button>
            </div>
            {prefs.accounts.map((id) => {
              const a = accounts.find((a) => a.id === id)!;
              const visible = expanded.includes(id);
              return (
                <div key={id} className="vm-account">
                  <div className="vm-account-row">
                    <button
                      aria-expanded={visible}
                      onClick={() => expand(toggle(expanded, id))}
                    >
                      <Avatar text={a.initials} color={a.color} />
                      <span className="vm-cut">{a.email}</span>
                      <ChevronRight />
                    </button>
                    <IconButton
                      label={"Tùy chọn " + a.email}
                      icon={Ellipsis}
                      onClick={() => open(id)}
                    />
                  </div>
                  {visible && (
                    <div className="vm-boxes">
                      {Object.keys(boxes)
                        .filter((key): key is Box => Object.hasOwn(boxes, key))
                        .map((box) => row({ box, account: id }, boxes[box]))}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>
      {!mobile && (
        <button
          className="vm-foot"
          aria-label={compact ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
          title={compact ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
          onClick={() => save({ compact: !compact })}
        >
          {compact ? (
            <PanelLeftOpen />
          ) : (
            <>
              <PanelLeftClose />
              Thu gọn
            </>
          )}
        </button>
      )}
    </>
  );
}
