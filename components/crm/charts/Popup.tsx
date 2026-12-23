import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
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
import { sliceValue, type Entry, type Panel } from "../../../lib/crm/dashboard";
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
import type { Row } from "../../../lib/crm/sales-model";
import { pinId, type Conditions } from "../../../lib/crm/workspace";
import { recordPages } from "../workspace/Watching";
import { usePins, useRecordPin } from "../workspace/usePins";

const cleared = { panel: "", key: "", pt: "", row: "", with: "" };

// A new history entry, so the browser Back button closes the popup.
export function useOpenPanel() {
  const m = useSales();
  return (panel: string, key = "all", conditions = "") => {
    history.pushState(
      { ...history.state, vkPanel: true },
      "",
      m.href(m.slug, { ...m.params, ...cleared, panel, key, with: conditions }),
    );
    window.dispatchEvent(new Event("vk-sales"));
  };
}

export function Popup({
  panels,
  conditions,
  period,
  scope,
  brand,
  onFilter,
}: {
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
  const [updated, stamp] = useState(() => new Date()),
    [fresh, flash] = useState(false);
  useEffect(() => {
    let timer = 0;
    const change = () => {
      stamp(new Date());
      flash(true);
      clearTimeout(timer);
      timer = window.setTimeout(() => flash(false), 5000);
    };
    const events = ["storage", "vk-customers"];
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
    tab = p.pt || "Danh sách",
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
  return (
    <Dialog
      wide
      title={panel.name + (panel.slices.length > 1 ? " · " + slice.label : "")}
      onClose={close}
      bar={
        <>
          <button type="button" onClick={() => onFilter(p.panel, slice.key)}>
            Lọc bàn làm việc theo mục này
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
                  : m.href("crm-reports", { ...conditions, ...panel.report })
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
          {(panel.everything ? "Toàn bộ, không theo kỳ" : period) +
            " · " +
            scope}
        </small>
        <small>{change}</small>
        <small>Cách tính: {panel.how}</small>
        <small role="status">
          {fresh && <b className="gold">Vừa cập nhật · </b>}
          Cập nhật lúc{" "}
          {updated.toLocaleTimeString("vi-VN", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })}
        </small>
      </div>
      {row ? (
        <QuickView row={row} back={() => m.set({ row: "" }, true)} />
      ) : (
        <>
          <div className="sx-tabs">
            {["Danh sách", "Diễn biến", "Phân tích"].map((name) => (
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
          {tab === "Diễn biến" ? (
            <Trend entries={slice.entries} money={money} />
          ) : tab === "Phân tích" ? (
            <Analysis entries={slice.entries} money={money} />
          ) : (
            <EntryList
              key={p.panel + slice.key}
              name={panel.name + " " + slice.label}
              entries={slice.entries}
              money={money}
              open={(id) => m.set({ row: id }, true)}
            />
          )}
        </>
      )}
    </Dialog>
  );
}

export function EntryList({
  name,
  entries,
  money,
  open,
}: {
  name: string;
  entries: Entry[];
  money: boolean;
  open: (id: string) => void;
}) {
  const m = useSales();
  const [q, search] = useState(""),
    [rep, pick] = useState(""),
    [sort, order] = useState("amount"),
    [page, turn] = useState(1);
  const who = (r: Row) =>
    m.db[resolveCustomer(m.db, r.customer ?? "")]?.name ?? r.name;
  const all = entries
    .map((e) => ({ ...e, row: m.db[e.id] }))
    .filter((e) => e.row);
  const key = searchKey(q);
  const found = all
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
          : b.amount - a.amount,
    );
  const pages = Math.max(1, Math.ceil(found.length / 20)),
    now = Math.min(page, pages);
  // Show the whole value as well whenever only part of it counts here.
  const partial = money && all.some((e) => e.amount !== total(e.row));
  // Customers, contacts and tasks have no value, but a task has a subject.
  const valued = money || all.some((e) => total(e.row)),
    named = all.some((e) =>
      ["activity", "contact", "care", "warranty"].includes(e.row.kind),
    );
  const head = [
    "Mã",
    "Khách hàng",
    ...(named ? ["Nội dung"] : []),
    "Phụ trách",
    "Trạng thái",
    "Ngày",
    ...(partial ? ["Giá trị hồ sơ"] : []),
    ...(valued ? [partial ? "Phần tính vào" : "Giá trị"] : []),
  ];
  const cells = (e: (typeof found)[number]) => [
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
        <select
          aria-label="Lọc theo nhân viên"
          value={rep}
          onChange={(e) => {
            pick(e.target.value);
            turn(1);
          }}
        >
          <option value="">Mọi nhân viên</option>
          {[...new Set(all.map((e) => e.row.rep).filter(Boolean))].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <select
          aria-label="Sắp xếp"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          <option value="amount">Giá trị giảm dần</option>
          <option value="date">Ngày mới nhất</option>
          <option value="name">Tên khách hàng</option>
        </select>
        <button
          type="button"
          onClick={() => download(name, [head, ...found.map(cells)])}
        >
          CSV
        </button>
      </div>
      {!found.length ? (
        <p>Không có hồ sơ phù hợp.</p>
      ) : (
        <div className="scroll vz-list">
          <table>
            <thead>
              <tr>
                {head.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {found.slice(20 * (now - 1), 20 * now).map((e) => (
                <tr key={e.id}>
                  {cells(e).map((c, i) => (
                    <td key={i}>
                      {i ? (
                        c
                      ) : (
                        <button type="button" onClick={() => open(e.id)}>
                          {c}
                        </button>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={head.length}>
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
  if (!dates.length) return <p>Chưa có dữ liệu.</p>;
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

function Analysis({ entries, money }: { entries: Entry[]; money: boolean }) {
  const m = useSales();
  if (!entries.length) return <p>Chưa có dữ liệu.</p>;
  const group = (name: (r: Row) => string) => {
    const sums = new Map<string, number>();
    for (const e of entries) {
      const r = m.db[e.id];
      if (!r) continue;
      const k = name(r);
      sums.set(k, (sums.get(k) ?? 0) + (money ? e.amount : 1));
    }
    const ranked = [...sums].sort((a, b) => b[1] - a[1]);
    const rest = sum(ranked.slice(5), (x) => x[1]);
    return [
      ...ranked.slice(0, 5),
      ...(rest ? [["Còn lại", rest] as [string, number]] : []),
    ].map(([label, value]) => ({ key: label, label, value }));
  };
  const client = (r: Row) => m.db[resolveCustomer(m.db, r.customer ?? "")];
  return (
    <>
      {(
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
function QuickView({ row, back }: { row: Row; back: () => void }) {
  const m = useSales();
  const [quick, act] = useState<QuickKind>(),
    [extra, open] = useState<"note" | "handoff" | "reject" | "return">();
  const pin = useRecordPin(row);
  const client =
    row.kind === "customer"
      ? row
      : m.db[resolveCustomer(m.db, row.customer ?? "")];
  const owner = row.kind === "deal" ? row : client;
  const next = row.approval?.[row.approved?.length ?? 0];
  const pending =
    row.status === "Chờ duyệt" &&
    next === m.role &&
    row.creator !== m.role &&
    row.sender !== m.role;
  const recording =
    row.recognition === "Đề nghị ghi" &&
    m.leader &&
    m.role !== row.creator &&
    m.role !== row.requested;
  const slug = recordPages[row.kind] ?? "crm-all";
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
        <a className="sx-link" href={m.href(slug, { view: row.id, full: "1" })}>
          Mở trang đầy đủ
        </a>
      </div>
      <Facts
        items={[
          ["Khách hàng", client?.name],
          ["Phụ trách", row.rep || "Chưa giao"],
          ["Trạng thái", row.status || (row.active ? "Theo dõi" : "Ngừng")],
          ["Ngày", vi(row.date)],
          ...(total(row)
            ? ([["Giá trị gồm VAT", cash(total(row))]] as [string, string][])
            : []),
          ["Ghi chú", row.note],
        ]}
      />
      {row.lines?.map((l, i) => (
        <p key={i}>
          {l.sku} · {m.db[l.sku]?.name} × {l.qty}
        </p>
      ))}
      <div className="sx-line">
        {quickLabels.map(([kind, label]) => (
          <button key={kind} type="button" onClick={() => act(kind)}>
            {label}
          </button>
        ))}
        <button type="button" onClick={() => open("note")}>
          Ghi chú
        </button>
        {pin && (
          <button type="button" aria-pressed={pin.on} onClick={pin.toggle}>
            {pin.on ? "Bỏ ghim" : "Ghim lên bàn làm việc"}
          </button>
        )}
        {m.leader && owner && (
          <button type="button" onClick={() => open("handoff")}>
            Bàn giao {owner.kind === "deal" ? "cơ hội" : "khách hàng"}
          </button>
        )}
        {pending && (
          <>
            <button type="button" onClick={() => open("reject")}>
              Trả lại
            </button>
            <button
              type="button"
              className="customer-button primary"
              onClick={() =>
                m.run({ id: row.id, action: "approve" }, "Đã duyệt " + row.id)
              }
            >
              Duyệt
            </button>
          </>
        )}
        {recording && (
          <>
            <button type="button" onClick={() => open("return")}>
              Trả lại đề nghị
            </button>
            <button
              type="button"
              className="customer-button primary"
              onClick={() =>
                m.run(
                  { id: row.id, action: "record" },
                  "Đã ghi doanh số " + row.id,
                )
              }
            >
              Duyệt ghi doanh số
            </button>
          </>
        )}
      </div>
      {quick && (
        <QuickDialog row={row} kind={quick} close={() => act(undefined)} />
      )}
      {extra === "note" && (
        <NoteForm row={row} doc={false} close={() => open(undefined)} />
      )}
      {extra === "handoff" && owner && (
        <Handoff row={owner} close={() => open(undefined)} />
      )}
      {(extra === "reject" || extra === "return") && (
        <Reason
          row={row}
          action={extra}
          title={"Trả lại " + row.id}
          exit={() => open(undefined)}
        />
      )}
    </div>
  );
}
