import { useState, type ReactNode } from "react";
import { useSales } from "../useSales";
import { Facts, Tabs, Timeline, type Column } from "../SalesUI";
import { RecordDialog } from "../record/RecordDialog";
import { Bars, ChartCard, Columns } from "../charts/Charts";
import type { Row } from "../../../lib/crm/sales-model";
import {
  cash,
  descendants,
  monthKey,
  num,
  policyCut,
  productSales,
  quantity,
  short,
  sum,
  tariff,
  total,
  usesPolicy,
  vi,
} from "../../../lib/crm/sales-calc";

function Listing({
  head,
  rows,
  empty,
}: {
  head: string[];
  rows: { key: string; cells: ReactNode[] }[];
  empty: string;
}) {
  if (!rows.length) return <p>{empty}</p>;
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              {r.cells.map((c, i) => (
                <td key={i}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Actions() {
  const m = useSales(),
    r = m.db[m.params.view];
  return m.leader ? (
    <>
      <button type="button" onClick={() => m.set({ edit: "1" })}>
        Sửa
      </button>
      <button type="button" onClick={() => m.set({ op: "toggle" })}>
        {r.active ? "Ngừng" : "Mở lại"}
      </button>
    </>
  ) : null;
}
const facts = (cols: Column[], r: Row) =>
  cols.map(([title, get, fmt]): [string, ReactNode] => [
    title,
    fmt ? fmt(r) : get(r),
  ]);

const categoryTabs = [
  "Thông tin",
  "Hàng hóa",
  "Doanh số",
  "Loại con",
  "Lịch sử",
];
export function CategoryDetail({ row: r, cols }: { row: Row; cols: Column[] }) {
  const m = useSales(),
    section = m.params.section || categoryTabs[0],
    [month, pick] = useState("");
  const within = descendants(m.db, r.id),
    products = m.rows("product").filter((x) => within.has(x.parent ?? "")),
    codes = products.map((x) => x.id),
    children = m.rows("category").filter((x) => x.parent === r.id),
    orders = m.rows("order").filter((o) => o.recorded);
  // The same amounts as the category's sales in the list, one month at a time.
  const during = (o: Row, key: string, skus = codes) =>
    productSales(o, skus, key && key + "-01", key ? key + "-31" : "9999");
  const months = Array.from({ length: 12 }, (_, i) => ({
    key: monthKey(i),
    label: String(i + 1),
    value: sum(orders, (o) => during(o, monthKey(i))),
  }));
  const top = products
    .map((x) => ({
      key: x.id,
      label: x.id,
      note: x.name,
      value: sum(orders, (o) => during(o, month, [x.id])),
    }))
    .filter((x) => x.value)
    .sort((a, b) => b.value - a.value);
  const sold = orders
    .map((o) => ({ o, value: during(o, month) }))
    .filter((x) => x.value)
    .sort((a, b) => b.o.date.localeCompare(a.o.date));
  const when = month ? "Tháng " + Number(month.slice(5)) : "Mọi tháng";
  return (
    <RecordDialog row={r} title={r.name} bar={<Actions />}>
      <Tabs
        names={categoryTabs}
        param="section"
        counts={{ "Hàng hóa": products.length, "Loại con": children.length }}
      />
      {section === "Thông tin" && <Facts items={facts(cols, r)} />}
      {section === "Hàng hóa" && (
        <Listing
          empty="Loại này chưa có mã hàng."
          head={["Mã", "Tên", "Loại", "Giá niêm yết", "Khả dụng", "Tình trạng"]}
          rows={products.map((x) => ({
            key: x.id,
            cells: [
              <a key="a" href={m.href("crm-products", { view: x.id })}>
                {x.id}
              </a>,
              x.name,
              m.db[x.parent ?? ""]?.name,
              cash(tariff(x, m.today)?.price ?? 0),
              num(m.stock(x.id).available) + " " + (x.unit ?? ""),
              x.active ? "Đang bán" : "Ngừng theo dõi",
            ],
          }))}
        />
      )}
      {section === "Doanh số" && (
        <>
          <ChartCard
            title="Doanh số theo tháng"
            unit={"Gồm VAT · " + cash(sum(orders, (o) => during(o, "")))}
            table={{
              head: ["Tháng", "Doanh số"],
              rows: months.map((x) => [x.label, cash(x.value)]),
            }}
          >
            <Columns
              items={months}
              format={short}
              full={cash}
              names={["Doanh số"]}
              onPick={(key) => pick(key === month ? "" : key)}
            />
          </ChartCard>
          <div className="sx-line">
            <b>
              {when} · {cash(sum(sold, (x) => x.value))}
            </b>
            {month && (
              <button type="button" onClick={() => pick("")}>
                Xem mọi tháng
              </button>
            )}
          </div>
          <Bars
            items={top}
            format={cash}
            empty="Không có doanh số trong tháng này."
            onPick={(id) =>
              location.assign(m.href("crm-products", { view: id }))
            }
          />
          <Listing
            empty=""
            head={["Đơn", "Khách hàng", "Ngày", "Phần của loại này"]}
            rows={sold.map(({ o, value }) => ({
              key: o.id,
              cells: [
                <a key="a" href={m.href("crm-orders", { view: o.id })}>
                  {o.id}
                </a>,
                m.db[o.customer ?? ""]?.name,
                vi(o.date),
                cash(value),
              ],
            }))}
          />
        </>
      )}
      {section === "Loại con" && (
        <Listing
          empty="Chưa có loại con."
          head={["Loại hàng", "Số mã", "Doanh số gồm VAT", "Theo dõi"]}
          rows={children.map((x) => ({
            key: x.id,
            cells: [
              <button
                key="a"
                type="button"
                onClick={() => m.set({ view: x.id, section: "" })}
              >
                {x.name}
              </button>,
              ...cols
                .filter(([n]) =>
                  ["Số mã", "Doanh số gồm VAT", "Theo dõi"].includes(n),
                )
                .map(([, get, fmt]) => (fmt ? fmt(x) : get(x))),
            ],
          }))}
        />
      )}
      {section === "Lịch sử" && <Timeline id={r.id} />}
    </RecordDialog>
  );
}

const policyTabs = ["Điều kiện", "Báo giá đã áp", "Lịch sử"];
export function PolicyDetail({ row: r, cols }: { row: Row; cols: Column[] }) {
  const m = useSales(),
    section = m.params.section || policyTabs[0];
  const used = m
    .rows("quote")
    .map((q) => ({
      q,
      lines: (q.lines ?? []).filter((l) => usesPolicy(l, r)),
    }))
    .filter((x) => x.lines.length);
  return (
    <RecordDialog row={r} title={r.name} bar={<Actions />}>
      <Tabs
        names={policyTabs}
        param="section"
        counts={{ "Báo giá đã áp": used.length }}
      />
      {section === "Điều kiện" && (
        <Facts
          items={[
            ...facts(cols, r),
            [
              "Áp cho",
              r.sku
                ? r.sku + " · " + m.db[r.sku]?.name
                : m.db[r.parent ?? ""]?.name || "Toàn bộ hàng hóa",
            ],
            ["Giá trị từ", r.threshold ? cash(r.threshold) : "Không yêu cầu"],
            ["Số lượng từ", r.minQty ? num(r.minQty) : "Không yêu cầu"],
          ]}
        />
      )}
      {section === "Báo giá đã áp" && (
        <Listing
          empty="Chưa có báo giá nào áp chính sách này."
          head={[
            "Báo giá",
            "Khách hàng",
            "Ngày",
            "Trạng thái",
            "Số lượng áp",
            "Đã giảm (chưa VAT)",
            "Giá trị gồm VAT",
          ]}
          rows={used.map(({ q, lines }) => ({
            key: q.id,
            cells: [
              <a key="a" href={m.href("crm-quotes", { view: q.id })}>
                {q.id}
              </a>,
              m.db[q.customer ?? ""]?.name,
              vi(q.date),
              q.status,
              num(sum(lines, quantity)),
              cash(sum(lines, policyCut)),
              cash(total(q)),
            ],
          }))}
        />
      )}
      {section === "Lịch sử" && <Timeline id={r.id} />}
    </RecordDialog>
  );
}
