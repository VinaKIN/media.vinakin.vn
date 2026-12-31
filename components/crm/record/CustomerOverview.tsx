import { ProjectPhotos } from "../../../shared/ui/ProjectPhotos";
import { photoKey } from "../../../shared/ui/project-photo";
import { Interests } from "../studio/Conversation";
import { useState, type ReactNode } from "react";
import { Mark } from "../Mark";
import { Journey, Attention, CustomerVisuals } from "./Journey";
import { useSales } from "../useSales";
import { Columns } from "../charts/Charts";
import { isOpenTask, type Row } from "../../../lib/crm/sales-model";
import { toneOf } from "../../../lib/crm/tone";
import {
  cash,
  debt,
  netTotal,
  num,
  overpaid,
  period,
  ratio,
  short,
  stats,
  sum,
  total,
  vi,
} from "../../../lib/crm/sales-calc";
import {
  customerChecks,
  figuresOf,
  goodsOf,
  lackData,
  purchaseLine,
  recordsOf,
  yearSales,
  type Figures,
} from "../../../lib/crm/customer-360";
import { Merge } from "./MenuDialogs";
import { activitiesOf, activityTab, notesOf, noteTab } from "./RecordTabs";
import { creditUse, MiniTable, Status } from "./CustomerTabs";

const spans = ["Tháng", "Quý", "Năm", "Tất cả"];
const spanNames: Record<string, string> = {
  Tháng: "Tháng này",
  Quý: "Quý này",
  Năm: "Năm nay",
};

export function Tile({
  label,
  value,
  children,
  tone,
}: {
  label: string;
  value: string;
  children?: ReactNode;
  tone?: "red";
}) {
  return (
    <div className="cx-tile" data-tone={tone ? "late" : toneOf(label, value)}>
      <span>{label}</span>
      <strong className={tone}>{value}</strong>
      {children && <small>{children}</small>}
    </div>
  );
}

// The four headline figures, shared with the care view.
export function CustomerTiles({ r, overview }: { r: Row; overview?: boolean }) {
  const m = useSales(),
    f = figuresOf(m.db, r, m.today);
  return (
    <div className="cx-tiles">
      {overview ? (
        <Tile
          label="Cơ hội đang mở"
          value={num(
            recordsOf(m.db, r, "deal").filter((d) => d.status === "Đang mở")
              .length,
          )}
        >
          {num(f.count)} đơn đã xác nhận
        </Tile>
      ) : (
        <Tile label="Số đơn" value={num(f.count)}>
          {f.count
            ? "Trung bình " + short(Math.round(f.ordered / f.count)) + "/đơn"
            : "Chưa có đơn xác nhận"}
        </Tile>
      )}
      <Tile label="Doanh số đã ghi" value={short(f.sales)}>
        Gồm VAT, đã trừ hàng trả
      </Tile>
      <Tile label="Đã thu" value={short(f.collected)}>
        {f.ordered ? ratio(f.collected, f.ordered) + " giá trị đơn" : "—"}
      </Tile>
      <Tile
        label="Công nợ"
        value={short(f.debt)}
        tone={f.late || f.overLimit ? "red" : undefined}
      >
        {f.late ? "Quá hạn " + short(f.late) + " · " : ""}
        {creditUse(r, f.debt)}
      </Tile>
    </div>
  );
}

function Checks({ r }: { r: Row }) {
  const m = useSales(),
    [merge, open] = useState(false);
  const items = r.active && !r.mergedInto ? customerChecks(m.db, r) : [];
  if (!items.length) return null;
  return (
    <details className="cx-check" open>
      <summary>Thông tin cần kiểm tra · {items.length} mục</summary>
      <ul>
        {items.map((x) => (
          <li key={x.key}>
            {x.twin ? (
              <a href={m.href("crm-customers", { view: x.twin })}>{x.text}</a>
            ) : (
              x.text
            )}
          </li>
        ))}
      </ul>
      <div className="sx-line">
        <button type="button" onClick={() => m.set({ edit: "1" })}>
          Bổ sung thông tin
        </button>
        {m.leader && items.some((x) => x.twin) && (
          <button type="button" onClick={() => open(true)}>
            Kiểm tra trùng và gộp
          </button>
        )}
      </div>
      {merge && <Merge row={r} close={() => open(false)} />}
    </details>
  );
}

export function Rhythm({ f }: { f: Figures }) {
  const m = useSales(),
    line = purchaseLine(f, m.today);
  if (!line) return <p>Chưa có đơn xác nhận nên chưa tính được nhịp mua.</p>;
  const late = !!f.next && f.next < m.today;
  return (
    <>
      <div className="cx-tiles">
        <Tile
          label="Nhịp mua"
          value={f.every ? num(f.every) + " ngày/lần" : lackData}
        >
          {num(f.visits)} ngày có mua
        </Tile>
        <Tile label="Chưa mua" value={num(f.idle) + " ngày"}>
          Lần cuối {vi(f.last)}
        </Tile>
        <Tile
          label="Dự kiến mua lại"
          value={f.next ? vi(f.next) : lackData}
          tone={late ? "red" : undefined}
        >
          {late ? "Đã qua ngày dự kiến" : "Lần cuối cộng nhịp mua"}
        </Tile>
        <Tile
          label="Nguy cơ ngừng mua"
          value={f.risk}
          tone={f.risk === "Cao" ? "red" : undefined}
        >
          {f.every
            ? "Bằng " + num(f.idle / f.every) + " lần nhịp mua"
            : "Cần ít nhất 2 ngày mua"}
        </Tile>
      </div>
      <div
        className="cx-line"
        role="img"
        aria-label={
          "Các ngày mua: " +
          f.dates.map((d) => vi(d)).join(", ") +
          (f.next ? ". Dự kiến mua lại " + vi(f.next) : "")
        }
      >
        <span className="cx-rail" />
        {line.marks.map((x) => (
          <i key={x.day} style={{ left: x.at + "%" }} title={vi(x.day)} />
        ))}
        <b style={{ left: line.today + "%" }} title="Hôm nay" />
        {line.next !== undefined && (
          <em style={{ left: line.next + "%" }} title={vi(f.next)} />
        )}
      </div>
      <p className="cx-keys">
        <span className="cx-k-buy">Ngày mua, từ {vi(f.first)}</span>
        <span className="cx-k-now">Hôm nay</span>
        {f.next && <span className="cx-k-next">Dự kiến mua lại</span>}
      </p>
      <small>
        Theo quy tắc: quá một nhịp mua là Trung bình, quá hai nhịp là Cao. Chưa
        đủ 30 ngày từ lần mua cuối thì luôn là Thấp.
      </small>
    </>
  );
}

export function QuickStats({ f, close }: { f: Figures; close?: () => void }) {
  const m = useSales(),
    span = spans.includes(m.params.span) ? m.params.span : "Năm";
  const { from, to } =
    span === "Tất cả"
      ? { from: "", to: "9999" }
      : period(m.today, { period: span });
  const s = stats(f.sold, from, to, m.today),
    goods = goodsOf(m.db, f.sold, from, to),
    credit = sum(f.sold, overpaid);
  return (
    <section>
      <div className="section-title">
        <h3>
          <Mark of="Thống kê nhanh" />
          Thống kê nhanh
        </h3>
        <select
          aria-label="Kỳ thống kê"
          value={span}
          onChange={(e) => m.set({ span: e.target.value })}
        >
          {spans.map((x) => (
            <option key={x} value={x}>
              {spanNames[x] ?? x}
            </option>
          ))}
        </select>
      </div>
      <div className="cx-tiles">
        <Tile label="Đơn đặt" value={num(s.count)}>
          Giá trị {short(s.ordered)}
        </Tile>
        <Tile label="Doanh số" value={short(s.sales)}>
          Theo ngày ghi doanh số
        </Tile>
        <Tile label="Đã thu" value={short(s.paid)}>
          Theo ngày thu tiền
        </Tile>
        <Tile label="Còn nợ" value={short(s.debt)}>
          Của các đơn đặt trong kỳ
        </Tile>
      </div>
      {!!credit && <p className="gold">Khách đang trả thừa {cash(credit)}.</p>}
      <MiniTable
        title="Hàng có doanh số cao nhất trong kỳ"
        head={["Hàng có doanh số cao nhất", "#Số lượng", "#Doanh số"]}
        empty="Không có hàng mua trong kỳ này. Chọn kỳ dài hơn để xem."
        rows={goods.slice(0, 5).map((g) => ({
          key: g.sku,
          cells: [
            <a key="p" href={m.href("crm-products", { view: g.sku })}>
              {m.db[g.sku]?.name} · {g.sku}
            </a>,
            num(g.qty) + " " + (m.db[g.sku]?.unit ?? ""),
            cash(g.value),
          ],
        }))}
      />
      {goods.length > 5 && (
        <button
          type="button"
          onClick={() => {
            close?.();
            m.set({ section: "Bán hàng", part: "Hàng đã mua" });
          }}
        >
          Xem đủ hàng đã mua
        </button>
      )}
    </section>
  );
}

export function DebtWarning({ r }: { r: Row }) {
  const m = useSales(),
    f = figuresOf(m.db, r, m.today);
  if (!f.overLimit && !f.overDays) return null;
  return (
    <p className="red" role="status">
      {[
        f.overLimit && "Nợ vượt hạn mức " + cash(f.debt - r.credit!),
        f.overDays && "Có đơn nợ quá " + num(r.days!) + " ngày",
      ]
        .filter(Boolean)
        .join(" · ")}
    </p>
  );
}

export function YearSales({ f }: { f: Figures }) {
  const m = useSales();
  return (
    <section className="cx-chart">
      <h3>
        <Mark of="Doanh số 12 tháng gần nhất" />
        Doanh số 12 tháng gần nhất
      </h3>
      {f.count ? (
        <Columns
          items={yearSales(f.sold, m.today).map((x) => ({
            key: "T" + Number(x.key.slice(5)),
            label: x.label,
            value: x.value,
            note: x.count + " đơn",
            now: x.key === m.today.slice(0, 7),
          }))}
          format={short}
          full={cash}
        />
      ) : (
        <p>Chưa có doanh số để vẽ biểu đồ.</p>
      )}
    </section>
  );
}

export function RecentOrders({ r }: { r: Row }) {
  const m = useSales(),
    orders = recordsOf(m.db, r, "order");
  return (
    <section>
      <div className="section-title">
        <h3>
          <Mark of="Đơn hàng gần đây" />
          Đơn hàng gần đây
        </h3>
        {orders.length > 5 && (
          <button
            type="button"
            onClick={() => m.set({ section: "Bán hàng", part: "Đơn hàng" })}
          >
            Xem đủ {orders.length} đơn
          </button>
        )}
      </div>
      <MiniTable
        title="Đơn hàng gần đây"
        head={["Mã", "Ngày", "#Giá trị", "#Còn nợ", "Trạng thái"]}
        empty="Chưa có đơn hàng."
        rows={orders.slice(0, 5).map((o) => ({
          key: o.id,
          cells: [
            <a key="p" href={m.href("crm-orders", { view: o.id })}>
              {o.id}
            </a>,
            vi(o.date),
            cash(netTotal(o)),
            cash(debt(o)),
            <Status key="s" value={o.status} />,
          ],
        }))}
      />
    </section>
  );
}

// The right-hand column of every record page. Pages other than the customer's
// also show what was logged for the company but not for this record.
export function Feed({ r, client }: { r: Row; client?: Row }) {
  const m = useSales(),
    all = activitiesOf(m, r),
    company = client
      ? activitiesOf(m, client).filter((a) => !all.includes(a))
      : [],
    owner =
      r.kind === "customer" ? r : r.kind === "contact" ? client : undefined,
    todo = all.filter(isOpenTask).reverse(),
    done = all.filter((a) => a.status === "Hoàn thành"),
    deals = owner
      ? recordsOf(m.db, owner, "deal").filter((d) => d.status === "Đang mở")
      : [],
    pinned = notesOf(m, r).slice(0, 2);
  const more = (section: string, label: string) => (
    <button type="button" onClick={() => m.set({ section })}>
      {label}
    </button>
  );
  const entry = (a: Row) => (
    <a
      key={a.id}
      className="sx-event"
      href={m.href("crm-activities", { view: a.id })}
    >
      <b>
        {a.group} · {a.name}
      </b>
      <small>
        {vi(a.date)} {a.time}
        {a.status === "Hoàn thành"
          ? " · Hoàn thành"
          : a.date < m.today
            ? " · Quá hạn"
            : ""}
        {a.result ? " · " + a.result : ""}
      </small>
    </a>
  );
  return (
    <div className="cx-side">
      {(r.kind === "customer" || r.kind === "deal") && <Attention row={r} />}
      <section>
        <h3>
          <Mark of="Việc sắp tới" />
          Việc sắp tới
        </h3>
        {todo.slice(0, 3).map(entry)}
        {!todo.length && <p>Chưa có việc nào.</p>}
      </section>
      <section>
        <h3>
          <Mark of="Hoạt động gần đây" />
          Hoạt động gần đây
        </h3>
        {done.slice(0, 4).map(entry)}
        {!done.length && <p>Chưa có hoạt động đã hoàn thành.</p>}
        {all.length > 0 && more(activityTab, "Xem đủ hoạt động")}
      </section>
      {!!company.length && (
        <section>
          <h3>
            <Mark of="Hoạt động chung của" />
            Hoạt động chung của {client!.name}
          </h3>
          {/* Nearest open work first, then what was done last. */}
          {company.filter(isOpenTask).reverse().slice(0, 3).map(entry)}
          {company
            .filter((a) => a.status === "Hoàn thành")
            .slice(0, 3)
            .map(entry)}
        </section>
      )}
      {owner && (
        <section>
          <h3>
            <Mark of="Cơ hội đang mở" />
            Cơ hội đang mở
          </h3>
          {deals.map((d) => (
            <a
              key={d.id}
              className="sx-event"
              href={m.href("crm-deals", { view: d.id })}
            >
              <b>
                {d.id} · {short(total(d))}
              </b>
              <small>
                {d.note || d.name} · hẹn {vi(d.next)}
              </small>
            </a>
          ))}
          {!deals.length && <p>Không có cơ hội đang mở.</p>}
        </section>
      )}
      <section>
        <h3>
          <Mark of="Ghi chú mới" />
          Ghi chú mới
        </h3>
        {pinned.map((n) => (
          <div key={n.id} className="sx-event">
            <span>{n.note}</span>
            <small>
              {n.pinned ? "Đã ghim · " : ""}
              {vi(n.date)}
            </small>
          </div>
        ))}
        {!pinned.length && <p>Chưa có ghi chú.</p>}
        {more(noteTab, pinned.length ? "Xem ghi chú" : "Thêm ghi chú")}
      </section>
    </div>
  );
}

export function CustomerOverview({ r }: { r: Row }) {
  const m = useSales(),
    f = figuresOf(m.db, r, m.today);
  const create = (
    slug: "crm-deals" | "crm-quotes" | "crm-activities",
    label: string,
  ) => (
    <a className="sx-link" href={m.href(slug, { view: "new", from: r.id })}>
      {label}
    </a>
  );
  return (
    <div className="cx-overview">
      <Journey key={r.id} row={r} />
      <div className="cx-main">
        <p className="cx-contact">
          {[r.phone, r.email, r.address || r.city, r.rep || "Chưa giao"]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <DebtWarning r={r} />
        <CustomerTiles r={r} overview />
        <Checks r={r} />
        {r.active && (
          <div className="sx-line">
            {recordsOf(m.db, r, "deal").length > 0 &&
              create("crm-deals", "Tạo cơ hội")}
            {m.role !== "director" && create("crm-quotes", "Lập báo giá")}
            {create("crm-activities", "Tạo việc")}
          </div>
        )}
        {f.count > 0 && <YearSales f={f} />}
        <CustomerVisuals customer={r} />
        <ProjectPhotos albumKey={photoKey(["sales", m.role, m.previewProfile || m.sellerRep || "local", r.kind, r.id])} />
          <Interests customer={r} />
        {f.count > 0 && (
          <section>
            <h3>
              <Mark of="Nhịp mua" />
              Nhịp mua
            </h3>
            <Rhythm f={f} />
          </section>
        )}
        <details>
          <summary>Thống kê nhanh và hàng bán theo kỳ</summary>
          <QuickStats f={f} />
        </details>
        <RecentOrders r={r} />
      </div>
      <Feed r={r} />
    </div>
  );
}
