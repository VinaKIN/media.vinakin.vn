import { useState } from "react";
import { useSales } from "../useSales";
import { Dialog, Facts } from "../SalesUI";
import { Listing } from "./Listing";
import type { Row } from "../../../lib/crm/sales-model";
import {
  cash,
  debt,
  num,
  quantity,
  total,
  totals,
  vi,
} from "../../../lib/crm/sales-calc";
import { titles } from "../../../lib/group/model";
import { approvalLevels, compareQuotes } from "../../../lib/crm/quote";

export const quoteTabs = {
  versions: "Phiên bản & so sánh",
  approval: "Phê duyệt",
  orders: "Đơn liên quan",
};

export function Versions({
  row: r,
  versions,
  state,
}: {
  row: Row;
  versions: Row[];
  state: (r: Row) => string;
}) {
  const m = useSales(),
    ordered = versions
      .slice()
      .sort((a, b) => (a.version ?? 1) - (b.version ?? 1)),
    others = ordered.filter((x) => x.id !== r.id),
    // The version just before this one, or the next one for the first.
    usual =
      others.filter((x) => (x.version ?? 1) < (r.version ?? 1)).at(-1) ??
      others[0];
  const [picked, pick] = useState("");
  const other = others.find((x) => x.id === picked) ?? usual;
  const cell = (x?: ReturnType<typeof compareQuotes>[number]["before"]) =>
    x
      ? num(quantity(x.line)) +
        " × " +
        cash(x.line.price) +
        (x.line.discount ? " · CK " + x.line.discount + "%" : "")
      : "—";
  const signed = (n: number) =>
    n ? (n > 0 ? "Tăng " : "Giảm ") + cash(Math.abs(n)) : "0 đ";
  return (
    <>
      <Listing
        empty=""
        head={["Phiên bản", "Trạng thái", "Ngày", "Tổng gồm VAT", "Chiết khấu"]}
        rows={ordered.map((v) => ({
          key: v.id,
          cells: [
            v.id === r.id ? (
              <b key="a">{v.id} · đang xem</b>
            ) : (
              <button
                key="a"
                type="button"
                onClick={() => m.set({ view: v.id })}
              >
                {v.id}
              </button>
            ),
            state(v),
            vi(v.date),
            cash(total(v)),
            (v.discount || 0) + "%",
          ],
        }))}
      />
      {!other ? (
        <p>
          Báo giá mới có một phiên bản. Bấm “Tạo phiên bản” sau khi gửi khách để
          sửa và so sánh.
        </p>
      ) : (
        <>
          <label className="sx-line">
            So {r.id} với
            <select value={other.id} onChange={(e) => pick(e.target.value)}>
              {others.map((x) => (
                <option key={x.id}>{x.id}</option>
              ))}
            </select>
          </label>
          <Listing
            empty="Hai phiên bản không có dòng hàng."
            head={["Hàng hóa", "Thay đổi", other.id, r.id, "Chênh gồm VAT"]}
            rows={compareQuotes(other, r).map((x) => ({
              key: x.key,
              cells: [
                x.sku + " · " + (m.db[x.sku]?.name ?? ""),
                x.change,
                cell(x.before),
                cell(x.after),
                signed(x.gap),
              ],
            }))}
          />
          <p>
            <b>
              Tổng: {cash(total(other))} → {cash(total(r))} ·{" "}
              {signed(total(r) - total(other))}
            </b>
          </p>
        </>
      )}
    </>
  );
}

export function ApprovalSteps({ row: r }: { row: Row }) {
  const rate = totals(r.lines ?? [], r.discount).rate,
    levels = approvalLevels(r),
    limit = (n?: number | null) =>
      n === null || n === undefined ? "Chưa đặt" : num(n) + "%";
  return (
    <>
      <Facts
        items={[
          ["Chiết khấu thêm", num(rate) + "%"],
          ["Người lập", r.creator && titles[r.creator]],
          ["Người trình", r.sender && titles[r.sender]],
          ["Ngưỡng QLKD lúc trình", r.sender && limit(r.limits?.manager)],
          ["Ngưỡng Giám đốc lúc trình", r.sender && limit(r.limits?.director)],
          ["Lý do gần nhất", r.reason],
        ]}
      />
      <Listing
        head={["Cấp", "Người duyệt", "Kết quả"]}
        empty={
          r.sender
            ? "Chiết khấu trong ngưỡng nên không cần cấp nào duyệt."
            : "Chưa trình duyệt. Khi trình, hệ thống tính cấp duyệt theo chiết khấu thêm."
        }
        rows={levels.map((x, i) => ({
          key: x.role,
          cells: [String(i + 1), titles[x.role], x.state],
        }))}
      />
    </>
  );
}

export function LinkedOrders({ versions }: { versions: Row[] }) {
  const m = useSales(),
    ids = new Set(versions.map((v) => v.id));
  return (
    <Listing
      empty="Chưa có đơn từ báo giá này. Đơn được tạo sau khi khách đồng ý."
      head={["Đơn", "Từ báo giá", "Ngày", "Trạng thái", "Giá trị", "Còn nợ"]}
      rows={m
        .rows("order")
        .filter((o) => ids.has(o.quote ?? ""))
        .map((o) => ({
          key: o.id,
          cells: [
            <a key="a" href={m.href("crm-orders", { view: o.id })}>
              {o.id}
            </a>,
            o.quote,
            vi(o.date),
            o.status,
            cash(total(o)),
            cash(debt(o)),
          ],
        }))}
    />
  );
}

// Preview first, then the browser's own print window.
export function PrintQuote({ row: r }: { row: Row }) {
  const m = useSales(),
    full = m.params.template === "full";
  const x = totals(r.lines ?? [], r.discount);
  return (
    <Dialog
      wide
      title={"In báo giá " + r.id}
      onClose={() => m.set({ op: "", template: "" })}
      bar={
        <button type="button" onClick={() => window.print()}>
          In A4
        </button>
      }
    >
      <div className="sx-tabs" role="group" aria-label="Mẫu in">
        {["Rút gọn", "Đầy đủ"].map((name, i) => (
          <button
            key={name}
            type="button"
            aria-pressed={full === !!i}
            onClick={() => m.set({ template: i ? "full" : "" }, true)}
          >
            {name}
          </button>
        ))}
      </div>
      <section className="sx-document sx-paper">
        <h3>VinaKIN Group · Báo giá {r.id}</h3>
        <p>
          Khách hàng: {m.db[r.customer ?? ""]?.name}
          <br />
          Ngày {vi(r.date)}
          {r.until ? " · Hiệu lực đến " + vi(r.until) : ""}
          {full && r.rep ? " · Phụ trách " + r.rep : ""}
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Hàng hóa</th>
                {full && <th>Kích thước</th>}
                <th>Số lượng</th>
                <th>Đơn giá</th>
                {full && <th>Giảm</th>}
                {full && <th>VAT</th>}
                {full && <th>Bảo hành</th>}
                <th>Thành tiền gồm VAT</th>
              </tr>
            </thead>
            <tbody>
              {r.lines?.map((l, i) => {
                const p = m.db[l.sku];
                return (
                  <tr key={i}>
                    <td>
                      {l.sku} · {p?.name}
                      {full && p?.color ? " · " + p.color : ""}
                    </td>
                    {full && (
                      <td>
                        {l.width ? l.width + " × " + l.height + " mm" : "—"}
                      </td>
                    )}
                    <td>
                      {num(quantity(l))} {p?.unit}
                    </td>
                    <td>{cash(l.price)}</td>
                    {full && <td>{l.discount}%</td>}
                    {full && <td>{l.vat}%</td>}
                    {full && (
                      <td>{p?.warranty ? p.warranty + " tháng" : "—"}</td>
                    )}
                    <td>{cash(x.breakdown[i].amount)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Facts
          items={[
            ...(full
              ? ([
                  ["Chiết khấu toàn đơn", (r.discount || 0) + "%"],
                  ["Trước thuế", cash(x.net)],
                  ["VAT", cash(x.tax)],
                ] as [string, string][])
              : []),
            [
              "Tổng gồm VAT",
              <strong className="amount" key="vat">
                {cash(x.amount)}
              </strong>,
            ],
          ]}
        />
        {full && (
          <>
            <h4>Điều khoản</h4>
            <ul>
              <li>
                Báo giá có hiệu lực{" "}
                {r.until ? "đến " + vi(r.until) : "theo thỏa thuận"}.
              </li>
              <li>Thời hạn bảo hành theo từng mã hàng, tính từ ngày giao.</li>
              {[
                ...new Set(
                  (r.lines ?? [])
                    .map((l) => m.db[l.sku]?.terms)
                    .filter((t): t is string => !!t),
                ),
              ].map((t) => (
                <li key={t}>{t}</li>
              ))}
              <li>Thanh toán và giao hàng theo xác nhận đơn hàng.</li>
            </ul>
          </>
        )}
        {r.note && <p>Ghi chú: {r.note}</p>}
        <div className="sx-print">Dữ liệu giả định</div>
      </section>
    </Dialog>
  );
}
