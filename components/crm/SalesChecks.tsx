import { cash, debt, num, total } from "../../lib/crm/sales-calc";
import {
  askingRelease,
  recheckRelease,
  creditReviewer,
  creditStatus,
  customerWork,
  exposure,
  pendingProductOrders,
} from "../../lib/crm/sales-links";
import { titles } from "../../lib/group/model";
import type { Row } from "../../lib/crm/sales-model";
import { Facts } from "./SalesUI";
import { useSales } from "./useSales";
export function Handover({ row }: { row: Row }) {
  const { db } = useSales(),
    w = customerWork(db, row.id);
  return (
    <section className="sx-stack sx-box">
      <h3>Bàn giao · {row.name}</h3>
      <p>
        Khi đổi người phụ trách, chuyển cùng khách hàng {w.contacts.length} liên
        hệ, {w.deals.length} cơ hội mở, {w.tasks.length} việc chưa xong,{" "}
        {w.quotes.length} báo giá và {w.drafts.length} đơn chưa xác nhận.
      </p>
      <p>
        Người nhận xem được lịch sử và theo dõi {cash(w.debt)} còn phải thu. Các
        đơn đã xác nhận giữ người được tính doanh số.
      </p>
    </section>
  );
}
export function StopCheck({ row }: { row: Row }) {
  const { db, leader } = useSales();
  if (!row.active) return null;
  if (row.kind === "product") {
    const orders = pendingProductOrders(db, row.id);
    return orders.length ? (
      <section className="sx-stack sx-box">
        <p>
          {orders.length} đơn chưa giao hết ·{" "}
          {orders.map((o) => o.id).join(", ")}. Đơn đã xác nhận vẫn được giao.
        </p>
        {leader && (
          <label>
            <input type="checkbox" required name="confirmStop" /> Xác nhận ngừng
            bán mới
          </label>
        )}
      </section>
    ) : null;
  }
  if (row.kind !== "customer") return null;
  const w = customerWork(db, row.id);
  return (
    <section className="sx-stack sx-box">
      <Facts
        items={[
          ["Đơn chưa xong", w.pending.length],
          ["Còn nợ", cash(w.debt)],
          ["Cơ hội mở", w.deals.length],
          ["Việc chưa xong", w.tasks.length],
        ]}
      />
      {!!(w.pending.length || w.debt) && (
        <p className="red">
          Chưa thể ngừng theo dõi. Cần xử lý hết đơn và công nợ.
        </p>
      )}
    </section>
  );
}
export function Exposure({
  customer,
  amount,
  approved = false,
  self,
}: {
  customer: string;
  amount: number;
  approved?: boolean;
  self?: string;
}) {
  const m = useSales();
  if (m.db[customer]?.kind !== "customer") return null;
  const x = exposure(m.db, customer, amount, m.today, self),
    over = x.limit ? ((x.projected - x.limit) * 100) / x.limit : 0;
  return (
    <section className="sx-box sx-stack" aria-label="Kiểm tra công nợ">
      <Facts
        items={[
          ["Nợ hiện tại", cash(x.current)],
          ["Nợ sau đơn", cash(x.projected)],
          ["Hạn mức", x.limit === undefined ? "Chưa thiết lập" : cash(x.limit)],
          ...(over > 0
            ? [["Vượt hạn mức", num(over) + "%"] as [string, string]]
            : []),
          ["Nợ quá hạn", cash(x.overdue)],
          ...(x.oldest > 0
            ? [["Quá hạn lâu nhất", x.oldest + " ngày"] as [string, string]]
            : []),
        ]}
      />
      {x.required && (
        <small>
          Áp dụng ngưỡng duyệt theo cấu hình đang hiệu lực của dữ liệu giả định.
        </small>
      )}
      {x.missingLimit && (
        <p className="red">
          Chưa có hạn mức bán chịu. Có thể lưu nháp. Cần Kế toán đặt hạn mức
          trước khi xác nhận.
        </p>
      )}
      {!x.missingLimit && x.required && !approved && (
        <p className="red">
          Vượt hạn mức hoặc có nợ quá hạn. Có thể lưu nháp. Cần{" "}
          {titles[x.level]} duyệt ngoại lệ trước khi xác nhận đơn.
        </p>
      )}
    </section>
  );
}
export function Credit({ row }: { row: Row }) {
  const m = useSales(),
    a = row.creditApproval,
    reviewer = creditReviewer(m.db, row, m.today);
  const review = askingRelease(row) || recheckRelease(m.db, row, m.today);
  const open =
    ["Nháp", "Chờ duyệt", "Đã duyệt", "Trả lại"].includes(row.status) ||
    review;
  const pending =
    open &&
    m.db[row.customer!]?.credit !== undefined &&
    creditStatus(m.db, row, m.today).pending;
  return (
    <>
      {open && (
        <Exposure
          customer={row.customer!}
          amount={review ? debt(row) : total(row)}
          approved={!pending}
          self={row.id}
        />
      )}
      {a && (
        <section className="sx-stack sx-box">
          <b>
            {titles[a.by]} đã duyệt ngoại lệ ·{" "}
            {new Date(a.at).toLocaleString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
            })}
          </b>
          <p>{a.reason}</p>
          <p>
            Khi duyệt · Nợ {cash(a.current)} · Sau đơn {cash(a.projected)} · Hạn
            mức {a.limit === undefined ? "Chưa thiết lập" : cash(a.limit)} · Quá
            hạn {cash(a.overdue)}
          </p>
        </section>
      )}
      {pending && (
        <p className="gold">
          Cần {titles[reviewer]} duyệt {a ? "lại " : ""}ngoại lệ công nợ.
        </p>
      )}
      {pending && row.status !== "Trả lại" && m.role === reviewer && (
        <button type="button" onClick={() => m.set({ op: "approveCredit" })}>
          Duyệt ngoại lệ công nợ
        </button>
      )}
    </>
  );
}
