import { useState } from "react";
import { useSales } from "../useSales";
import { Tabs } from "../SalesUI";
import { type Row } from "../../../lib/crm/sales-model";
import {
  cash,
  debt,
  netTotal,
  num,
  short,
  vi,
} from "../../../lib/crm/sales-calc";
import { figuresOf, recordsOf } from "../../../lib/crm/customer-360";
import { QuickDialog, quickLabels, type QuickKind } from "./QuickActions";
import { Activities, activitiesOf, Notes, notesOf } from "./RecordTabs";
import { CustomerContacts, MiniTable, Status } from "./CustomerTabs";
import { CustomerTiles } from "./CustomerOverview";

// The list stays on the left; the chosen customer is worked on at the right.
export function CustomerCare({ rows }: { rows: Row[] }) {
  const m = useSales();
  const [id, pick] = useState(""),
    [quick, act] = useState<QuickKind>();
  const row = rows.find((r) => r.id === id) ?? rows[0];
  if (!row) return null;
  const f = figuresOf(m.db, row, m.today),
    orders = recordsOf(m.db, row, "order");
  const counts = {
    "Hoạt động": activitiesOf(m, row).length,
    "Mua hàng": orders.length,
    "Liên hệ": recordsOf(m.db, row, "contact").length,
    "Ghi chú": notesOf(m, row).length,
  };
  const names = Object.keys(counts),
    peek = names.includes(m.params.peek) ? m.params.peek : names[0];
  return (
    <div className="sx-care cx-care">
      <div className="scroll cx-table cx-pick">
        <table>
          <caption className="sx-sr">Chọn khách để chăm sóc</caption>
          <thead>
            <tr>
              <th>Khách hàng</th>
              <th>Điện thoại</th>
              <th className="sx-number">Số đơn</th>
              <th className="sx-number">Doanh số</th>
              <th className="sx-number">Chưa mua</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const x = figuresOf(m.db, r, m.today);
              return (
                <tr
                  key={r.id}
                  className={r.id === row.id ? "cx-on" : undefined}
                  onClick={() => pick(r.id)}
                >
                  <td>
                    <button type="button" aria-pressed={r.id === row.id}>
                      {r.name}
                      <small>{r.id}</small>
                    </button>
                  </td>
                  <td>{r.phone || "—"}</td>
                  <td className="sx-number">{num(x.count)}</td>
                  <td className="sx-number">{short(x.sales)}</td>
                  <td className="sx-number">
                    {x.last ? num(x.idle) + " ngày" : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <section className="panel sx-stack" aria-label={"Chăm sóc " + row.name}>
        <div className="section-title">
          <h3>
            {row.name} · {row.id}
          </h3>
          <button type="button" onClick={() => m.set({ view: row.id })}>
            Mở hồ sơ
          </button>
        </div>
        <small>
          {[row.phone, row.email, row.city, row.rep || "Chưa giao"]
            .filter(Boolean)
            .join(" · ")}
        </small>
        <div className="sx-quick">
          {quickLabels.map(([kind, label]) => (
            <button key={kind} type="button" onClick={() => act(kind)}>
              {label}
            </button>
          ))}
        </div>
        <CustomerTiles r={row} />
        <small>
          Dự kiến mua lại: {f.next ? vi(f.next) : "Chưa đủ dữ liệu"} · Nguy cơ
          ngừng mua: {f.risk}
        </small>
        <Tabs names={names} param="peek" counts={counts} />
        {peek === "Mua hàng" ? (
          <MiniTable
            title="Đơn hàng"
            head={["Mã", "Ngày", "#Giá trị", "#Còn nợ", "Trạng thái"]}
            empty="Chưa có đơn hàng."
            rows={orders.map((o) => ({
              key: o.id,
              cells: [
                <a key="o" href={m.href("crm-orders", { view: o.id })}>
                  {o.id}
                </a>,
                vi(o.date),
                cash(netTotal(o)),
                cash(debt(o)),
                <Status key="s" value={o.status} />,
              ],
            }))}
          />
        ) : peek === "Liên hệ" ? (
          <CustomerContacts r={row} />
        ) : peek === "Ghi chú" ? (
          <Notes row={row} />
        ) : (
          <Activities row={row} />
        )}
      </section>
      {quick && (
        <QuickDialog row={row} kind={quick} close={() => act(undefined)} />
      )}
    </div>
  );
}
