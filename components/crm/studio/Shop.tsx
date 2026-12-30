import { ProjectPhotos } from "../../../shared/ui/ProjectPhotos";
import { photoKey } from "../../../shared/ui/project-photo";
import { Artwork } from "./Artwork";
import { useState } from "react";
import { ArrowUpRight, ShoppingBag, Check, Plus } from "lucide-react";
import { useSales } from "../useSales";
import { list, salesBrands, type Row } from "../../../lib/crm/sales-model";
import { norm } from "../../../lib/crm/relations";
import { cash, tariff, sum } from "../../../lib/crm/sales-calc";
import { dealerTab } from "../../../lib/crm/dealers";
import { illustration, photo, gallery } from "./photos";

export function Gallery() {
  const m = useSales(),
    [q, search] = useState(""),
    [picks, pick] = useState<string[]>([]),
    [picture, show] = useState(gallery[0]);
  const brand = m.params.brand || "",
    products = list(m.db, "product").filter((r) => r.active);
  const shown = products.filter(
    (r) =>
      (!brand || r.brand === brand) &&
      norm([r.name, r.id, r.color, r.spec].join(" ")).includes(norm(q)),
  );
  const selected = products.filter((p) => picks.includes(p.id));
  return (
    <>
      <div className="at-tools">
        <input
          aria-label="Tìm hàng"
          type="search"
          placeholder="Mã, tên, màu, quy cách"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Thương hiệu"
          value={brand}
          onChange={(e) => m.set({ brand: e.target.value })}
        >
          <option value="">Mọi thương hiệu</option>
          {salesBrands.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
        <span>{shown.length} mã · Ảnh minh họa theo nhóm</span>
        <button disabled={!picks.length} onClick={() => pick([])}>
          Bỏ chọn ({picks.length}/2)
        </button>
        <button onClick={() => window.print()}>In danh mục</button>
      </div>
      <ProjectPhotos
        albumKey={photoKey([
          "sales",
          m.role,
          m.previewProfile || m.sellerRep || "local",
          "catalogue",
        ])}
      />
      <details>
        <summary>Thư viện ý tưởng · {gallery.length} mẫu</summary>
        <Artwork
          alt={"Mẫu " + picture.slice(2)}
          className="at-cover"
          src={photo(m.portable, picture)}
        />
        <div className="at-tools">
          {gallery.map((g) => (
            <button
              key={g}
              aria-pressed={picture === g}
              onClick={() => show(g)}
            >
              <Artwork
                width="48"
                height="40"
                src={photo(m.portable, g)}
                alt={g.slice(2)}
              />
            </button>
          ))}
        </div>
      </details>
      {selected.length > 0 && (
        <div className="at-split">
          {selected.map((r) => (
            <article className="at-card" key={r.id}>
              <h3>{r.name}</h3>
              <p>
                {[r.brand, r.spec, r.color, r.unit].filter(Boolean).join(" · ")}
              </p>
              <b>
                {cash(tariff(r, m.today)?.price ?? 0)} · Khả dụng{" "}
                {m.stock(r.id).available}
              </b>
            </article>
          ))}
        </div>
      )}
      <div className="at-grid">
        {shown.map((r) => (
          <article className="at-card at-product" key={r.id}>
            <ProjectPhotos
              product={r.id + " · " + r.name}
              albumKey={photoKey([
                "sales",
                m.role,
                m.previewProfile || m.sellerRep || "local",
                "product",
                r.id,
              ])}
            >
              <Artwork
                src={photo(m.portable, illustration(r.name))}
                loading="lazy"
                alt=""
              />
            </ProjectPhotos>
            <small>
              {r.brand} · {r.id}
            </small>
            <h3>{r.name}</h3>
            <p>{[r.color, r.spec].filter(Boolean).join(" · ") || r.unit}</p>
            <strong>
              {tariff(r, m.today)
                ? cash(tariff(r, m.today)!.price)
                : "Chưa có giá"}
            </strong>
            <div className="at-tools">
              <button
                aria-pressed={picks.includes(r.id)}
                disabled={!picks.includes(r.id) && picks.length === 2}
                onClick={() =>
                  pick(
                    picks.includes(r.id)
                      ? picks.filter((id) => id !== r.id)
                      : [...picks, r.id],
                  )
                }
              >
                {picks.includes(r.id) ? (
                  <Check size={15} />
                ) : (
                  <Plus size={15} />
                )}
                So sánh
              </button>
              <a href={m.href("crm-products", { view: r.id })}>
                Hồ sơ <ArrowUpRight size={16} />
              </a>
            </div>
          </article>
        ))}
      </div>
      {!shown.length && (
        <p>Không tìm thấy hàng. Thử bỏ bộ lọc hoặc đổi từ khóa.</p>
      )}
    </>
  );
}
export function Offers() {
  const m = useSales(),
    products = list(m.db, "product").filter(
      (r) => r.active && tariff(r, m.today),
    );
  const [id, choose] = useState(""),
    [qty, setQty] = useState(1),
    [rate, change] = useState(5),
    [cap, budget] = useState(0);
  const product = products.find((r) => r.id === id) || products[0];
  if (!product) return <p>Chưa có sản phẩm với giá hợp lệ hôm nay.</p>;
  const amount = tariff(product, m.today)!.price * qty,
    discount = Math.round((amount * rate) / 100);
  const good =
    Number.isSafeInteger(amount) &&
    Number.isInteger(qty) &&
    qty > 0 &&
    qty <= 100000 &&
    rate >= 0 &&
    rate <= 100 &&
    cap >= 0 &&
    Number.isSafeInteger(cap);
  return (
    <div className="at-split">
      <article className="at-card">
        <Artwork
          src={photo(m.portable, "c-showroom")}
          alt=""
          className="at-cover"
        />
        <h3>Đồng hành đại lý</h3>
        <p>
          Tính thử trên giá niêm yết, chưa cộng thuế. Không áp dụng vào hợp đồng
          hay thay đổi chính sách giá.
        </p>
        <div className="at-tools">
          <a href={m.href("crm-pricing-policy")}>Chính sách hiện có</a>
          <a href={m.href("crm-customers", { tab: dealerTab })}>Hồ sơ đại lý</a>
        </div>
      </article>
      <article className="at-card">
        <h3>Tính ngân sách</h3>
        <label>
          Hàng hóa
          <select value={product.id} onChange={(e) => choose(e.target.value)}>
            {products.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Số lượng
          <input
            type="number"
            min="1"
            max="100000"
            value={qty}
            onChange={(e) => setQty(Number(e.target.value))}
          />
        </label>
        <label>
          Hỗ trợ {rate}%
          <input
            type="range"
            value={rate}
            min="0"
            max="100"
            onChange={(e) => change(Number(e.target.value))}
          />
        </label>
        <label>
          Ngân sách dự kiến (đồng)
          <input
            type="number"
            min="0"
            value={cap}
            onChange={(e) => budget(Number(e.target.value))}
          />
        </label>
        {good ? (
          <div className="at-callout">
            <span>Niêm yết {cash(amount)}</span>
            <b>Hỗ trợ {cash(discount)}</b>
            <span>Sau hỗ trợ {cash(amount - discount)}</span>
            <strong>
              {cap === 0
                ? "Chưa đặt ngân sách"
                : cap >= discount
                  ? "Còn " + cash(cap - discount)
                  : "Thiếu " + cash(discount - cap)}
            </strong>
          </div>
        ) : (
          <p role="alert">Kiểm tra số lượng nguyên và ngân sách.</p>
        )}
      </article>
    </div>
  );
}
export function DealerPreview() {
  const m = useSales(),
    [cart, set] = useState<Record<string, number>>({}),
    [review, check] = useState(false),
    [receipt, done] = useState("");
  const goods = list(m.db, "product").filter(
    (r) => r.active && tariff(r, m.today),
  );
  const rows = goods.filter((r) => cart[r.id] > 0);
  const price = (r: Row) => tariff(r, m.today)?.price ?? 0;
  const change = (r: Row, n: number) => {
    set({ ...cart, [r.id]: Math.max(0, Math.min(999, (cart[r.id] || 0) + n)) });
    check(false);
    done("");
  };
  return (
    <>
      <p>
        Góc nhìn nội bộ để thử giỏ hàng. Giá niêm yết chưa thuế. Không đặt hàng,
        giữ kho hay gửi yêu cầu cho đại lý thật.
      </p>
      <div className="at-tools">
        <a href={m.href("crm-customers", { tab: dealerTab })}>Hồ sơ đại lý</a>
        <a href={m.href("crm-pricing-policy", { desk: "offers" })}>
          Tính hỗ trợ
        </a>
      </div>
      <div className="at-split">
        <article className="at-card">
          <h3>Hàng đang bán · {goods.length}</h3>
          <div className="at-list">
            {goods.map((r) => (
              <div className="at-row" key={r.id}>
                <Artwork src={photo(m.portable, illustration(r.name))} alt="" />
                <span>
                  <b>{r.name}</b>
                  <small>
                    {cash(price(r))} / {r.unit}
                  </small>
                </span>
                <button
                  onClick={() => change(r, 1)}
                  disabled={cart[r.id] >= 999}
                >
                  <Plus size={15} />
                  Thêm
                </button>
              </div>
            ))}
          </div>
        </article>
        <article className="at-card">
          <h3>
            <ShoppingBag size={18} /> Giỏ hàng · {rows.length} mã
          </h3>
          {rows.map((r) => (
            <div key={r.id} className="at-row">
              <span>
                {r.name}
                <small>{cash(cart[r.id] * price(r))}</small>
              </span>
              <button aria-label={"Giảm " + r.id} onClick={() => change(r, -1)}>
                −
              </button>
              {cart[r.id]}
              <button
                aria-label={"Tăng " + r.id}
                disabled={cart[r.id] >= 999}
                onClick={() => change(r, 1)}
              >
                +
              </button>
            </div>
          ))}
          {rows.length ? (
            <div className="at-callout">
              <strong>
                Tạm tính {cash(sum(rows, (r) => cart[r.id] * price(r)))}
              </strong>
              {review ? (
                <>
                  <p>
                    {rows.map((r) => r.id + " × " + cart[r.id]).join(" · ")}
                  </p>
                  <button
                    onClick={() => {
                      done(
                        "Đã thử lập yêu cầu cho " +
                          rows.length +
                          " mã. Không phát sinh đơn.",
                      );
                      set({});
                      check(false);
                    }}
                  >
                    Xác nhận thử
                  </button>
                </>
              ) : (
                <button className="at-main" onClick={() => check(true)}>
                  Kiểm tra giỏ hàng
                </button>
              )}
            </div>
          ) : (
            <p role="status">
              {receipt || "Thêm mặt hàng để kiểm tra số lượng."}
            </p>
          )}
        </article>
      </div>
    </>
  );
}
