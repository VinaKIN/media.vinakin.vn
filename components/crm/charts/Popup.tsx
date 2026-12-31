import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  ListTodo,
  Phone,
  StickyNote,
} from "lucide-react";
import { useSales } from "../useSales";
import { Dialog, Facts, download } from "../SalesUI";
import { Reason } from "../People";
import { Columns, Bars } from "./Charts";
import {
  QuickDialog,
  quickLabels,
  type QuickKind,
} from "../record/QuickActions";
import { NoteForm } from "../record/RecordTabs";
import { Handoff } from "../record/MenuDialogs";
import { StepButtons } from "../after/AfterSales";
import {
  byCategory,
  compareSlice,
  sliceValue,
  type Entry,
  type Panel,
} from "../../../lib/crm/dashboard";
import { isDoc, turnOf } from "../../../lib/crm/after-view";
import { linkTo } from "../../../lib/crm/quick-find";
import { searchKey } from "../../../lib/crm/customer-demo";
import {
  cash,
  days,
  num,
  resolveCustomer,
  short,
  sum,
  total,
  vi,
} from "../../../lib/crm/sales-calc";
import { salesKey, type DB, type Row } from "../../../lib/crm/sales-model";
import { pinId, type Conditions } from "../../../lib/crm/workspace";
import { usePins, useRecordPin } from "../workspace/usePins";

const none: Entry[] = [];
const cleared = { panel: "", key: "", pt: "", row: "", with: "" };

// A new history entry, so the browser Back button closes the popup.
export function useOpenPanel() {
  const m = useSales();
  return (panel: string, key = "all", conditions = "", row = "") => {
    history.pushState(
      { ...history.state, vkPanel: true },
      "",
      m.href(m.slug, {
        ...m.params,
        ...cleared,
        panel,
        key,
        row,
        with: conditions,
      }),
    );
    window.dispatchEvent(new Event("vk-sales"));
  };
}

const never = () => () => {};

type Marks = { changed: string[]; left: Entry[] };
const unmarked: Marks = { changed: [], left: [] };
// Marks what changed since the last reading for a few seconds. Moving to
// another slice starts over instead of reporting its records as new.
function useMarks(slice: string, db: DB, entries: Entry[]): Marks {
  const [last, keep] = useState({ slice, db, entries }),
    [marks, mark] = useState(unmarked);
  if (last.db !== db || last.slice !== slice) {
    keep({ slice, db, entries });
    if (last.slice !== slice) mark(unmarked);
    else {
      const { changed, left } = compareSlice(last, { db, entries }),
        now = new Set(entries.map((e) => e.id));
      if (changed.length || left.length || marks.left.length)
        mark({
          changed: [...new Set([...marks.changed, ...changed])],
          left: [
            ...marks.left.filter(
              (e) => !now.has(e.id) && !left.some((x) => x.id === e.id),
            ),
            ...left,
          ],
        });
    }
  }
  useEffect(() => {
    if (marks === unmarked) return;
    const timer = setTimeout(() => mark(unmarked), 6000);
    return () => clearTimeout(timer);
  }, [marks]);
  return marks;
}

type Extra = "note" | "handoff" | "reject" | "return";
type Act = (id: string, what: QuickKind | Extra) => void;

export function Popup({
  overview,
  panels,
  conditions,
  period,
  scope,
  brand,
  onFilter,
}: {
  overview?: { info: string; rows: [string, number][] };
  panels: Record<string, Panel>;
  conditions: Conditions;
  period: string;
  scope: string;
  brand: string;
  onFilter: (panel: string, key: string) => void;
}) {
  const m = useSales(),
    p = m.params,
    panel = panels[p.panel],
    index = Math.max(0, panel?.slices.findIndex((s) => s.key === p.key) ?? 0),
    slice = panel?.slices[index];
  const pins = usePins();
  // The clock and time zone of the server differ from this device's.
  const here = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const [updated, stamp] = useState(() => new Date()),
    [fresh, flash] = useState(false),
    // Kept here, so what is being typed survives a list that changes.
    [doing, act] = useState<{ row: Row; what: QuickKind | Extra }>(),
    stored = useRef<string | null>(null);
  const marks = useMarks(
    m.role + "~" + p.panel + "~" + (slice?.key ?? "") + "~" + p.with,
    m.db,
    slice?.entries ?? none,
  );
  useEffect(() => {
    let timer = 0;
    stored.current = localStorage.getItem(salesKey);
    const change = (e: Event) => {
      // The same event also reports a changed address.
      const now = localStorage.getItem(salesKey);
      if (e.type === "vk-sales" && now === stored.current) return;
      stored.current = now;
      stamp(new Date());
      flash(true);
      clearTimeout(timer);
      timer = window.setTimeout(() => flash(false), 5000);
    };
    const events = ["storage", "vk-customers", "vk-sales"];
    events.forEach((e) => window.addEventListener(e, change));
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, change));
    };
  }, []);

  const move = (by: number) => {
    const next = panel?.slices[index + by];
    if (next) m.set({ key: next.key, row: "" }, true);
  };
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (
        (e.key !== "ArrowLeft" && e.key !== "ArrowRight") ||
        document.querySelectorAll("dialog[open]").length > 1 ||
        (e.target instanceof Element &&
          e.target.closest("input, select, textarea"))
      )
        return;
      move(e.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  });

  const close = () =>
    history.state?.vkPanel ? history.back() : m.set(cleared, true);
  if (!panel || !slice) return null;
  const money = panel.unit === "money",
    value = sliceValue(panel, slice),
    show = (n: number) => (money ? cash(n) : String(n)),
    tab = p.pt || (overview ? "Tổng quan" : "Danh sách"),
    row = m.db[p.row],
    pinned = pinId(p.panel, slice.key, conditions);
  const change =
    slice.prior === undefined || slice.prior === null
      ? "Chưa có kỳ so sánh"
      : "So kỳ trước " +
        (value - slice.prior >= 0 ? "+" : "−") +
        show(Math.abs(value - slice.prior)) +
        " (kỳ trước " +
        show(slice.prior) +
        ")";
  const start: Act = (id, what) => act({ row: m.db[id], what });
  return (
    <Dialog
      wide
      title={panel.name + (panel.slices.length > 1 ? " · " + slice.label : "")}
      onClose={close}
      bar={
        <>
          <button type="button" onClick={() => onFilter(p.panel, slice.key)}>
            Lọc Dashboard theo mục này
          </button>
          {/* A day passes, so only lasting figures can be watched. */}
          {!["luy-ke", "bay-ngay"].includes(p.panel) && (
            <button
              type="button"
              aria-pressed={pins.has(pinned)}
              onClick={() =>
                pins.has(pinned)
                  ? pins.remove(pinned)
                  : pins.add("metric", pinned, value)
              }
            >
              {pins.has(pinned) ? "Bỏ theo dõi chỉ số" : "Theo dõi chỉ số"}
            </button>
          )}
          {!brand && (
            <a
              className="sx-link"
              href={
                panel.page
                  ? m.href(panel.page, panel.report)
                  : m.href("crm-reports", {
                      ...conditions,
                      ...panel.report,
                      ...(slice.range
                        ? { period: "Tùy chọn", ...slice.range }
                        : {}),
                    })
              }
            >
              {panel.page ? "Mở danh sách đầy đủ" : "Mở báo cáo đầy đủ"}
            </a>
          )}
        </>
      }
    >
      <div className="vz-head">
        <div className="sx-line">
          {panel.slices.length > 1 && (
            <button
              type="button"
              aria-label="Mục trước"
              disabled={!index}
              onClick={() => move(-1)}
            >
              <ChevronLeft size={16} />
            </button>
          )}
          <strong className="amount">{show(value)}</strong>
          {panel.slices.length > 1 && (
            <button
              type="button"
              aria-label="Mục sau"
              disabled={index >= panel.slices.length - 1}
              onClick={() => move(1)}
            >
              <ChevronRight size={16} />
            </button>
          )}
        </div>
        <small>
          {(panel.everything
            ? "Toàn bộ, không theo kỳ"
            : slice.range
              ? vi(slice.range.start) + " – " + vi(slice.range.end)
              : period) +
            " · " +
            scope}
        </small>
        <small>{change}</small>
        <small>Cách tính: {panel.how}</small>
        <small role="status">
          {fresh && <b className="gold">Vừa cập nhật · </b>}
          Cập nhật lúc{" "}
          {here &&
            updated.toLocaleTimeString("vi-VN", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })}
          {/* Said before the record disappears from the list. */}
          {marks.left.map((e) => (
            <span key={e.id}>
              {" "}
              · {e.id} vừa rời nhóm này
              {m.db[e.id]?.status && " (" + m.db[e.id].status + ")"}
            </span>
          ))}
        </small>
      </div>
      {row ? (
        <QuickView
          row={row}
          act={start}
          back={() => m.set({ row: "" }, true)}
        />
      ) : (
        <>
          <div className="sx-tabs">
            {[
              ...(overview ? ["Tổng quan"] : []),
              "Danh sách",
              "Diễn biến",
              "Phân tích",
            ].map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={tab === name}
                onClick={() => m.set({ pt: name }, true)}
              >
                {name}
              </button>
            ))}
          </div>
          {tab === "Tổng quan" && overview ? (
            <div className="ws-breakdown">
              <h3>{overview.info}</h3>
              <Bars
                items={overview.rows.map(([label, value]) => ({
                  key: label,
                  label,
                  value,
                }))}
                format={show}
              />
            </div>
          ) : tab === "Diễn biến" ? (
            <Trend entries={slice.entries} money={money} />
          ) : tab === "Phân tích" ? (
            <Analysis
              entries={slice.entries}
              money={money}
              brand={brand || (p.panel === "hang" ? slice.key : "")}
            />
          ) : (
            <EntryList
              key={p.panel + slice.key}
              name={panel.name + " " + slice.label}
              entries={slice.entries}
              money={money}
              marks={marks}
              act={start}
              open={(id) => m.set({ row: id }, true)}
            />
          )}
        </>
      )}
      {doing && (
        <RowDialog
          key={doing.row.id + doing.what}
          row={doing.row}
          what={doing.what}
          close={() => act(undefined)}
        />
      )}
    </Dialog>
  );
}

// Approving, returning and booking follow the same rule as the record's page.
function Decide({ row, act }: { row: Row; act: Act }) {
  const m = useSales(),
    turn = turnOf(row, m.role);
  if (!turn) return null;
  const booking = turn === "record",
    verb = booking ? "Duyệt ghi doanh số" : "Duyệt",
    back = isDoc(row.kind)
      ? "Từ chối"
      : booking
        ? "Trả lại đề nghị"
        : "Trả lại";
  return (
    <>
      <button
        type="button"
        className="customer-button primary"
        aria-label={verb + " " + row.id}
        onClick={() =>
          m.run(
            { id: row.id, action: turn },
            (booking ? "Đã ghi doanh số " : "Đã duyệt ") + row.id,
          )
        }
      >
        {verb}
      </button>
      <button
        type="button"
        aria-label={back + " " + row.id}
        onClick={() => act(row.id, booking ? "return" : "reject")}
      >
        {back}
      </button>
    </>
  );
}

const rowActions: [QuickKind | "note", string, ReactNode][] = [
  ["call", "Ghi cuộc gọi", <Phone key="i" size={16} />],
  ["task", "Giao việc", <ListTodo key="i" size={16} />],
  ["meet", "Đặt lịch hẹn", <CalendarPlus key="i" size={16} />],
  ["note", "Ghi chú", <StickyNote key="i" size={16} />],
];

// A purchase request belongs to no customer, so there is nobody to call or meet.
const reachable = (db: DB, row: Row) =>
  row.kind === "lead" ||
  row.kind === "customer" ||
  !!db[resolveCustomer(db, row.customer ?? "")];
const actionsOf = (db: DB, row: Row) =>
  reachable(db, row) ? rowActions : rowActions.filter(([k]) => k === "note");

function RowDialog({
  row,
  what,
  close,
}: {
  row: Row;
  what: QuickKind | Extra;
  close: () => void;
}) {
  const m = useSales();
  if (what === "note") return <NoteForm row={row} doc={false} close={close} />;
  if (what === "handoff") {
    const owner = ownerOf(m.db, row);
    return owner ? <Handoff row={owner} close={close} /> : null;
  }
  if (what === "reject" || what === "return")
    return (
      <Reason
        row={row}
        action={what}
        title={(isDoc(row.kind) ? "Từ chối " : "Trả lại ") + row.id}
        exit={close}
      />
    );
  return <QuickDialog row={row} kind={what} close={close} />;
}
// Who a handover from this record is about: the deal itself, or the customer.
const ownerOf = (db: DB, row: Row): Row | undefined =>
  row.kind === "deal" || row.kind === "customer"
    ? row
    : db[resolveCustomer(db, row.customer ?? "")];

export function EntryList({
  name,
  entries,
  money,
  marks,
  act,
  open,
}: {
  name: string;
  entries: Entry[];
  money: boolean;
  marks: Marks;
  act: Act;
  open: (id: string) => void;
}) {
  const m = useSales();
  const [q, search] = useState(""),
    [rep, pick] = useState(""),
    [sort, order] = useState("amount"),
    [page, turn] = useState(1);
  const who = (r: Row) =>
    m.db[resolveCustomer(m.db, r.customer ?? "")]?.name ?? r.name;
  const rows = (list: Entry[], left: boolean) =>
    list.map((e) => ({ ...e, row: m.db[e.id], left })).filter((e) => e.row);
  const all = rows(entries, false),
    // Records on their way out stay for a moment, outside every total.
    leaving = rows(marks.left, true),
    goods = all.length > 0 && all.every((e) => e.row.kind === "product");
  const key = searchKey(q);
  const shown = [...all, ...leaving]
    .filter(
      (e) =>
        (!rep || e.row.rep === rep) &&
        (!key ||
          searchKey(
            [e.id, who(e.row), e.row.name, e.row.rep, e.row.status].join(" "),
          ).includes(key)),
    )
    .sort((a, b) =>
      sort === "date"
        ? b.row.date.localeCompare(a.row.date)
        : sort === "name"
          ? who(a.row).localeCompare(who(b.row), "vi")
          : goods
            ? m.stock(a.id).available - m.stock(b.id).available
            : b.amount - a.amount,
    );
  const found = shown.filter((e) => !e.left);
  const pages = Math.max(1, Math.ceil(shown.length / 20)),
    now = Math.min(page, pages);
  // Show the whole value as well whenever only part of it counts here.
  const partial = money && all.some((e) => e.amount !== total(e.row));
  // Customers, contacts and tasks have no value, but a task has a subject.
  const valued = money || all.some((e) => total(e.row)),
    named = all.some((e) =>
      ["activity", "contact", "care", "warranty"].includes(e.row.kind),
    );
  const stockHead = [
    "Mã",
    "Tên hàng",
    "Loại hàng",
    "Khả dụng",
    "Tối thiểu",
    "Đơn vị",
  ];
  const head = goods
    ? stockHead
    : [
        "Mã",
        "Khách hàng",
        ...(named ? ["Nội dung"] : []),
        "Phụ trách",
        "Trạng thái",
        "Ngày",
        ...(partial ? ["Giá trị hồ sơ"] : []),
        ...(valued ? [partial ? "Phần tính vào" : "Giá trị"] : []),
      ];
  const cells = (e: (typeof shown)[number]) =>
    goods
      ? [
          e.id,
          [e.row.name, e.row.color].filter(Boolean).join(" · "),
          m.db[e.row.parent ?? ""]?.name ?? "Khác",
          num(m.stock(e.id).available),
          num(e.row.minStock ?? 0),
          e.row.unit ?? "",
        ]
      : [
          e.id,
          who(e.row),
          ...(named ? [e.row.name] : []),
          e.row.rep || "Chưa giao",
          e.row.status || (e.row.active ? "Theo dõi" : "Ngừng theo dõi"),
          vi(e.row.date),
          ...(partial ? [cash(total(e.row))] : []),
          ...(valued ? [cash(money ? e.amount : total(e.row))] : []),
        ];
  const listed = sum(found, (e) => (money ? e.amount : total(e.row)));
  return (
    <>
      <div className="sx-line">
        <input
          type="search"
          aria-label="Tìm trong popup"
          placeholder="Tìm mã, khách hàng…"
          value={q}
          onChange={(e) => {
            search(e.target.value);
            turn(1);
          }}
        />
        {!goods && (
          <select
            aria-label="Lọc theo nhân viên"
            value={rep}
            onChange={(e) => {
              pick(e.target.value);
              turn(1);
            }}
          >
            <option value="">Mọi nhân viên</option>
            {[...new Set(all.map((e) => e.row.rep).filter(Boolean))].map(
              (r) => (
                <option key={r}>{r}</option>
              ),
            )}
          </select>
        )}
        <select
          aria-label="Sắp xếp"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          <option value="amount">
            {goods ? "Còn ít nhất trước" : "Giá trị giảm dần"}
          </option>
          {!goods && <option value="date">Ngày mới nhất</option>}
          <option value="name">{goods ? "Tên hàng" : "Tên khách hàng"}</option>
        </select>
        {m.leader && (
          <button
            type="button"
            onClick={() => download(name, [head, ...found.map(cells)])}
          >
            CSV
          </button>
        )}
      </div>
      {!shown.length ? (
        <p>Không có hồ sơ phù hợp.</p>
      ) : (
        <div className="scroll vz-list">
          <table>
            <thead>
              <tr>
                {head.map((h) => (
                  <th key={h}>{h}</th>
                ))}
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {shown.slice(20 * (now - 1), 20 * now).map((e) => (
                <tr key={e.id} className={e.left ? "vz-left" : undefined}>
                  {cells(e).map((c, i) => (
                    <td key={i} data-label={head[i]}>
                      {i ? (
                        c
                      ) : (
                        <>
                          <button type="button" onClick={() => open(e.id)}>
                            {c}
                          </button>
                          {e.left ? (
                            <small className="red">Vừa rời nhóm này</small>
                          ) : (
                            marks.changed.includes(e.id) && (
                              <small className="gold">Vừa cập nhật</small>
                            )
                          )}
                        </>
                      )}
                    </td>
                  ))}
                  <td>
                    {goods ? (
                      m.role !== "director" && <a
                        className="sx-link"
                        href={m.href("crm-quotes", { view: "new", sku: e.id })}
                      >
                        Lập báo giá
                      </a>
                    ) : (
                      !e.left && (
                        <span className="vz-acts">
                          <Decide row={e.row} act={act} />
                          {actionsOf(m.db, e.row).map(([what, label, icon]) => (
                            <button
                              key={what}
                              type="button"
                              className="vz-act"
                              aria-label={label + " " + e.id}
                              title={label}
                              onClick={() => act(e.id, what)}
                            >
                              {icon}
                            </button>
                          ))}
                        </span>
                      )
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={head.length + 1}>
                  {/* Kept in view while a narrow screen scrolls sideways. */}
                  <span className="vz-total">
                    Tổng {found.length} hồ sơ
                    {found.length < all.length && " (đang lọc)"}
                    {valued && ": " + cash(listed)}
                  </span>
                </th>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {pages > 1 && (
        <div className="sx-line sx-pager">
          <button
            type="button"
            disabled={now <= 1}
            onClick={() => turn(now - 1)}
          >
            Trang trước
          </button>
          {now} / {pages}
          <button
            type="button"
            disabled={now >= pages}
            onClick={() => turn(now + 1)}
          >
            Trang sau
          </button>
        </div>
      )}
    </>
  );
}

function Trend({ entries, money }: { entries: Entry[]; money: boolean }) {
  const points = entries.flatMap((e) => e.points);
  const dates = points.map((x) => x[0]).sort();
  if (!dates.length)
    return (
      <p>
        {entries.length
          ? "Nhóm này là số tại thời điểm xem, không có diễn biến theo ngày."
          : "Chưa có dữ liệu."}
      </p>
    );
  const byDay = days(dates[0], dates.at(-1)!) <= 31;
  const groups = new Map<string, number>();
  for (const [date, amount] of points) {
    const k = date.slice(0, byDay ? 10 : 7);
    groups.set(k, (groups.get(k) ?? 0) + (money ? amount : 1));
  }
  const items = [...groups]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([k, value]) => ({
      key: byDay
        ? k.slice(8) + "/" + k.slice(5, 7)
        : k.slice(5) + "/" + k.slice(2, 4),
      label: byDay ? vi(k) : "Tháng " + k.slice(5) + "/" + k.slice(0, 4),
      value,
    }));
  return (
    <>
      <small>Theo {byDay ? "ngày" : "tháng"} phát sinh</small>
      <Columns
        items={items}
        format={money ? short : num}
        full={money ? cash : String}
      />
    </>
  );
}

function Analysis({
  entries,
  money,
  brand,
}: {
  entries: Entry[];
  money: boolean;
  brand: string;
}) {
  const m = useSales();
  if (!entries.length) return <p>Chưa có dữ liệu.</p>;
  const goods = entries.every((e) => m.db[e.id]?.kind === "product");
  const group = (name: (r: Row) => string) => {
    const sums = new Map<string, number>();
    for (const e of entries) {
      const r = m.db[e.id];
      if (!r) continue;
      const k = name(r);
      sums.set(k, (sums.get(k) ?? 0) + (money ? e.amount : 1));
    }
    return top([...sums]);
  };
  const top = (sums: [string, number][]) => {
    const ranked = sums.sort((a, b) => b[1] - a[1]);
    const rest = sum(ranked.slice(5), (x) => x[1]);
    return [
      ...ranked.slice(0, 5),
      ...(rest ? [["Còn lại", rest] as [string, number]] : []),
    ].map(([label, value]) => ({ key: label, label, value }));
  };
  const categories = top(byCategory(m.db, entries, money, brand));
  const client = (r: Row) => m.db[resolveCustomer(m.db, r.customer ?? "")];
  return (
    <>
      {categories.length > 0 && (
        <section className="sx-stack">
          <h3>Theo loại hàng</h3>
          <Bars items={categories} format={money ? short : num} />
          {!money && !goods && (
            <small>Hồ sơ có nhiều loại hàng được đếm một lần ở mỗi loại.</small>
          )}
        </section>
      )}
      {!goods &&
        (
          [
            ["Theo nhân viên", (r: Row) => r.rep || "Chưa giao"],
            ["Theo khách hàng", (r: Row) => client(r)?.name ?? r.name],
            ["Theo tỉnh/thành", (r: Row) => client(r)?.city || "Chưa rõ"],
          ] as const
        ).map(([title, name]) => (
          <section key={title} className="sx-stack">
            <h3>{title}</h3>
            <Bars items={group(name)} format={money ? short : String} />
          </section>
        ))}
    </>
  );
}

// One record inside the popup. It replaces the list instead of stacking.
function QuickView({
  row,
  act,
  back,
}: {
  row: Row;
  act: Act;
  back: () => void;
}) {
  const m = useSales(),
    pin = useRecordPin(row),
    goods = row.kind === "product",
    s = goods ? m.stock(row.id) : undefined;
  const client =
    row.kind === "customer"
      ? row
      : m.db[resolveCustomer(m.db, row.customer ?? "")];
  const owner = ownerOf(m.db, row);
  const [slug, values] = linkTo(row);
  return (
    <div className="sx-stack">
      <div className="sx-line">
        <button type="button" onClick={back}>
          <ChevronLeft size={16} />
          Về danh sách
        </button>
        <b>
          {row.id} · {row.name}
        </b>
        <a className="sx-link" href={m.href(slug, { ...values, full: "1" })}>
          Mở trang đầy đủ
        </a>
      </div>
      <Facts
        items={
          s
            ? [
                ["Loại hàng", m.db[row.parent ?? ""]?.name],
                ["Tồn thực", num(s.actual)],
                ["Đang giữ", num(s.held)],
                ["Khả dụng", num(s.available)],
                ["Hàng lỗi", num(s.defective ?? 0)],
                ["Mức tối thiểu", num(row.minStock ?? 0) + " " + row.unit],
              ]
            : [
                ["Khách hàng", client?.name],
                ["Phụ trách", row.rep || "Chưa giao"],
                [
                  "Trạng thái",
                  row.status || (row.active ? "Theo dõi" : "Ngừng"),
                ],
                ["Ngày", vi(row.date)],
                ...((total(row)
                  ? [["Giá trị gồm VAT", cash(total(row))]]
                  : []) as [string, string][]),
                ["Ghi chú", row.note],
              ]
        }
      />
      {row.lines?.map((l, i) => (
        <p key={i}>
          {l.sku} · {m.db[l.sku]?.name} × {l.qty}
        </p>
      ))}
      <div className="sx-line">
        {goods ? (
          m.role !== "director" && <a
            className="sx-link"
            href={m.href("crm-quotes", { view: "new", sku: row.id })}
          >
            Lập báo giá
          </a>
        ) : (
          reachable(m.db, row) &&
          quickLabels.map(([kind, label]) => (
            <button key={kind} type="button" onClick={() => act(row.id, kind)}>
              {label}
            </button>
          ))
        )}
        {!goods && (
          <button type="button" onClick={() => act(row.id, "note")}>
            Ghi chú
          </button>
        )}
        {pin && (
          <button type="button" aria-pressed={pin.on} onClick={pin.toggle}>
            {pin.on ? "Bỏ ghim" : "Ghim lên Dashboard"}
          </button>
        )}
        {m.leader && owner && (
          <button type="button" onClick={() => act(row.id, "handoff")}>
            Bàn giao {owner.kind === "deal" ? "cơ hội" : "khách hàng"}
          </button>
        )}
        {isDoc(row.kind) ? (
          <StepButtons row={row} />
        ) : (
          <Decide row={row} act={act} />
        )}
      </div>
    </div>
  );
}
