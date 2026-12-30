import { PersonImage } from "../../../shared/ui/PersonImage";
import { photoOf } from "../logic/personal";
import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import { type Book, dateVN } from "../logic/model";
import { type Directory, type Org } from "../logic/people-data";
import { type Row, type Change, type dueNotices } from "../logic/directory";
import { Drawer } from "../Forms";
export const panels = [
  "Tổng quan",
  "Hợp đồng & Phụ lục",
  "Quá trình công tác",
  "Đồng phục & Bảo hộ",
  "Giấy tờ & Phúc lợi",
  "Tài sản & Bàn giao",
  "Đào tạo & Chứng chỉ",
  "Công việc & KPI",
  "Lịch sử",
  "Dữ liệu & vòng đời",
];
export type Action =
  | "edit"
  | "order"
  | "contract"
  | "gear"
  | "course"
  | "stage"
  | "quit"
  | "return"
  | "receive";
export type Edit = {
  id: string;
  action: Action;
  index?: number;
  to?: Org;
  kind?: string;
};
export type Patch = Record<string, string>;
export type Desk = {
  book: Book;
  rows: Row[];
  today: string;
  d: Directory;
  params: URLSearchParams;
  role: string;
  editor: boolean;
  demo: boolean;
  linked: Set<string>;
  payroll?: Map<string, boolean>;
  alerts: ReturnType<typeof dueNotices>;
  go: (p: Patch) => void;
  open: (id: string, tab?: number) => void;
  edit: (e: Edit) => void;
  save: (id: string, c: Change) => Promise<boolean>;
  link: (s: string) => string;
  message: (s: string) => void;
  error: string;
};
export const Context = createContext<Desk | null>(null);
export function useDesk() {
  const desk = useContext(Context);
  if (!desk) throw Error("Thiếu không gian nhân sự");
  return desk;
}
export const dt = (day?: string) => (day ? dateVN(day) : "—");
export const initials = (s: string) =>
  s
    .split(" ")
    .slice(-2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
export function Identity({ p, panel = 0 }: { p: Row; panel?: number }) {
  const { open } = useDesk();
  return (
    <button
      className="pp-user"
      onClick={(event) => {
        event.stopPropagation();
        open(p.id, panel);
      }}
      title={p.name + " · " + p.title + " · " + p.department + " · " + p.branch}
    >
      <span className={"pp-avatar " + p.org}>
        <PersonImage token={photoOf(p, "avatar")?.file.key}>
          {initials(p.name)}
        </PersonImage>
      </span>
      {p.name}
    </button>
  );
}
export function Status({ p }: { p: Row }) {
  return (
    <span
      className={
        "pp-badge " + (p.active ? "good" : p.left ? "inactive" : "warn")
      }
    >
      {p.status}
    </span>
  );
}
export function Empty({
  children = "Không có hồ sơ phù hợp. Thử thay đổi bộ lọc.",
}: {
  children?: ReactNode;
}) {
  return <p className="pp-empty">{children}</p>;
}
export function Popup({
  title,
  close,
  children,
  submit,
  saving = false,
  label = "Lưu thay đổi",
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  submit: (data: FormData) => void;
  saving?: boolean;
  label?: string;
}) {
  const { error } = useDesk(),
    [dirty, mark] = useState(false),
    [issue, fail] = useState("");
  const ref = useRef<HTMLFormElement>(null);
  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    fail("");
    try {
      submit(new FormData(e.currentTarget));
    } catch {
      fail("Kiểm tra các trường bắt buộc và định dạng dữ liệu.");
    }
  }
  return (
    <Drawer title={title} close={() => { if (!saving) close(); }} dirty={!saving && dirty} error={issue || error}>
      <form ref={ref} data-edited={dirty} onChange={() => mark(true)} onSubmit={send}>
        <div className="ts-body pp-fields" inert={saving} aria-busy={saving}>{children}</div>
        <div className="ts-actions">
          <button
            className="ts-btn"
            type="button"
            disabled={saving}
            onClick={() => ref.current?.closest("dialog")?.requestClose()}
          >
            Hủy
          </button>
          {saving && <span role="status">Đang lưu hồ sơ…</span>}
          <button className="ts-btn ts-main" disabled={saving}>{label}</button>
        </div>
      </form>
    </Drawer>
  );
}
export function Field({
  name,
  label,
  value = "",
  type = "text",
  options,
  optional = false,
  min,
  max,
}: {
  name: string;
  label: string;
  value?: string | number;
  type?: string;
  options?: readonly string[] | Record<string, string>;
  optional?: boolean;
  min?: number;
  max?: number;
}) {
  return (
    <label>
      {label}
      {options ? (
        <select name={name} defaultValue={value} required={!optional}>
          {Object.entries(options).map(([k, v]) => (
            <option value={Array.isArray(options) ? v : k} key={k}>
              {v || "Không có"}
            </option>
          ))}
        </select>
      ) : (
        <input
          required={!optional}
          type={type}
          name={name}
          defaultValue={value}
          maxLength={100}
          min={min}
          max={max}
        />
      )}
    </label>
  );
}
export const read = (data: FormData, key: string) =>
  String(data.get(key) ?? "").trim();
export function Audit({ id }: { id?: string }) {
  const { d, role, save, book } = useDesk(),
    [q, set] = useState("");
  const events = d.events.filter(
    (e) =>
      (role === "hr" || e.id === role) &&
      (!id || e.id === id) &&
      [e.action, e.id, e.details]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <div className="pp-box">
      <div className="pp-bar">
        <h3>Nhật ký thay đổi</h3>
        {role === "hr" && !id && d.undoUpdate?.revision === book.rev && (
          <details className="pq-hint">
            <summary>
              Hoàn tác cập nhật Excel · {d.undoUpdate.rows.length} hồ sơ
            </summary>
            <p>
              Khôi phục liên hệ, ứng tuyển, ngày sinh và trường thêm về trước
              lần cập nhật gần nhất. Có hiệu lực đến lần ghi kế tiếp.
            </p>
            <button
              className="ts-btn"
              onClick={() =>
                void save("", { kind: "undoUpdate", revision: book.rev })
              }
            >
              Xác nhận khôi phục
            </button>
          </details>
        )}
        <input
          type="search"
          aria-label="Lọc nhật ký"
          placeholder="Mã, nội dung thay đổi…"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      </div>
      {events.map((e, i) => (
        <div className="pp-line" key={i}>
          <span>
            <b>{e.action}</b> {e.id}
            <small>{e.details}</small>
          </span>
          <small>
            {e.actor} ·{" "}
            {new Date(e.at).toLocaleString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
            })}
          </small>
        </div>
      ))}
      {!events.length && <Empty>Chưa có thay đổi phù hợp.</Empty>}
    </div>
  );
}
