import { keepInside, SavedFilters } from "./record/SavedFilters";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  X,
  Filter,
  TableProperties,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Search,
  Download,
  Plus,
} from "lucide-react";
import { useSales } from "./useSales";
import { type Row } from "../../lib/crm/sales-model";
import { csv, vi } from "../../lib/crm/sales-calc";
import { searchKey } from "../../lib/crm/customer-demo";
import { titles } from "../../lib/group/model";
import { DataTable } from "./DataTable";
import { RecordLink } from "./RecordLink";
import { SalesMetrics } from "./SalesMetrics";
import { Mark } from "./Mark";
import {
  ChartColumn,
  Clock3,
  CheckCircle2,
  CircleDollarSign,
} from "lucide-react";
export function read(f: FormData, k: string) {
  return String(f.get(k) ?? "").trim();
}
export type Option = string | readonly [string, string];
export function Field({
  name,
  label,
  value = "",
  options,
  type = "text",
  required = false,
  min,
  max,
  step = "any",
  hint,
  disabled = false,
}: {
  name: string;
  label: string;
  value?: number | string;
  options?: readonly Option[];
  type?: string;
  required?: boolean;
  min?: number;
  max?: number;
  step?: number | string;
  hint?: string;
  disabled?: boolean;
}) {
  const base = { name, required, defaultValue: value, disabled };
  return (
    <label>
      {label}
      {required ? " *" : ""}
      {options ? (
        <select {...base}>
          <option value="">Chọn {label.toLowerCase()}</option>
          {options.map((o) => {
            const [v, l] = typeof o === "string" ? [o, o] : o;
            return (
              <option key={v} value={v}>
                {l}
              </option>
            );
          })}
        </select>
      ) : type === "textarea" ? (
        <textarea {...base} rows={3} />
      ) : (
        <input
          {...base}
          type={type}
          min={min ?? (type === "number" ? 0 : undefined)}
          max={max}
          step={step}
        />
      )}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function options(rows: Row[]): Option[] {
  return rows
    .filter((x) => x.active)
    .map((x) => [
      x.id,
      x.id + " · " + x.name + (x.color ? " · " + x.color : ""),
    ]);
}
// Where the list was before a record took over the page.
let listScroll = 0;
// Switching operations in one drawer starts a fresh editing session.
// Storage events alone must never reset the open form's revision.
export function Dialog(
  props: Parameters<typeof DialogContent>[0] & { summary?: ReactNode },
) {
  const { params } = useSales();
  const key = JSON.stringify([
    params.view,
    params.op,
    params.edit,
    !!props.onSave,
  ]);
  return props.side && params.full ? (
    <RecordPage {...props} />
  ) : (
    <DialogContent key={key} {...props} />
  );
}
// The drawer and the full page show the same children; only the frame differs.
function RecordPage({
  title,
  children,
  bar,
  tools,
  summary,
}: Parameters<typeof Dialog>[0]) {
  const m = useSales();
  return (
    <section className="sx sx-record" aria-label={title}>
      <header className="panel">
        <button
          type="button"
          onClick={() => {
            m.set({ full: "", view: "", section: "", op: "" });
            requestAnimationFrame(() => window.scrollTo(0, listScroll));
          }}
        >
          <ChevronLeft size={16} />
          Về danh sách
        </button>
        <h2>{title}</h2>
        <div className="sx-line">{bar}</div>
      </header>
      <div className="sx-record-cols">
        <aside className="panel sx-stack">
          {tools}
          {summary}
        </aside>
        <div className="panel sx-body">{children}</div>
      </div>
    </section>
  );
}
// A form inside another form never gets its submit event, so a dialog opened
// from within a dialog is placed beside it instead.
const InDialog = createContext(false);
function DialogContent({
  title,
  children,
  onSave,
  save = "Lưu",
  onClose,
  wide = false,
  side = false,
  bar,
  tools,
  touched = false,
}: {
  title: string;
  children: ReactNode;
  // The form opens with something in it that is not saved yet.
  touched?: boolean;
  onSave?: (f: FormData) => void;
  save?: string;
  onClose?: () => void;
  wide?: boolean;
  side?: boolean;
  bar?: ReactNode;
  tools?: ReactNode;
}) {
  const m = useSales(),
    nested = useContext(InDialog),
    [opened] = useState(m.revision),
    ref = useRef<HTMLDialogElement>(null),
    [dirty, mark] = useState(touched),
    [exit, ask] = useState(false);
  const close = onClose ?? m.close;
  function leave() {
    if (dirty && onSave) ask(true);
    else close();
  }
  useEffect(() => {
    const node = ref.current!,
      last = document.activeElement;
    node.showModal();
    return () => {
      node.close();
      if (last instanceof HTMLElement && last.isConnected) last.focus();
    };
  }, []);
  // React passes events of a nested dialog on to the one that opened it.
  const mine = (e: { target: EventTarget }) =>
    e.target instanceof Node && !!ref.current?.contains(e.target);
  function submit(e: FormEvent<HTMLFormElement>) {
    if (!mine(e)) return;
    e.preventDefault();
    if (!onSave || exit) return;
    if (opened !== m.revision) {
      m.warn(
        "Một thẻ khác đã sửa dữ liệu. Đóng và mở lại hồ sơ trước khi lưu.",
      );
      return;
    }
    try {
      onSave(new FormData(e.currentTarget));
    } catch (error) {
      m.warn(
        error instanceof Error && error.name !== "ZodError"
          ? error.message
          : "Dữ liệu không hợp lệ. Kiểm tra các trường đã nhập.",
      );
    }
  }
  const node = (
    <dialog
      className={
        "panel sx-dialog sx " + (wide ? "wide " : "") + (side ? "side" : "")
      }
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        if (!mine(e)) return;
        e.preventDefault();
        if (exit) ask(false);
        else leave();
      }}
    >
      <form
        method="dialog"
        onSubmit={submit}
        onChange={(e) => {
          if (!mine(e)) return;
          mark(true);
          // The complaint was about the values before this change.
          if (m.error) m.warn("");
        }}
        onClick={(e) => {
          if (
            onSave &&
            mine(e) &&
            e.target instanceof Element &&
            e.target.closest(".sx-body button")
          )
            mark(true);
        }}
      >
        <header>
          <h2>{title}</h2>
          {side && !onSave && (
            <button
              type="button"
              className="sx-open"
              onClick={() => {
                listScroll = window.scrollY;
                m.set({ full: "1" });
                requestAnimationFrame(() => window.scrollTo(0, 0));
              }}
            >
              Mở trang đầy đủ
            </button>
          )}
          <button type="button" aria-label="Đóng" onClick={leave}>
            <X size={18} />
          </button>
        </header>
        <div className="sx-body">
          <InDialog value={true}>
            {tools}
            {children}
          </InDialog>
        </div>
        {m.error && (
          <p role="alert" className="red sx-error">
            {m.error}
          </p>
        )}
        <div className="sx-actions">
          {exit ? (
            <>
              <b>Bỏ các thay đổi chưa lưu?</b>
              <button type="button" onClick={() => ask(false)}>
                Tiếp tục sửa
              </button>
              <button type="button" onClick={close}>
                Bỏ thay đổi
              </button>
            </>
          ) : (
            <>
              <InDialog value={true}>{bar}</InDialog>
              <button type="button" onClick={leave}>
                Đóng
              </button>
              {onSave && (
                <button className="customer-button primary" type="submit">
                  {save}
                </button>
              )}
            </>
          )}
        </div>
      </form>
    </dialog>
  );
  return nested
    ? createPortal(node, document.querySelector(".shell") ?? document.body)
    : node;
}
export function Tabs({
  names,
  param = "tab",
  counts = {},
  fresh = [],
}: {
  names: readonly string[];
  param?: string;
  counts?: Record<string, number>;
  // Tabs that hold another list: filters of this one would not fit there.
  fresh?: string[];
}) {
  const m = useSales(),
    current = m.params[param] || names[0];
  return (
    <div className="sx-tabs">
      {names.map((n) => (
        <button
          type="button"
          key={n}
          aria-pressed={current === n}
          onClick={() =>
            fresh.includes(n) !== fresh.includes(current)
              ? m.set({ [param]: n }, false, true)
              : m.set(
                  // Only list tabs restart the list; record tabs keep its place.
                  ["tab", "mode"].includes(param)
                    ? { [param]: n, page: "", metric: "" }
                    : { [param]: n },
                )
          }
        >
          {n}
          {counts[n] !== undefined && (
            <span className="count">{counts[n]}</span>
          )}
        </button>
      ))}
    </div>
  );
}
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl>
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v || v === 0 ? v : "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Timeline({ id }: { id: string }) {
  const m = useSales(),
    entries = m.historyFor(id);
  return (
    <section>
      <h3>Lịch sử</h3>
      {!entries.length && <p>Chưa có thay đổi kể từ lúc tạo.</p>}
      {entries.map((e, i) => (
        <div key={i} className="sx-event">
          <b>
            {titles[e.role]} · {eventNames[e.action] || e.action}
          </b>
          <small>
            {new Date(e.at).toLocaleString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
            })}{" "}
            {e.reason}
          </small>
          {changed(e.before, e.after).map((line) => (
            <small key={line}>{line}</small>
          ))}
        </div>
      ))}
    </section>
  );
}
const fieldNames: Record<string, string> = {
  name: "Tên",
  rep: "Phụ trách",
  status: "Trạng thái",
  date: "Ngày",
  active: "Theo dõi",
  group: "Nhóm",
  city: "Tỉnh/thành",
  source: "Nguồn",
  address: "Địa chỉ",
  phone: "Điện thoại",
  email: "Email",
  taxId: "Mã số thuế",
  credit: "Hạn mức nợ",
  days: "Số ngày nợ",
  note: "Ghi chú",
  step: "Bước",
  amount: "Giá trị",
  discount: "Chiết khấu",
  lines: "Dòng hàng",
  payments: "Khoản thu",
  creditTier: "Ngưỡng duyệt công nợ",
  release: "Duyệt xuất kho",
  claims: "Khoản Sale báo thu",
  shipments: "Phiếu giao",
  recognition: "Ghi doanh số",
  reason: "Lý do",
  tags: "Thẻ",
  followers: "Người theo dõi",
  due: "Hạn thu",
  warehouse: "Kho",
  receiver: "Người nhận",
  customer: "Khách hàng",
  deal: "Cơ hội",
  quote: "Báo giá",
  order: "Đơn hàng",
  creator: "Người lập",
  sender: "Người trình",
  main: "Liên hệ chính",
  job: "Chức vụ",
  channel: "Kênh ưu tiên",
  birthday: "Sinh nhật",
  contact: "Liên hệ",
  entered: "Ngày vào bước",
  next: "Hẹn tiếp theo",
  verification: "Xác minh",
  proposal: "Đề xuất",
  stockCheck: "Đã kiểm tồn",
  feedback: "Phản hồi",
  rival: "Đối thủ",
  priority: "Ưu tiên",
  repeat: "Lặp lại",
  time: "Giờ",
  end: "Giờ kết thúc",
  result: "Kết quả",
  points: "Nội dung trao đổi",
  from: "Từ ngày",
  until: "Hiệu lực đến",
  eta: "Ngày dự kiến",
  recorded: "Ngày ghi doanh số",
  reservation: "Hạn giữ hàng",
  requested: "Người đề nghị",
  sku: "Mã hàng",
  qty: "Số lượng",
  version: "Phiên bản",
  sent: "Ngày gửi",
  response: "Ngày phản hồi",
  approval: "Cần duyệt bởi",
  approved: "Đã duyệt bởi",
  schedule: "Lịch thu",
  returns: "Hàng trả",
  refunds: "Tiền hoàn",
  restock: "Nhập lại kho",
  mergedInto: "Đã gộp vào",
  pinned: "Đã ghim",
  docType: "Loại tài liệu",
  docVersion: "Bản tài liệu",
  link: "Liên kết",
  duration: "Thời lượng (phút)",
  location: "Địa điểm",
  attendees: "Người tham gia",
  progress: "Tiến độ (%)",
  allDay: "Cả ngày",
  parent: "Trực thuộc",
  unit: "Đơn vị",
  brand: "Thương hiệu",
  origin: "Xuất xứ",
  color: "Màu",
  spec: "Quy cách",
  nature: "Tính chất",
  convert: "Đơn vị quy đổi",
  ratio: "Tỷ lệ quy đổi",
  length: "Dài",
  width: "Rộng",
  height: "Cao",
  radius: "Bán kính",
  weight: "Khối lượng",
  density: "Tỷ trọng",
  mode: "Cách tính lượng",
  minimum: "Mức tối thiểu",
  prices: "Bảng giá",
  tax: "Thuế (%)",
  minStock: "Tồn tối thiểu",
  warranty: "Bảo hành (tháng)",
  terms: "Điều khoản",
  keywords: "Từ khóa",
  description: "Mô tả",
  parts: "Thành phần",
  threshold: "Ngưỡng áp dụng",
  minQty: "Số lượng tối thiểu",
  odds: "Tỷ lệ thắng từng bước",
  deadlines: "Hạn từng bước",
  goals: "Mục tiêu tháng",
  repGoals: "Mục tiêu nhân viên",
  items: "Dòng hàng",
  shipment: "Phiếu giao",
  team: "Bộ phận nhận",
  approver: "Người duyệt",
  handled: "Ngày xử lý",
  invoiceNo: "Số hóa đơn",
  invoiceDate: "Ngày hóa đơn",
  adjust: "Cần điều chỉnh hóa đơn",
  respond: "Hạn phản hồi",
  score: "Đánh giá",
  zalo: "Zalo",
  external: "Mã bên ngoài",
  shortName: "Tên viết tắt",
  industry: "Ngành nghề",
  legal: "Loại hình",
  scale: "Quy mô doanh thu",
  shipping: "Địa chỉ giao hàng",
  site: "Công trình",
  project: "Các bên và thời hạn",
  consents: "Sự đồng ý",
  erase: "Yêu cầu xóa dữ liệu",
  dealer: "Hồ sơ đại lý",
  cargo: "Hàng trong lô",
  etas: "Lần đổi ngày về",
  rank: "Hạng",
  keep: "Hàng giữ hạng",
  intake: "Quy tắc nhận khách",
  tiers: "Quy tắc hạng",
  target: "Hồ sơ liên quan",
  org: "Tổ chức",
};
const roleName = (v: string) => titles[v as keyof typeof titles] ?? v;
function changed(before: string, after: string) {
  const a = JSON.parse(before) as Record<string, unknown> | null,
    b = JSON.parse(after) as Record<string, unknown>;
  if (!a) return ["Tạo hồ sơ"];
  const show = (v: unknown) =>
    v === undefined || v === ""
      ? "—"
      : Array.isArray(v)
        ? v.every((x) => typeof x === "string")
          ? v.map(roleName).join(", ") || "—"
          : v.length + " mục"
        : typeof v === "boolean"
          ? v
            ? "Có"
            : "Không"
          : v && typeof v === "object"
            ? Object.keys(v).length + " mục"
            : typeof v === "number"
              ? v.toLocaleString("vi-VN")
              : /^\d{4}-\d\d-\d\d$/.test(String(v))
                ? vi(String(v))
                : roleName(String(v)).slice(0, 80);
  return (
    [...new Set([...Object.keys(a), ...Object.keys(b)])]
      // Fields without a name are internal bookkeeping.
      .filter(
        (k) =>
          // A field left empty in the form is not a change.
          fieldNames[k] &&
          JSON.stringify(a[k] || "") !== JSON.stringify(b[k] || ""),
      )
      .map((k) => fieldNames[k] + ": " + show(a[k]) + " → " + show(b[k]))
  );
}
const eventNames: Record<string, string> = {
  handoff: "Bàn giao",
  mark: "Gắn thẻ / theo dõi",
  merge: "Gộp khách",
  approveCredit: "Duyệt ngoại lệ công nợ",
  save: "Lưu hồ sơ",
  assign: "Phân công",
  submit: "Trình duyệt",
  approve: "Duyệt",
  reject: "Trả lại",
  agree: "Đồng ý",
  decline: "Từ chối",
  send: "Đánh dấu gửi",
  confirm: "Xác nhận đơn",
  dispatch: "Bắt đầu giao",
  askRelease: "Đề nghị xuất kho",
  release: "Duyệt xuất kho",
  holdRelease: "Trả lại đề nghị xuất kho",
  ship: "Giao hàng",
  receive: "Thu tiền",
  clearReceipt: "Xác nhận khoản thu",
  returnReceipt: "Trả lại khoản thu",
  void: "Hủy khoản thu",
  record: "Ghi doanh số",
  request: "Đề nghị ghi",
  move: "Chuyển bước",
  reschedule: "Dời lịch",
  version: "Lập phiên bản",
  toggle: "Đổi tình trạng",
  cancel: "Hủy",
  finish: "Hoàn thành",
  return: "Trả lại",
  plan: "Lịch thu",
  lose: "Đóng thua",
  reopen: "Mở lại",
  pin: "Ghim / bỏ ghim",
  restock: "Nhận hàng trả",
  accept: "Tiếp nhận",
  number: "Ghi số hóa đơn",
  prepare: "Chuẩn bị hàng",
  issue: "Xuất kho",
  advance: "Chuyển trạng thái",
  convert: "Chuyển thành khách",
  link: "Gắn hồ sơ",
  consent: "Ghi nhận sự đồng ý",
  followup: "Tạo việc theo biểu mẫu",
  enroll: "Cập nhật hồ sơ đại lý",
  keep: "Đánh dấu hàng giữ hạng",
  erase: "Yêu cầu xóa dữ liệu",
  forget: "Xóa dữ liệu cá nhân",
  replay: "Xử lý lại",
  extend: "Gia hạn theo dõi",
  settle: "Quyết định bên theo dõi",
};
export function download(name: string, data: string[][]) {
  const a = document.createElement("a"),
    url = URL.createObjectURL(
      new Blob([csv(data)], { type: "text/csv;charset=utf-8" }),
    );
  a.href = url;
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export type Column = [
  string,
  (row: Row) => string | number,
  ((row: Row) => string)?,
];
export type KPI = [string, number | string, (r: Row) => boolean, string?];
export function Metrics({ items }: { items: KPI[] }) {
  const m = useSales();
  return (
    <SalesMetrics
      label="Lọc theo chỉ số"
      items={items.map(([title, value, , info], i) => ({
        title,
        value,
        info,
        icon: [ChartColumn, Clock3, CheckCircle2, CircleDollarSign][i],
        pressed: m.params.metric === String(i),
        select: () =>
          m.set({
            metric: m.params.metric === String(i) ? "" : String(i),
            page: "",
          }),
      }))}
    />
  );
}
export function NewButton({ label }: { label: string }) {
  const m = useSales();
  return (
    <button
      className="customer-button primary"
      onClick={() => m.set({ view: "new", op: "", from: "", copy: "" })}
    >
      <Plus size={17} />
      {label}
    </button>
  );
}
const pageSizes = [20, 50, 100];
// Trên điện thoại các ô chọn nằm sau một nút để danh sách lên đầu màn hình;
// màn hình rộng không thấy nút này và giữ nguyên hàng lọc.
export function Fold({
  label,
  note,
  active = 0,
  children,
}: {
  label: string;
  note?: string;
  active?: number;
  children: ReactNode;
}) {
  const [open, set] = useState(false);
  return (
    <>
      <button
        type="button"
        className={"sx-fold-toggle" + (note ? " sx-fold-wide" : "")}
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        {note && (
          <span>
            <b>{label}</b>
            <small>{note}</small>
          </span>
        )}
        <Filter size={16} aria-hidden="true" />
        {note ? "Lọc" : label}
        {active > 0 && <span className="count">{active}</span>}
      </button>
      <div className={"sx-fold" + (open ? " sx-fold-open" : "")}>
        {children}
      </div>
    </>
  );
}
export function Grid({
  title,
  rows,
  cols,
  filters = [],
  metrics,
  tools,
  card,
  bulk,
  open,
  showCSV = true,
  before,
  hideMetrics = false,
  body,
  whole,
  arrange,
}: {
  title: string;
  rows: Row[];
  cols: Column[];
  filters?: Column[];
  metrics?: KPI[];
  tools?: ReactNode;
  card?: (r: Row) => ReactNode;
  bulk?: (rows: Row[]) => ReactNode;
  open?: (r: Row) => void;
  showCSV?: boolean;
  before?: ReactNode;
  hideMetrics?: boolean;
  body?: (rows: Row[]) => ReactNode;
  // Shows every matching row at once, without pages.
  whole?: (rows: Row[]) => ReactNode;
  // Display order of the columns. Saved links keep using their position in cols.
  arrange?: number[];
}) {
  const m = useSales(),
    p = m.params;
  const [selected, select] = useState<string[]>([]);
  const hidden = (p.hide || "").split(",").filter(Boolean);
  const order = arrange ?? cols.map((_, i) => i);
  const columns = order
    .filter((i) => !i || !hidden.includes(String(i)))
    .map((i) => cols[i]);
  const metric = metrics?.[Number(p.metric)];
  const keyword = searchKey(p.q || "");
  const found = rows.filter(
    (r) =>
      (!metric || metric[2](r)) &&
      filters.every(([, f], i) => !p["f" + i] || String(f(r)) === p["f" + i]) &&
      (!keyword ||
        searchKey(
          [
            r.id,
            r.name,
            r.keywords,
            r.phone,
            r.email,
            ...cols.map(([, f]) => f(r)),
          ].join(" "),
        ).includes(keyword)),
  );
  const sort = cols[Number(p.sort)];
  if (sort)
    found.sort(
      (a, b) =>
        String(sort[1](a)).localeCompare(String(sort[1](b)), "vi", {
          numeric: true,
        }) * (p.desc ? -1 : 1),
    );
  const size = pageSizes.find((n) => String(n) === p.size) ?? pageSizes[0];
  const pages = Math.max(1, Math.ceil(found.length / size)),
    page = Math.min(pages, Math.max(1, Math.floor(Number(p.page) || 1)));
  const slice = found.slice(size * (page - 1), page * size);
  const values = (r: Row) =>
    columns.map(([, f, render]) => (render ? render(r) : String(f(r))));
  const chosen = found.filter((r) => selected.includes(r.id));
  const show =
    open ?? ((r: Row) => m.set({ view: r.id, section: "", op: "", edit: "" }));
  const reset = () => {
    select([]);
    m.set(
      { tab: p.tab || "", mode: p.mode || "", size: p.size || "" },
      true,
      true,
    );
  };
  return (
    <div className="sx-list" hidden={!!(p.full && m.db[p.view])}>
      {!hideMetrics && metrics && <Metrics items={metrics} />}
      {before}
      <section className="sx panel sx-grid">
        <div className="section-title">
          <h2>
            <Mark of={title} />
            {title} <span className="count">{found.length} kết quả</span>
          </h2>
          <div className="sx-line">{tools}</div>
        </div>
        <div className="sx-line">
          <label className="finder">
            <Search size={16} />
            <input
              aria-label="Tìm trong danh sách"
              type="search"
              placeholder="Tìm mã, tên, từ khóa…"
              value={p.q ?? ""}
              onChange={(e) => m.set({ q: e.target.value, page: "" }, true)}
            />
          </label>
          <Fold
            label="Lọc"
            active={filters.filter((_, i) => p["f" + i]).length}
          >
            {filters.map(([label, f], i) => (
              <select
                key={label}
                aria-label={label}
                value={p["f" + i] ?? ""}
                onChange={(e) => m.set({ ["f" + i]: e.target.value, page: "" })}
              >
                <option value="">{label}</option>
                {Array.from(new Set(rows.map(f)))
                  .filter(Boolean)
                  .map((x) => (
                    <option key={x}>{x}</option>
                  ))}
              </select>
            ))}
            <details onToggle={keepInside}>
              <summary>
                <TableProperties size={16} /> Cột
              </summary>
              <div className="sx-pop panel">
                {order.map((i) => (
                  <label key={i}>
                    <input
                      type="checkbox"
                      disabled={!i}
                      checked={!hidden.includes(String(i))}
                      onChange={(e) =>
                        m.set({
                          hide: (e.target.checked
                            ? hidden.filter((x) => x !== String(i))
                            : [...hidden, String(i)]
                          ).join(","),
                        })
                      }
                    />
                    {cols[i][0]}
                  </label>
                ))}
              </div>
            </details>
            <button onClick={() => m.set({ layout: p.layout ? "" : "cards" })}>
              <Filter size={15} />
              {p.layout ? "Bảng" : card ? "Thẻ ảnh" : "Thẻ"}
            </button>
            {showCSV && (
              <button
                onClick={() =>
                  download(title, [
                    columns.map((c) => c[0]),
                    ...found.map(values),
                  ])
                }
              >
                <Download size={15} />
                CSV
              </button>
            )}
            {["crm-customers", "crm-deals"].includes(m.slug) && (
              <SavedFilters />
            )}
            <button onClick={reset}>
              <RotateCcw size={15} />
              Bỏ lọc
            </button>
          </Fold>
        </div>
        {chosen.length > 0 && bulk && (
          <div className="sx-line">
            <b>Đã chọn {chosen.length}</b>
            {bulk(chosen)}
            <button onClick={() => select([])}>Bỏ chọn</button>
          </div>
        )}
        {whole ? (
          whole(found)
        ) : body ? (
          body(slice)
        ) : p.layout ? (
          <div className="sx-cards">
            {slice.map((r) => (
              <button key={r.id} onClick={() => show(r)}>
                {card?.(r)}
                <b>{r.name}</b>
                {values(r).map((v, i) => (
                  <small key={i}>
                    {columns[i][0]} · {v}
                  </small>
                ))}
              </button>
            ))}
          </div>
        ) : (
          <DataTable
            data={{
              heading: title,
              headers: columns.map((c) => c[0]),
              rows: slice.map((r) => ({ cells: values(r), more: "" })),
            }}
            compact
            controls={{
              ids: slice.map((r) => r.id),
              linkedCell: (i, j) =>
                columns[j][0] === "Khách hàng" && m.db[slice[i].customer!] ? (
                  <RecordLink id={slice[i].customer} />
                ) : null,
              preview: card ? (i) => card(slice[i]) : undefined,
              selected,
              sorted: sort ? columns.indexOf(sort) : -1,
              desc: !!p.desc,
              numeric: columns.map(
                (c) => !!slice[0] && typeof c[1](slice[0]) === "number",
              ),
              open: (i) => show(slice[i]),
              select: bulk
                ? (ids, on) =>
                    select(
                      on
                        ? [...new Set([...selected, ...ids])]
                        : selected.filter((k) => !ids.includes(k)),
                    )
                : undefined,
              order: (i) => {
                const sort = String(cols.indexOf(columns[i]));
                m.set({
                  sort,
                  desc: sort === p.sort && !p.desc ? "1" : "",
                  page: "",
                });
              },
            }}
          />
        )}
        {!found.length && !whole && (
          <div className="sx-empty">
            <p>Không có kết quả. Hãy điều chỉnh bộ lọc hoặc mở rộng kỳ xem.</p>
            <button onClick={reset}>Xem lại danh sách</button>
          </div>
        )}
        {found.length > pageSizes[0] && !whole && (
          <div className="sx-line sx-pager">
            <span className="cx-range">
              {size * (page - 1) + 1}–{Math.min(found.length, size * page)}{" "}
              trong {found.length}
            </span>
            <select
              aria-label="Số dòng mỗi trang"
              value={size}
              onChange={(e) =>
                m.set({
                  size:
                    e.target.value === String(pageSizes[0])
                      ? ""
                      : e.target.value,
                  page: "",
                })
              }
            >
              {pageSizes.map((n) => (
                <option key={n} value={n}>
                  {n} dòng
                </option>
              ))}
            </select>
            <button
              aria-label="Trang trước"
              disabled={page <= 1}
              onClick={() => m.set({ page: String(page - 1) })}
            >
              <ChevronLeft size={16} />
            </button>
            Trang {page} / {pages}
            <button
              aria-label="Trang sau"
              disabled={page >= pages}
              onClick={() => m.set({ page: String(page + 1) })}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
export function Missing() {
  const m = useSales();
  return (
    <Dialog title="Không mở được hồ sơ">
      <p>Hồ sơ không tồn tại hoặc ngoài phạm vi bạn được xem.</p>
      <button type="button" onClick={m.close}>
        Về danh sách
      </button>
    </Dialog>
  );
}
