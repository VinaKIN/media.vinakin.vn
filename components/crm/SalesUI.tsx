import { SavedFilters } from "./record/SavedFilters";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type FormEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  X,
  Filter,
  ListFilter,
  ChartNoAxesColumn,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Search,
  Download,
  Plus,
} from "lucide-react";
import { useSales } from "./useSales";
import { type Kind, type Row } from "../../lib/crm/sales-model";
import { cash, csv, vi } from "../../lib/crm/sales-calc";
import { searchKey } from "../../lib/crm/customer-demo";
import { titles } from "../../lib/group/model";
import { Ribbon } from "./relations/RelationUI";
import { displayColumns, sortKeys } from "../../lib/crm/grid-view";
import { ColumnPicker, useGridView } from "./record/GridControls";
import { DataTable } from "./DataTable";
import { RecordLink } from "./RecordLink";
import { SalesMetrics } from "./SalesMetrics";
import { Mark } from "./Mark";
import { Combo } from "../../shared/ui/Combo";
import {
  Complaint,
  controlFor,
  FormError,
  goTo,
  inspect,
  MoneyInput,
  useDraft,
  useEntry,
  Wrong,
} from "../../shared/ui/form";
import { tidyPhone } from "../../shared/data/logic/entry";
import { phoneKey } from "../../shared/data/logic/twins";
import {
  listKeys,
  listNames,
  listOf,
  sameWord,
  type ListKey,
  type Lists,
  extraText,
} from "../../modules/settings/public";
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
  check,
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
  // Asked once the box is left, for example whether the phone is on file.
  check?: (value: string) => ReactNode;
}) {
  const entry = useEntry(name, value),
    [left, leave] = useState("");
  const base = {
    name,
    required,
    defaultValue: entry.value,
    disabled,
    "aria-invalid": !!entry.wrong || undefined,
  };
  // A long list is searched, not scrolled.
  if (options && options.length > 12)
    return (
      <Combo
        name={name}
        label={label}
        value={String(value)}
        options={options}
        required={required}
        disabled={disabled}
        hint={hint}
      />
    );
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
      ) : type === "money" ? (
        <MoneyInput
          name={name}
          value={entry.value}
          required={required}
          disabled={disabled}
        />
      ) : (
        <input
          {...base}
          onBlur={(e) => {
            if (type === "tel")
              e.currentTarget.value = tidyPhone(e.currentTarget.value);
            if (check) leave(e.currentTarget.value.trim());
          }}
          type={type}
          min={min ?? (type === "number" ? 0 : undefined)}
          max={max}
          step={step}
        />
      )}
      <Complaint of={entry.wrong} />
      {check && left && check(left)}
      {hint && <small>{hint}</small>}
    </label>
  );
}
// Offers a shared list from Settings and still takes a word outside it.
export function ListField({
  list,
  ...field
}: {
  list: ListKey;
  name: string;
  label: string;
  value?: string;
  required?: boolean;
  hint?: string;
  onPick?: (value: string) => void;
}) {
  const m = useSales(),
    choices = m.choices(list);
  // Whoever looks after the lists adds a word here without leaving the form.
  const add = m.leader && {
    label: "Thêm vào danh mục " + listNames[list],
    run: (typed: string) => {
      const lists = m.db.settings?.lists,
        all = listOf(lists, list),
        known = all.find((x) => sameWord(x.name, typed));
      if (!typed) {
        m.warn("Gõ tên cần thêm trước.");
        return;
      }
      if (known && !known.off) return known.name;
      const next = known
        ? all.map((x) => (x === known ? { name: x.name } : x))
        : [...all, { name: typed }];
      const ok = m.run(
        {
          id: "settings",
          action: "save",
          data: { lists: { ...lists, [list]: next } },
        },
        "Đã thêm vào danh mục " + listNames[list] + ".",
        undefined,
        true,
      );
      return ok ? (known?.name ?? typed) : undefined;
    },
  };
  return <Combo free options={choices} action={add || undefined} {...field} />;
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
function subscribeSummary(change: () => void) {
  const media = window.matchMedia("(min-width: 901px)");
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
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
  const collapsible = ["customer", "deal"].includes(m.db[m.params.view]?.kind);
  const [visible, show] = useState<boolean>();
  const desktop = useSyncExternalStore(
    subscribeSummary,
    () => window.matchMedia("(min-width: 901px)").matches,
    () => true,
  );
  const summaryOpen = visible ?? desktop;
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
        {collapsible && (
          <button
            type="button"
            className="vj-collapse"
            aria-expanded={summaryOpen}
            onClick={() => show(!summaryOpen)}
          >
            {summaryOpen ? "Thu gọn hồ sơ" : "Xem hồ sơ"}
          </button>
        )}
        <div className="sx-line">{bar}</div>
      </header>
      <div
        className="sx-record-cols"
        data-compact={(collapsible && !summaryOpen) || undefined}
      >
        <aside className="panel sx-stack" hidden={collapsible && !summaryOpen}>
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
  again = false,
}: {
  title: string;
  children: ReactNode;
  // The form opens with something in it that is not saved yet.
  touched?: boolean;
  onSave?: (f: FormData, again: boolean) => void;
  // Offers "Lưu và thêm tiếp"; the form then opens a fresh one itself.
  again?: boolean;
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
    draft = useDraft(),
    kept = nested ? null : draft,
    sent = useRef(false),
    [wrong, complain] = useState<Record<string, string>>({}),
    [dirty, mark] = useState(touched || !!kept?.seed),
    [exit, ask] = useState(false);
  const shut = onClose ?? m.close;
  function close() {
    kept?.drop();
    shut();
  }
  function leave() {
    if ((dirty || touched) && onSave) ask(true);
    else close();
  }
  const typing = useRef(!!onSave);
  useEffect(() => {
    const node = ref.current!,
      last = document.activeElement;
    node.showModal();
    // Ready to type. A finger would only bring the keyboard up over the form.
    if (typing.current && matchMedia("(pointer: fine)").matches)
      [
        ...node.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
          'form :is(input:is([type="text"], [type="tel"], [type="email"], [type="number"], :not([type])), textarea):enabled:read-write',
        ),
      ]
        .find((box) => !box.value && box.checkVisibility())
        ?.focus({ preventScroll: true });
    return () => {
      node.close();
      if (last instanceof HTMLElement && last.isConnected) last.focus();
    };
  }, []);
  // Saved forms go away by themselves; what they kept goes with them.
  const drop = kept?.drop;
  useEffect(
    () => () => {
      if (sent.current) drop?.();
    },
    [drop],
  );
  // React passes events of a nested dialog on to the one that opened it.
  const mine = (e: { target: EventTarget }) =>
    e.target instanceof Node && !!ref.current?.contains(e.target);
  function submit(e: FormEvent<HTMLFormElement>) {
    if (!mine(e)) return;
    e.preventDefault();
    if (!onSave || exit) return;
    if (!m.untouched(opened)) {
      m.warn(
        "Một thẻ khác đã sửa dữ liệu. Đóng và mở lại hồ sơ trước khi lưu.",
      );
      return;
    }
    const form = e.currentTarget,
      native = e.nativeEvent as SubmitEvent,
      more = (native.submitter as HTMLButtonElement | null)?.value === "again";
    // Enter saves without leaving the box, so tidy the number here as well.
    for (const box of form.querySelectorAll<HTMLInputElement>(
      'input[type="tel"]',
    ))
      box.value = tidyPhone(box.value);
    const { fields, loose, first } = inspect(form);
    complain(fields);
    if (first) {
      m.warn(loose[0] ?? "");
      goTo(first);
      return;
    }
    try {
      sent.current = true;
      onSave(new FormData(form), more);
    } catch (error) {
      sent.current = false;
      if (error instanceof FormError) {
        complain(error.fields);
        const [name, text] = Object.entries(error.fields)[0],
          box = controlFor(form, name);
        m.warn(box ? "" : text);
        goTo(box);
        return;
      }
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
        noValidate
        ref={kept?.bind}
        onSubmit={submit}
        onKeyDown={(e) => {
          if (
            onSave &&
            mine(e) &&
            e.key === "Enter" &&
            (e.ctrlKey || e.metaKey)
          ) {
            e.preventDefault();
            e.currentTarget.requestSubmit();
          }
        }}
        onChange={(e) => {
          if (
            !mine(e) ||
            (e.target instanceof Element &&
              e.target.closest("[data-dialog-transient]"))
          )
            return;
          mark(true);
          sent.current = false;
          kept?.touch();
          const box = e.target as unknown as HTMLInputElement,
            name = box.name || box.dataset.name;
          if (name && wrong[name])
            complain(
              Object.fromEntries(
                Object.entries(wrong).filter(([k]) => k !== name),
              ),
            );
          // The complaint was about the values before this change.
          if (m.error) m.warn("");
        }}
        onClick={(e) => {
          if (
            onSave &&
            mine(e) &&
            e.target instanceof Element &&
            e.target.closest(".sx-body button:not([data-opens-dialog])")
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
            {onSave && kept?.offered && (
              <div className="ui-draft" role="status">
                <b>Khôi phục nội dung đang nhập?</b>
                <button type="button" onClick={kept.accept}>
                  Khôi phục
                </button>
                <button type="button" onClick={kept.drop}>
                  Bỏ
                </button>
              </div>
            )}
            <Wrong value={wrong}>
              {tools}
              {children}
            </Wrong>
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
              {onSave && again && (
                <button type="submit" value="again">
                  Lưu và thêm tiếp
                </button>
              )}
              {onSave && (
                <button
                  className="customer-button primary"
                  type="submit"
                  title="Ctrl + Enter"
                >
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
          {param === "section" && n === "Marketing" ? "Marketing · Nguồn" : n}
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
            {e.role === "finance" ? "Kế toán" : e.role === "warehouse" ? "Kho" : titles[e.role]} · {eventNames[e.action] || e.action}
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
  lists: "Danh mục",
  company: "Thông tin công ty",
  phone2: "Điện thoại khác",
  website: "Website",
  billing: "Tên trên hóa đơn",
  invoiceEmail: "Email nhận hóa đơn",
  noCall: "Không gọi",
  noEmail: "Không gửi email",
  delivery: "Hình thức giao",
  freight: "Cước vận chuyển",
  inside: "Ghi chú nội bộ",
  freightFee: "Cước vận chuyển (đ)",
  leadTime: "Thời gian giao dự kiến",
  place: "Công trình",
  issued: "Ngày lập",
  deadline: "Hạn giao",
  plan: "Lịch thu dự kiến",
  ward: "Phường/xã",
  showroom: "Showroom phụ trách",
  founded: "Ngày thành lập hoặc sinh nhật",
  brands: "Thương hiệu quan tâm",
  customerPin: "Điểm ghim mẫu",
  places: "Địa chỉ giao hàng",
  salute: "Xưng hô",
  position: "Chức danh",
  campaign: "Chiến dịch",
  interest: "Loại hàng quan tâm",
  party: "Đối tượng",
  building: "Loại công trình",
  system: "Hệ cửa quan tâm",
  size: "Diện tích (m²)",
  budget: "Ngân sách dự kiến",
  timing: "Thời điểm cần hàng",
  outcome: "Kết quả cuộc gọi",
  bar: "Chiều dài một cây (mm)",
  code: "Mã loại",
  rankOrder: "Thứ tự",
  slip: "Số phiếu kho",
  paper: "Chứng từ liên quan",
  extra: "Trường tự thêm",
  deleted: "Thùng rác",
  limits: "Ngưỡng duyệt chiết khấu",
  service: "Hạn chăm sóc",
  docs: "Báo giá và đơn",
  holds: "Giữ hàng",
  scoring: "Chấm điểm tiềm năng",
  dupes: "Chống trùng",
  idle: "Khách lâu không chăm sóc (ngày)",
  forms: "Trường hiển thị",
  extras: "Trường tự thêm",
  prints: "Mẫu in",
  later: "Luật hẹn ngày",
};
const roleName = (v: string) => titles[v as keyof typeof titles] ?? v;
// What happened to each pick list, in words rather than a count.
function listChanges(before: Lists | undefined, after: Lists | undefined) {
  return listKeys.flatMap((key) => {
    const was = listOf(before, key),
      now = listOf(after, key);
    if (JSON.stringify(was) === JSON.stringify(now)) return [];
    const old = new Map(was.map((x) => [x.name, !!x.off])),
      left = new Set(now.map((x) => x.name)),
      say = (verb: string, words: { name: string }[]) =>
        words.length ? [verb + " " + words.map((x) => x.name).join(", ")] : [],
      facts = [
        ...say(
          "thêm",
          now.filter((x) => !old.has(x.name)),
        ),
        ...say(
          "bỏ",
          was.filter((x) => !left.has(x.name)),
        ),
        ...say(
          "ẩn",
          now.filter((x) => x.off && old.get(x.name) === false),
        ),
        ...say(
          "hiện",
          now.filter((x) => !x.off && old.get(x.name) === true),
        ),
      ];
    return listNames[key] + ": " + (facts.join("; ") || "đổi thứ tự");
  });
}
export function changed(before: string, after: string) {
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
      .flatMap((k) =>
        k === "lists"
          ? listChanges(a[k] as Lists, b[k] as Lists)
          : k === "deleted"
            ? ["Thùng rác: " + show(!!a[k]) + " → " + show(!!b[k])]
            : [fieldNames[k] + ": " + show(a[k]) + " → " + show(b[k])],
      )
  );
}
export const eventNames: Record<string, string> = {
  CUSTOMER_QUICK_CREATED: "Tạo nhanh khách hàng",
  ORDER_CONVERTED_FROM_DEAL: "Sinh đơn từ cơ hội",
  DEAL_STAGE_SYNCED: "Chuyển giai đoạn",
  TAG_LINK_UPDATED: "Cập nhật liên kết",
  handoff: "Bàn giao",
  placePin: "Ghim vị trí khách hàng",
  removePin: "Xóa vị trí khách hàng",
  mark: "Gắn thẻ / theo dõi",
  merge: "Gộp khách",
  relabel: "Đổi tên, gộp danh mục",
  fromDeal: "Tạo từ cơ hội",
  approveCancel: "Duyệt hủy đơn",
  rejectCancel: "Trả lại đề nghị hủy",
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
  import: "Nhập từ tệp",
  unimport: "Hoàn tác lần nhập",
  trash: "Chuyển vào Thùng rác",
  restore: "Khôi phục từ Thùng rác",
  purge: "Xóa vĩnh viễn",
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
export function Metrics({
  items,
  ribbon = true,
}: {
  items: KPI[];
  ribbon?: boolean;
}) {
  const m = useSales();
  return (
    <SalesMetrics
      label="Lọc theo chỉ số"
      ribbon={ribbon}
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
  cols: given,
  filters: asked = [],
  own,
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
  // Adds the fields Settings gave this kind of record: columns and filters.
  own?: Kind;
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
  const [advanced, openFilters] = useState(false);
  const [terms, setTerms] = useState<Record<number, string>>({});
  const [byColumn, toggleColumns] = useState(false);
  const extras = own ? m.extras(own) : [],
    column = (x: (typeof extras)[number]): Column => [
      x.name,
      (r) =>
        x.type === "number"
          ? Number(r.extra?.[x.key] ?? 0) || ""
          : extraText(x, r.extra),
      (r) => extraText(x, r.extra),
    ],
    cols = [...given, ...extras.map(column)],
    filters = [
      ...asked,
      ...extras
        .filter((x) => x.type === "choice" || x.type === "check")
        .map(column),
    ];
  const order = [
    ...(arrange ?? given.map((_, i) => i)),
    ...extras.map((_, i) => given.length + i),
  ];
  const defaults = own === "customer" ? [3, 4, 7, 9, 10, 12, 13, 14] : [];
  const prefs = useGridView(
    m.slug + "/" + (own ?? title),
    order,
    defaults,
    p.hide,
  );
  const visible = displayColumns(order, prefs.order, prefs.hide);
  const columns = visible.map((i) => cols[i]);
  const tableMode = !whole && !body && !p.layout;
  const active =
    filters.filter((_, i) => p["f" + i]).length + m.activeTags.length;
  const applyHidden = (hidden: number[]) => {
    if (prefs.save({ hidden })) {
      setTerms((old) =>
        Object.fromEntries(
          Object.entries(old).filter(([i]) => !hidden.includes(+i)),
        ),
      );
      m.set({ hide: hidden.join(",") || "all", page: "" });
    }
  };
  const metric = metrics?.[Number(p.metric)];
  const keyword = searchKey(p.q || "");
  // A phone number typed with spaces, dots or +84 still finds its owner.
  const digits = /^[\d\s.+()-]{4,}$/.test(p.q ?? "") ? phoneKey(p.q) : "";
  const found = rows.filter(
    (r) =>
      (!metric || metric[2](r)) &&
      (!byColumn ||
        !tableMode ||
        visible.every((i) => {
          const term = terms[i];
          if (!term) return true;
          const [, get, show] = cols[i];
          return searchKey(String(get(r)) + " " + (show?.(r) ?? "")).includes(
            searchKey(term),
          );
        })) &&
      filters.every(([, f], i) => !p["f" + i] || String(f(r)) === p["f" + i]) &&
      (!keyword ||
        (digits.length > 3 &&
          [r.phone, r.phone2, r.zalo].some((v) =>
            phoneKey(v).includes(digits),
          )) ||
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
  const keys = sortKeys(
    Number(p.sort),
    !!p.desc,
    p.sortMore ?? "",
    cols.length,
  );
  const sort = cols[Number(p.sort)];
  if (keys.length)
    found.sort((a, b) => {
      for (const [i, dir] of keys) {
        const get = cols[i][1],
          left = get(a),
          right = get(b);
        const diff =
          typeof left === "number" && typeof right === "number"
            ? left - right
            : String(left).localeCompare(String(right), "vi", {
                numeric: true,
              });
        if (diff) return diff * dir;
      }
      return 0;
    });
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
    setTerms({});
    toggleColumns(false);
    m.set(
      { tab: p.tab || "", mode: p.mode || "", size: p.size || "" },
      true,
      true,
    );
  };
  return (
    <div
      className="sx-list vg-list"
      data-density={prefs.density}
      data-kind={own}
      hidden={!!(p.full && m.db[p.view])}
    >
      {!hideMetrics && metrics && (
        <div className="vg-stats" hidden={prefs.metricsOff && !p.metric}>
          <Metrics items={metrics} ribbon={false} />
        </div>
      )}
      {before && <div className="vg-views">{before}</div>}
      <section className="sx panel sx-grid">
        <div className="section-title">
          <h2>
            <Mark of={title} />
            {title} <span className="count">{found.length} kết quả</span>
          </h2>
          <div className="sx-line">{tools}</div>
        </div>
        <div className="sx-line vg-bar" data-open={advanced}>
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
          <button
            type="button"
            aria-expanded={advanced}
            onClick={() => openFilters(!advanced)}
          >
            <Filter size={15} />
            Lọc{active > 0 ? " · " + active : ""}
          </button>
          {tableMode && (
            <button
              type="button"
              className="vg-desktop"
              aria-pressed={byColumn}
              onClick={() => {
                toggleColumns(!byColumn);
                setTerms({});
                m.set({ page: "" }, true);
              }}
            >
              <ListFilter size={15} /> Lọc cột
            </button>
          )}
          {!whole && !body && (
            <ColumnPicker
              prefs={prefs}
              names={cols.map((c) => c[0])}
              defaults={defaults}
              apply={applyHidden}
            />
          )}
          {!hideMetrics && metrics && (
            <button
              type="button"
              className="vg-toggle"
              aria-label={prefs.metricsOff ? "Hiện chỉ số" : "Ẩn chỉ số"}
              aria-expanded={!prefs.metricsOff}
              title={prefs.metricsOff ? "Hiện chỉ số" : "Ẩn chỉ số"}
              onClick={() => prefs.save({ metricsOff: !prefs.metricsOff })}
            >
              <ChartNoAxesColumn size={16} />
            </button>
          )}
          {!whole && !body && (
            <button
              className="vg-alt"
              onClick={() => m.set({ layout: p.layout ? "" : "cards" })}
            >
              {p.layout ? "Bảng" : card ? "Thẻ ảnh" : "Thẻ"}
            </button>
          )}
          {["crm-customers", "crm-deals"].includes(m.slug) && <SavedFilters />}
          {showCSV && m.leader && (
            <button
              className="vg-export"
              onClick={() =>
                download(title, [
                  columns.map((c) => c[0]),
                  ...found.map(values),
                ])
              }
            >
              <Download size={15} /> CSV
            </button>
          )}
          <button
            className="vg-reset"
            aria-label="Bỏ lọc"
            title="Bỏ lọc"
            onClick={reset}
          >
            <RotateCcw size={15} />
            <span>Bỏ lọc</span>
          </button>
        </div>
        <div className="vg-advanced" hidden={!advanced}>
          {!hideMetrics && metrics && <Ribbon />}
          <div className="sx-line">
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
          </div>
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
              fields: {
                widths: visible.map((i) => prefs.widths[i]),
                move: (i, j) => prefs.move(visible[i], visible[j]),
                resize: (i, width) => prefs.resize(visible[i], width),
                search: byColumn
                  ? (i, value) => {
                      setTerms((old) => ({ ...old, [visible[i]]: value }));
                      m.set({ page: "" }, true);
                    }
                  : undefined,
                terms: visible.map((i) => terms[i] ?? ""),
                ranks: visible.map((i) => {
                  const j = keys.findIndex(([k]) => k === i);
                  return j < 0 ? 0 : (j + 1) * keys[j][1];
                }),
                sums: columns.map(([label, get]) => {
                  if (
                    !found.length ||
                    !(
                      (own === "customer" &&
                        ["Doanh số", "Công nợ", "Số đơn"].includes(label)) ||
                      (own === "order" &&
                        ["Còn nợ", "Đã thu", "Giá trị gồm VAT"].includes(
                          label,
                        )) ||
                      (own === "deal" && label === "Giá trị")
                    )
                  )
                    return "";
                  const sum = found.reduce((s, r) => s + Number(get(r)), 0);
                  return label === "Số đơn" ? String(sum) : cash(sum);
                }),
              },
              order: (i, multi) => {
                const sort = String(visible[i]);
                if (multi && keys.length && sort !== p.sort) {
                  const extra = keys.slice(1),
                    match = extra.find(([id]) => id === visible[i]);
                  if (!match) extra.push([visible[i], 1]);
                  else if (match[1] > 0) match[1] = -1;
                  else extra.splice(extra.indexOf(match), 1);
                  m.set({
                    sortMore: extra
                      .map(([id, dir]) => (dir < 0 ? "-" : "") + id)
                      .join(","),
                    page: "",
                  });
                  return;
                }
                m.set({
                  sort,
                  desc: sort === p.sort && !p.desc ? "1" : "",
                  sortMore: multi ? p.sortMore || "" : "",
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
