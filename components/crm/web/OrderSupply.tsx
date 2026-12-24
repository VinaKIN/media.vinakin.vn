import { useSales } from "../useSales";
import { MiniTable } from "../record/CustomerTabs";
import { confirmed, num, quantity, sum, vi } from "../../../lib/crm/sales-calc";
import { lotTab, supplyText } from "../../../lib/crm/lots";
import type { Row } from "../../../lib/crm/sales-model";

// Where the goods of one order come from: the warehouse, or a lot on the way.
export function OrderSupply({ row: r }: { row: Row }) {
  const m = useSales();
  if (["Đã hủy", "Đã giao"].includes(r.status)) return null;
  const lines = (r.lines ?? []).filter(
    (l) => m.db[l.sku]?.nature === "Hàng hóa",
  );
  if (!lines.length) return null;
  const mine = m.way.holds.filter((h) => h.order === r.id),
    missing = m.way.short.filter((s) => s.order === r.id);
  return (
    <>
      <h3>Nguồn hàng</h3>
      <MiniTable
        title="Nguồn hàng của đơn"
        head={[
          "Hàng hóa",
          "#Còn phải giao",
          "Kho " + (r.warehouse || "chưa chọn"),
        ]}
        rows={lines.map((l, i) => ({
          key: l.sku + i,
          cells: [
            l.sku + " · " + m.db[l.sku].name,
            num(quantity(l) - (l.delivered ?? 0)),
            supplyText(m.stock, m.way, l.sku, r.warehouse, m.today),
          ],
        }))}
        empty=""
      />
      {mine.map((h) => (
        <p key={h.lot + h.sku} className="sx-line">
          <span>
            Đang giữ {num(h.qty)} {h.sku} trên lô {h.lot}, dự kiến về{" "}
            {vi(m.db[h.lot]?.eta)}.
          </span>
          <a
            className="sx-link"
            href={m.href("crm-products", { tab: lotTab, view: h.lot })}
          >
            Mở lô
          </a>
        </p>
      ))}
      {confirmed(r) && missing.length > 0 && (
        <p className="gold" role="status">
          Còn thiếu {num(sum(missing, (s) => s.qty))} chưa có lô nào đáp ứng.
          Lập yêu cầu mua hàng.
        </p>
      )}
    </>
  );
}
