import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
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
import { csv } from "../../lib/crm/sales-calc";
import { searchKey } from "../../lib/crm/customer-demo";
import { titles } from "../../lib/group/model";
import { DataTable } from "./DataTable";
import { RecordLink } from "./RecordLink";
import { SalesMetrics } from "./SalesMetrics";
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
// Switching operations in one drawer starts a fresh editing session.
// Storage events alone must never reset the open form's revision.
export function Dialog(props: Parameters<typeof DialogContent>[0]) {
  const { params } = useSales();
  const key = JSON.stringify([
    params.view,
    params.op,
    params.edit,
    !!props.onSave,
  ]);
  return <DialogContent key={key} {...props} />;
}
function DialogContent({
  title,
  children,
  onSave,
  save = "Lưu",
  onClose,
  wide = false,
  side = false,
  bar,
}: {
  title: string;
  children: ReactNode;
  onSave?: (f: FormData) => void;
  save?: string;
  onClose?: () => void;
  wide?: boolean;
  side?: boolean;
  bar?: ReactNode;
}) {
  const m = useSales(),
    [opened] = useState(m.revision),
    ref = useRef<HTMLDialogElement>(null),
    [dirty, mark] = useState(false),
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
  function submit(e: FormEvent<HTMLFormElement>) {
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
  return (
    <dialog
      className={
        "panel sx-dialog sx " + (wide ? "wide " : "") + (side ? "side" : "")
      }
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (exit) ask(false);
        else leave();
      }}
    >
      <form
        method="dialog"
        onSubmit={submit}
        onChange={() => mark(true)}
        onClick={(e) => {
          if (
            onSave &&
            e.target instanceof Element &&
            e.target.closest(".sx-body button")
          )
            mark(true);
        }}
      >
        <header>
          <h2>{title}</h2>
          <button type="button" aria-label="Đóng" onClick={leave}>
            <X size={18} />
          </button>
        </header>
        <div className="sx-body">{children}</div>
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
              {bar}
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
}
export function Tabs({
  names,
  param = "tab",
}: {
  names: readonly string[];
  param?: string;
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
          onClick={() => m.set({ [param]: n, page: "", metric: "" })}
        >
          {n}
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
        </div>
      ))}
    </section>
  );
}
const eventNames: Record<string, string> = {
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
  ship: "Giao hàng",
  receive: "Thu tiền",
  void: "Hủy khoản thu",
  record: "Ghi doanh số",
  request: "Đề nghị ghi",
  move: "Chuyển bước",
  reschedule: "Dời lịch",
  version: "Lập phiên bản",
  toggle: "Đổi tình trạng",
  cancel: "Hủy đơn",
  finish: "Hoàn thành",
  return: "Trả lại",
  plan: "Lịch thu",
  lose: "Đóng thua",
  reopen: "Mở lại",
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
}) {
  const m = useSales(),
    p = m.params;
  const [selected, select] = useState<string[]>([]);
  const hidden = (p.hide || "").split(",").filter(Boolean);
  const columns = cols.filter((c, i) => !i || !hidden.includes(String(i)));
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
  const pages = Math.max(1, Math.ceil(found.length / 20)),
    page = Math.min(pages, Math.max(1, Math.floor(Number(p.page) || 1)));
  const slice = found.slice(20 * (page - 1), page * 20);
  const values = (r: Row) =>
    columns.map(([, f, render]) => (render ? render(r) : String(f(r))));
  const chosen = found.filter((r) => selected.includes(r.id));
  const show =
    open ?? ((r: Row) => m.set({ view: r.id, section: "", op: "", edit: "" }));
  const reset = () => {
    select([]);
    m.set({ tab: p.tab || "" }, true, true);
  };
  return (
    <>
      {!hideMetrics && metrics && <Metrics items={metrics} />}
      {before}
      <section className="sx panel sx-grid">
        <div className="section-title">
          <h2>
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
          <details>
            <summary>
              <TableProperties size={16} /> Cột
            </summary>
            <div className="sx-pop panel">
              {cols.map(([name], i) => (
                <label key={name}>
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
                  {name}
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
          <button onClick={reset}>
            <RotateCcw size={15} />
            Bỏ lọc
          </button>
        </div>
        {chosen.length > 0 && bulk && (
          <div className="sx-line">
            <b>Đã chọn {chosen.length}</b>
            {bulk(chosen)}
            <button onClick={() => select([])}>Bỏ chọn</button>
          </div>
        )}
        {p.layout ? (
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
                columns[j][0] === "Khách hàng" && slice[i].customer ? (
                  <RecordLink id={slice[i].customer} />
                ) : null,
              preview: card ? (i) => card(slice[i]) : undefined,
              selected,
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
        {!found.length && (
          <div className="sx-empty">
            <p>Không có kết quả. Hãy điều chỉnh bộ lọc hoặc mở rộng kỳ xem.</p>
            <button onClick={reset}>Xem lại danh sách</button>
          </div>
        )}
        {pages > 1 && (
          <div className="sx-line sx-pager">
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
    </>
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
