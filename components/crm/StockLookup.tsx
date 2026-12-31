import { useState, type KeyboardEvent, type RefCallback } from "react";
import { Search } from "lucide-react";
import { useSales } from "./useSales";
import { buyers, warehouses, type Row } from "../../lib/crm/sales-model";
import { cash, num, price, sum } from "../../lib/crm/sales-calc";
import { draftQuotes, findGoods } from "../../lib/crm/quick-find";

// Prices and stock by code, warehouse and category. On the top bar it leads to
// a quote; inside the form of a quote it adds straight to that quote.
export function StockLookup({
  onAdd,
  field,
}: {
  onAdd?: (sku: string) => void;
  field?: RefCallback<HTMLInputElement>;
}) {
  const m = useSales();
  const [q, type] = useState(""),
    [group, choose] = useState(""),
    [place, put] = useState(""),
    [category, sort] = useState(""),
    [open, show] = useState("");
  const low = (p: Row) =>
    p.nature === "Hàng hóa" && m.stock(p.id).available < (p.minStock ?? 0);
  const goods = findGoods(m.db, q, category),
    asked = !!(q.trim() || category || place);
  const rows = !asked
    ? goods.filter(low)
    : place && !q.trim()
      ? goods.filter((p) => {
          const s = m.stock(p.id, place);
          return s.actual > 0 || s.held > 0 || !!s.defective;
        })
      : goods;
  const drafts = onAdd ? [] : draftQuotes(m.db).slice(0, 6);
  const toggle = (key: string) => show(open === key ? "" : key);
  // Inside a form, Enter would otherwise submit it.
  const keep = (e: KeyboardEvent) => {
    if (e.key === "Enter") e.preventDefault();
  };
  return (
    <>
      <div className="qb-fields">
        <label className="qb-input">
          <Search size={17} aria-hidden />
          <input
            ref={field}
            type="search"
            aria-label="Tìm hàng hóa"
            placeholder="Mã, tên hoặc màu…"
            value={q}
            onChange={(e) => type(e.target.value)}
            onKeyDown={keep}
          />
        </label>
        <select
          aria-label="Lọc theo kho"
          value={place}
          onChange={(e) => put(e.target.value)}
        >
          <option value="">Mọi kho</option>
          {warehouses.map((w) => (
            <option key={w} value={w}>
              Kho {w}
            </option>
          ))}
        </select>
        <select
          aria-label="Lọc theo loại hàng"
          value={category}
          onChange={(e) => sort(e.target.value)}
        >
          <option value="">Mọi loại hàng</option>
          {m
            .rows("category")
            .filter((c) => c.active)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
        <select
          aria-label="Giá theo nhóm khách"
          value={group}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Giá niêm yết</option>
          {buyers.map((b) => (
            <option key={b} value={b}>
              Giá {b.toLowerCase()}
            </option>
          ))}
        </select>
      </div>
      <p className="qb-group" role="status">
        {asked ? rows.length + " mã hàng" : "Sắp hết hàng · " + rows.length}
      </p>
      {rows.slice(0, 8).map((p) => {
        const s = m.stock(p.id, place),
          name = p.id + " " + p.name;
        // Only orders this role may open are listed by code.
        const orders = Object.entries(s.orders).filter(([, n]) => n > 0),
          mine = orders.filter(([id]) => m.db[id]),
          rest = s.held - sum(mine, ([, n]) => n);
        return (
          <div className="qb-goods" key={p.id}>
            <div>
              <b>
                {p.name}
                {p.color ? " · " + p.color : ""}
              </b>
              <strong>
                {cash(price(p, group, m.today).unit)}/{p.unit}
              </strong>
            </div>
            {p.nature === "Dịch vụ" ? (
              <small>{p.id} · Dịch vụ, không quản lý tồn</small>
            ) : (
              <>
                <small>
                  {p.id}
                  {place ? " · Kho " + place : " · Khả dụng "}
                  {!place &&
                    warehouses
                      .map((w) => w + " " + num(m.stock(p.id, w).available))
                      .join(", ")}
                </small>
                <dl className="qb-stock">
                  <div>
                    <dt>Tồn thực</dt>
                    <dd>{num(s.actual)}</dd>
                  </div>
                  <div>
                    <dt>Đang giữ</dt>
                    <dd>
                      {s.held > 0 ? (
                        <button
                          type="button"
                          aria-expanded={open === "held" + p.id}
                          aria-label={"Xem đơn đang giữ " + name}
                          onClick={() => toggle("held" + p.id)}
                        >
                          {num(s.held)}
                        </button>
                      ) : (
                        0
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Khả dụng</dt>
                    <dd className={low(p) ? "red" : "green"}>
                      {num(s.available)}
                    </dd>
                  </div>
                  <div>
                    <dt>Hàng lỗi</dt>
                    <dd>{num(s.defective ?? 0)}</dd>
                  </div>
                </dl>
                {low(p) && (
                  <small className="red">
                    Dưới mức tối thiểu {num(p.minStock!)} {p.unit} của toàn công
                    ty
                  </small>
                )}
              </>
            )}
            {open === "held" + p.id && (
              <ul className="qb-list" aria-label={"Đơn đang giữ " + name}>
                {mine.map(([id, n]) => (
                  <li key={id}>
                    <a href={m.href("crm-orders", { view: id })}>
                      {id} · {m.db[id].name}
                    </a>
                    <span>giữ {num(n)}</span>
                  </li>
                ))}
                {rest > 0.001 && (
                  <li>Đơn ngoài phạm vi phụ trách giữ {num(rest)}</li>
                )}
              </ul>
            )}
            <nav aria-label={p.id}>
              {onAdd ? (
                <button type="button" onClick={() => onAdd(p.id)}>
                  Thêm vào báo giá này
                </button>
              ) : (
                <>
                  <a href={m.href("crm-products", { view: p.id })}>
                    Xem hàng hóa
                  </a>
                  {m.role !== "director" && <a href={m.href("crm-quotes", { view: "new", sku: p.id })}>
                    Lập báo giá
                  </a>}
                  {m.role !== "director" && drafts.length > 0 && (
                    <button
                      type="button"
                      aria-expanded={open === "draft" + p.id}
                      onClick={() => toggle("draft" + p.id)}
                    >
                      Thêm vào báo giá nháp
                    </button>
                  )}
                </>
              )}
            </nav>
            {open === "draft" + p.id && (
              <ul className="qb-list" aria-label="Báo giá đang lập">
                {drafts.map((d) => (
                  <li key={d.id}>
                    <a
                      href={m.href("crm-quotes", {
                        view: d.id,
                        edit: "1",
                        sku: p.id,
                      })}
                    >
                      {d.id} · {m.db[d.customer ?? ""]?.name ?? d.name}
                    </a>
                    <span>{d.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
      {rows.length > 8 &&
        (onAdd ? (
          <p className="qb-hint">
            Còn {rows.length - 8} mã. Gõ thêm để thu hẹp.
          </p>
        ) : (
          <a className="qb-all" href={m.href("crm-products", { q })}>
            {q.trim()
              ? "Xem " + rows.length + " mã hàng"
              : "Mở danh sách hàng hóa"}
          </a>
        ))}
      {!rows.length && <p className="qb-hint">Không có mã hàng phù hợp.</p>}
    </>
  );
}
