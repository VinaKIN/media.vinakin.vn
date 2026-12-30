import {
  useState,
  useRef,
  useEffect,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import { ChevronRight, ChevronLeft, Ellipsis, X } from "lucide-react";
import { type Flow, type Book, type Job, display, people } from "./logic/board";
import { type Write } from "./store";
export type Popup = { type: string; id?: string; ids?: string[] };
export type UI = {
  book: Book;
  flow: Flow;
  user: number;
  now: number;
  manager: boolean;
  uploads: Map<string, File>;
  jobs: Job[];
  filtered: Job[];
  pane: string;
  query: URLSearchParams;
  go: (q: Record<string, string>, replace?: boolean) => void;
  open: (type: string, id?: string, ids?: string[]) => void;
  close: () => void;
  save: (what: string, write: Write, after?: () => void) => Promise<void>;
  notice: (s: string) => void;
  error: string;
  busy: boolean;
};
export const Context = createContext<UI | null>(null);
export const useDesk = () => useContext(Context)!;
export const tabs: Record<string, string> = {
  board: "Dạng bảng",
  list: "Danh sách",
  draft: "Danh sách nháp",
  reports: "Báo cáo",
  fields: "Trường tuỳ chỉnh",
  print: "Mẫu in",
  settings: "Cài đặt",
  log: "Lịch sử hoạt động",
  email: "Lịch sử gửi email",
  members: "Thành viên",
  archive: "Lưu trữ nhiệm vụ",
  my: "Nhiệm vụ của tôi",
  todo: "Công việc của tôi",
};
export type Action = [string, string, Action[]?];
export const exportsMenu: Action[] = [
  ["import", "Nhập nhiều nhiệm vụ từ file Excel"],
  ["many", "Nhập nhiều nhiệm vụ với dữ liệu dạng bảng"],
  ["one", "Nhập một nhiệm vụ với dữ liệu dạng bảng"],
  ["export", "Xuất nhiệm vụ ra Excel"],
  ["times", "Xuất thông tin giai đoạn của nhiệm vụ"],
  ["tables", "Xuất nhiệm vụ với dữ liệu dạng bảng"],
  ["old", "Xuất nhiệm vụ lưu trữ ra Excel"],
  ["schema", "Xuất trường tuỳ chỉnh ra Excel"],
  ["grant", "Phân quyền nhập Excel"],
];
export const processMenu: Action[] = [
  ["rename", "Chỉnh sửa nhanh"],
  ["add", "Thêm giai đoạn"],
  ["copyFlow", "Nhân bản quy trình"],
  ["excel", "Nhập & xuất Excel", exportsMenu],
  [
    "hooks",
    "Webhook",
    [
      ["hook", "Quản lý webhook của quy trình"],
      ["hookLog", "Lịch sử webhook của quy trình"],
      ["trace", "Truy vết webhook"],
    ],
  ],
  [
    "advanced",
    "Chỉnh sửa nâng cao",
    [
      ["labels", "Quản lý nhãn quy trình"],
      ["reasons", "Chỉnh sửa lý do thất bại"],
      ["forward", "Cài đặt chuyển tiếp quy trình"],
      ["printing", "Lựa chọn tuỳ chỉnh in"],
      ["admin", "Tuỳ chỉnh cho quản trị hệ thống"],
    ],
  ],
  [
    "convert",
    "Chuyển đổi dữ liệu",
    [
      ["json", "Chuyển đổi dữ liệu Excel sang JSON"],
      ["readJson", "Nhập file JSON lên quy trình"],
    ],
  ],
  ["audit", "Lịch sử chỉnh sửa"],
  ["closeFlow", "Đóng quy trình"],
  ["removeFlow", "Xóa quy trình"],
];
export const stepMenu: Action[] = [
  ["stage", "Chỉnh sửa giai đoạn"],
  ["guide", "Hướng dẫn hoàn thành nhiệm vụ"],
  ["defaults", "Công việc tạo sẵn"],
  ["reverse", "Quản lý tùy chọn kéo ngược"],
  ["stageRules", "Tùy chọn nâng cao"],
  ["removeStep", "Xóa giai đoạn"],
  ["before", "Thêm 1 giai đoạn bên trái"],
  ["after", "Thêm 1 giai đoạn bên phải"],
  ["hook", "Quản lý webhooks"],
];
export const jobMenu: Action[] = [
  ["newtab", "Xem trong tab mới"],
  ["clipboard", "Sao chép đường dẫn"],
  ["edit", "Chỉnh sửa thông tin chung"],
  ["duplicate", "Nhân bản"],
  ["assign", "Giao lại cho người khác"],
  ["due", "Chỉnh sửa thời hạn"],
  ["values", "Chỉnh sửa dữ liệu tùy chỉnh"],
  ["watch", "Thêm nhiều người theo dõi"],
  ["next", "Chuyển sang giai đoạn kế tiếp"],
  ["back", "Chuyển về giai đoạn trước"],
  ["print", "In", [["printJob", "In nhiệm vụ"]]],
  [
    "forward",
    "Chuyển tiếp",
    [
      ["send", "Chuyển tiếp đến quy trình khác"],
      ["sent", "Lịch sử chuyển tiếp"],
    ],
  ],
  ["hookLog", "Lịch sử webhook"],
  ["archive", "Lưu trữ"],
  ["fail", "Đánh dấu thất bại"],
  ["delete", "Xóa"],
];
export function Menu({
  label,
  children,
  items,
  onPick,
  cls = "",
}: {
  label: string;
  children?: ReactNode;
  items: Action[];
  onPick: (id: string) => void;
  cls?: string;
}) {
  const parent = useRef<HTMLDivElement>(null);
  const [pos, show] = useState<{ x: number; y: number } | null>(null),
    [sub, more] = useState<Action | null>(null);
  const close = () => {
    show(null);
    more(null);
  };
  useEffect(() => {
    if (!pos) return;
    const outside = (e: Event) => {
      if (!parent.current?.contains(e.target as Node)) close();
    };
    const keyboard = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        parent.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keyboard);
    window.addEventListener("resize", close);
    document.addEventListener("scroll", outside, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keyboard);
      window.removeEventListener("resize", close);
      document.removeEventListener("scroll", outside, true);
    };
  }, [pos]);
  const small = pos && innerWidth < 640;
  function render(a: Action, child = false) {
    const [id, title, nested] = a;
    return (
      <button
        type="button"
        key={id}
        className={
          ["delete", "fail", "removeFlow", "closeFlow", "removeStep"].includes(
            id,
          )
            ? "danger"
            : sub === a
              ? "chosen"
              : ""
        }
        onMouseEnter={() => {
          if (!child && !small) more(nested ? a : null);
        }}
        onClick={() => {
          if (nested) {
            more(a);
            return;
          }
          close();
          onPick(id);
        }}
      >
        {title}
        {nested && <ChevronRight size={15} />}
      </button>
    );
  }
  return (
    <div ref={parent} className="bp-menu">
      <button
        type="button"
        className={cls}
        title={label}
        aria-label={label}
        aria-expanded={!!pos}
        onClick={(e) => {
          if (pos) {
            close();
            return;
          }
          const r = e.currentTarget.getBoundingClientRect();
          show({
            x: Math.max(8, Math.min(innerWidth - 274, r.right - 266)),
            y: Math.max(
              8,
              Math.min(
                r.bottom + 4,
                innerHeight - Math.min(466, items.length * 42 + 24),
              ),
            ),
          });
        }}
      >
        {children || <Ellipsis size={19} />}
      </button>
      {pos && (
        <div
          className="bp-pop"
          style={{
            left: pos.x,
            top: pos.y,
            maxHeight: innerHeight - pos.y - 8,
          }}
        >
          {!(small && sub) && items.map((i) => render(i))}
          {sub && (
            <div
              className={small ? "" : "bp-fly"}
              style={
                small
                  ? {}
                  : {
                      top: Math.min(pos.y, Math.max(8, innerHeight - 516)),
                      left: pos.x > 330 ? pos.x - 316 : pos.x + 266,
                    }
              }
            >
              {small && (
                <button type="button" onClick={() => more(null)}>
                  <ChevronLeft size={16} />
                  {sub[1]}
                </button>
              )}
              {sub[2]?.map((i) => render(i, true))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
export const time = (n: number) =>
  n
    ? new Date(n).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        dateStyle: "short",
        timeStyle: "short",
      })
    : "—";
export const iso = (n: number) =>
  new Date(n + 7 * 3600000).toISOString().slice(0, 16);
export const remaining = (n: number, now: number) => {
  if (!n) return "—";
  const m = Math.ceil(Math.abs(n - now) / 60000);
  return (
    (n < now ? "Quá hạn " : "Còn ") +
    (m >= 1440
      ? Math.floor(m / 1440) + " ngày"
      : m >= 60
        ? Math.floor(m / 60) + " giờ"
        : m + " phút")
  );
};
export function Face({ id }: { id: number }) {
  return (
    <span
      title={display(id)}
      className="bp-face"
      style={{
        background: ["#174b97", "#b45c45", "#007e81", "#805dc5", "#127bb3"][
          id % 5
        ],
      }}
    >
      {display(id)
        .split(" ")
        .map((x) => x[0])
        .join("")}
    </span>
  );
}
export function Person({
  value,
  set,
  ids = people.map((_, i) => i),
  all = false,
}: {
  value: number;
  set: (i: number) => void;
  ids?: number[];
  all?: boolean;
}) {
  return (
    <select value={value} onChange={(e) => set(Number(e.target.value))}>
      <option value={-1}>{all ? "Tất cả" : "Chọn người nhận"}</option>
      {ids.map((i) => (
        <option key={i} value={i}>
          {display(i)}
        </option>
      ))}
    </select>
  );
}
export function Frame({
  title,
  children,
  onSave,
  submit = "Cập nhật",
  extra,
  large = false,
}: {
  title: string;
  children: ReactNode;
  onSave?: () => void;
  submit?: string;
  extra?: ReactNode;
  large?: boolean;
}) {
  const { close, error, busy } = useDesk(),
    el = useRef<HTMLDialogElement>(null);
  const [dirty, mark] = useState(false),
    [confirm, ask] = useState(false);
  function leave() {
    if (!busy) {
      if (dirty) ask(true);
      else close();
    }
  }
  useEffect(() => {
    const d = el.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className={"bp-dialog" + (large ? " wide" : "")}
      ref={el}
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      aria-label={title}
    >
      <form
        onChange={() => mark(true)}
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && !confirm) onSave?.();
        }}
      >
        <header>
          <h2>{title}</h2>
          <button type="button" aria-label="Đóng" onClick={leave}>
            <X size={18} />
          </button>
        </header>
        <section>{children}</section>
        {error && (
          <p role="alert" className="bp-err">
            {error}
          </p>
        )}
        <footer>
          {confirm ? (
            <>
              <strong>Bỏ thay đổi chưa lưu?</strong>
              <button type="button" onClick={() => ask(false)}>
                Tiếp tục sửa
              </button>
              <button type="button" className="danger" onClick={close}>
                Bỏ thay đổi
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={leave}>
                {onSave ? "Bỏ qua" : "Đóng"}
              </button>
              {extra}
              {onSave && (
                <button type="submit" className="primary" disabled={busy}>
                  {submit}
                </button>
              )}
            </>
          )}
        </footer>
      </form>
    </dialog>
  );
}
