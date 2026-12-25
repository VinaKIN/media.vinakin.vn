import { useMemo, useState } from "react";
import { Combo } from "../../shared/ui/Combo";
import { MoneyInput } from "../../shared/ui/form";
import { parseText } from "../../shared/data/logic/sheet";
import { numberOf } from "../../shared/data/logic/import-plan";
import {
  area,
  cash,
  makeLine,
  num,
  quantity,
  tariff,
  totals,
} from "../../lib/crm/sales-calc";
import { supplyText } from "../../lib/crm/lots";
import { type DB, type Line, type Row } from "../../lib/crm/sales-model";
import { Drawing } from "./Products";
import { StockLookup } from "./StockLookup";
import { useSales } from "./useSales";

// On sale today, together with everything a set is made of.
export const sellable = (db: DB, p: Row | undefined, day: string) =>
  p?.kind === "product" &&
  p.active &&
  !!tariff(p, day) &&
  !p.parts?.some((part) => !db[part.sku]?.active);
export function freshLine(item: Row, day: string, qty = 1) {
  const w = item.unit === "m²" ? 1000 : 0;
  return makeLine(item, qty, day, w, w);
}
// The same goods at today's prices, for ordering again. Old discounts and
// gifts belonged to that order and stay behind.
export function renewLines(db: DB, old: Line[], day: string) {
  const gone: string[] = [];
  const lines = old.flatMap((l) => {
    if (l.gift || !sellable(db, db[l.sku], day)) {
      gone.push(l.sku);
      return [];
    }
    return [
      {
        ...makeLine(db[l.sku], l.qty, day, l.width, l.height),
        ...(l.note && { note: l.note }),
      },
    ];
  });
  return { lines, gone };
}
// Rows copied from a spreadsheet: code, quantity, then optional discount,
// width and height. Prices never come from the paste.
export function readPaste(db: DB, text: string, day: string) {
  const lines: Line[] = [],
    errors: string[] = [];
  let rows: string[][] = [];
  try {
    rows = parseText(text);
  } catch (e) {
    errors.push((e as Error).message);
  }
  rows.forEach((cells, i) => {
    const p = db[(cells[0] ?? "").trim().toUpperCase()],
      [qty, cut = 0, w = 0, h = 0] = cells
        .slice(1, 5)
        .map((v) => numberOf(v) ?? 0),
      sized = p?.unit === "m²",
      at = "Dòng " + (i + 1) + ": ";
    if (!i && !p && qty !== qty) return; // the heading row
    if (!p || !sellable(db, p, day))
      errors.push(
        at +
          (p?.kind === "product"
            ? "mã " + p.id + " đã ngừng bán hoặc chưa có giá."
            : "không có mã " + (cells[0] || "trống") + "."),
      );
    else if (!(qty > 0 && qty <= 1e6))
      errors.push(at + "số lượng không hợp lệ.");
    else if (!(cut >= 0 && cut <= 100)) errors.push(at + "giảm từ 0 đến 100.");
    else if (sized && !(w > 0 && h > 0))
      errors.push(at + "cần rộng và cao (mm).");
    else
      lines.push({
        ...makeLine(
          p,
          qty,
          day,
          sized ? Math.round(w) : 0,
          sized ? Math.round(h) : 0,
        ),
        discount: cut,
      });
  });
  if (!errors.length && !lines.length) errors.push("Chưa có dòng nào.");
  return { lines, errors };
}
function PasteLines({ onAdd }: { onAdd: (lines: Line[]) => void }) {
  const m = useSales(),
    [text, write] = useState(""),
    [wrong, tell] = useState<string[]>([]);
  return (
    <details className="sx-lookup">
      <summary>Dán nhiều dòng từ Excel</summary>
      <label className="sx-label">
        Mã hàng · Số lượng · Giảm (%) · Rộng (mm) · Cao (mm)
        <textarea
          rows={4}
          value={text}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      {wrong.map((x) => (
        <p key={x} className="red" role="alert">
          {x}
        </p>
      ))}
      <button
        type="button"
        disabled={!text.trim()}
        onClick={() => {
          const { lines, errors } = readPaste(m.db, text, m.today);
          tell(errors);
          if (errors.length) return;
          onAdd(lines);
          write("");
        }}
      >
        Thêm các dòng này
      </button>
    </details>
  );
}
type NumberKey = "qty" | "width" | "height" | "vat" | "discount" | "bar";

// The goods lines of a deal, a quote or an order. Without `priced` it only
// asks what and how many.
export function LinesEditor({
  lines,
  onChange,
  discount = 0,
  priced = true,
  locked = false,
  said = "",
}: {
  lines: Line[];
  onChange: (next: Line[]) => void;
  discount?: number;
  priced?: boolean;
  locked?: boolean;
  said?: string;
}) {
  const m = useSales(),
    [told, tell] = useState(said),
    [twice, ask] = useState("");
  const products = useMemo(
    () =>
      Object.values(m.db)
        .filter((x) => sellable(m.db, x, m.today))
        .sort((a, b) => a.id.localeCompare(b.id)),
    [m.db, m.today],
  );
  const choices = useMemo(
    () =>
      products.map(
        (x) =>
          [x.id, [x.id, x.name, x.color].filter(Boolean).join(" · ")] as const,
      ),
    [products],
  );
  const amounts = totals(lines, discount);
  const edit = (i: number, data: Partial<Line>) =>
    onChange(lines.map((l, j) => (i === j ? { ...l, ...data } : l)));
  function add(code: string) {
    onChange([...lines, freshLine(m.db[code], m.today)]);
    tell("Đã thêm " + code + ".");
    ask("");
  }
  function put(code: string) {
    if (!code) return;
    // The same code again: more of it, or a line of its own.
    if (lines.some((l) => l.sku === code)) ask(code);
    else add(code);
  }
  function more(code: string) {
    const at = lines.findIndex((l) => l.sku === code);
    edit(at, { qty: lines[at].qty + 1 });
    tell(code + ": số lượng thành " + num(lines[at].qty + 1) + ".");
    ask("");
  }
  function swap(i: number, by: number) {
    const next = [...lines];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  }
  return (
    <section className="sx-stack" aria-label="Dòng hàng">
      <h3>Dòng hàng · {lines.length}</h3>
      {!locked && (
        <>
          <Combo
            clears
            label="Thêm hàng hóa"
            options={choices}
            onPick={put}
            hint="Gõ tên hoặc mã, bấm Enter để thêm liên tiếp."
          />
          {twice && (
            <div className="ui-draft" role="alertdialog" aria-label="Trùng mã">
              <b>{twice} đã có trong danh sách.</b>
              <button type="button" autoFocus onClick={() => more(twice)}>
                Cộng thêm số lượng
              </button>
              <button type="button" onClick={() => add(twice)}>
                Thêm dòng mới
              </button>
              <button type="button" onClick={() => ask("")}>
                Bỏ qua
              </button>
            </div>
          )}
          <PasteLines
            onAdd={(extra) => {
              onChange([...lines, ...extra]);
              tell("Đã thêm " + extra.length + " dòng.");
            }}
          />
          {priced && (
            <details className="sx-lookup">
              <summary>Tra giá và tồn kho</summary>
              <StockLookup
                onAdd={(code) => {
                  if (!tariff(m.db[code], m.today))
                    return m.warn(code + " chưa có giá đang áp dụng.");
                  add(code);
                }}
              />
            </details>
          )}
        </>
      )}
      {told && (
        <p className="green" role="status">
          {told} Bấm lưu để giữ.
        </p>
      )}
      {lines.map((l, i) => {
        const product = m.db[l.sku],
          size = area(l.width, l.height, l.qty, l.minimum),
          sized = product?.unit === "m²",
          whole = !!l.width || !!l.bar;
        const field = (
          key: NumberKey,
          label: string,
          max: number,
          min = 0,
          step: string | number = 1,
          off = false,
        ) => (
          <label>
            {label}
            <input
              aria-label={label + " " + (i + 1)}
              type="number"
              min={min}
              max={max}
              step={step}
              required={min > 0}
              value={l[key] ?? ""}
              disabled={locked || off}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (n >= 0 && n <= max) edit(i, { [key]: n });
              }}
            />
          </label>
        );
        return (
          <section className="panel sx-stack" key={i}>
            <div className="section-title">
              <b>
                {i + 1}. {l.sku} · {product?.name} · {product?.color}
              </b>
              {!locked && (
                <span className="sx-line">
                  {i > 0 && (
                    <button
                      type="button"
                      aria-label={"Đưa dòng " + (i + 1) + " lên"}
                      onClick={() => swap(i, -1)}
                    >
                      Lên
                    </button>
                  )}
                  {i < lines.length - 1 && (
                    <button
                      type="button"
                      aria-label={"Đưa dòng " + (i + 1) + " xuống"}
                      onClick={() => swap(i, 1)}
                    >
                      Xuống
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={"Chép dòng " + (i + 1)}
                    onClick={() =>
                      onChange(
                        lines.flatMap((x, j) =>
                          j === i ? [x, { ...x }] : [x],
                        ),
                      )
                    }
                  >
                    Chép dòng
                  </button>
                  <button
                    type="button"
                    aria-label={"Bỏ dòng " + (i + 1)}
                    onClick={() => onChange(lines.filter((_, j) => i !== j))}
                  >
                    Bỏ dòng
                  </button>
                </span>
              )}
            </div>
            {sized && (
              <>
                <div className="sx-size">
                  <Drawing row={product} width={l.width} height={l.height} />
                  <div className="sx-line">
                    {field("width", "Rộng (mm)", 100000, 1)}
                    {field("height", "Cao (mm)", 100000, 1)}
                    <p>
                      Thực {num(size.actual / 100)} m² · Tính{" "}
                      {num(size.billed / 100)} m²{" "}
                      {size.minimum ? "· Tối thiểu" : ""}
                    </p>
                  </div>
                </div>
                <small>Minh họa, không dùng để sản xuất</small>
                {!locked && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange([...lines, freshLine(product, m.today)])
                    }
                  >
                    Thêm ô cửa
                  </button>
                )}
              </>
            )}
            <div className="sx-line">
              {!!l.bar && field("bar", "Dài một cây (mm)", 100000, 1)}
              {field(
                "qty",
                l.bar
                  ? "Số cây"
                  : sized
                    ? "Số bộ"
                    : "Số lượng" +
                      (product?.unit ? " (" + product.unit + ")" : ""),
                1000000,
                whole ? 1 : 0.01,
                whole ? 1 : "0.01",
              )}
              {priced && (
                <>
                  <label>
                    Đơn giá
                    <MoneyInput
                      aria-label={"Đơn giá " + (i + 1)}
                      value={l.gift ? 0 : l.price}
                      disabled={locked || !!l.gift}
                      onValue={(n = 0) => n <= 1e11 && edit(i, { price: n })}
                    />
                  </label>
                  {field("discount", "Giảm dòng (%)", 100, 0, "0.01", !!l.gift)}
                  {field("vat", "VAT (%)", 100, 0, "0.01")}
                </>
              )}
              {!!l.bar && (
                <p>
                  Tính {num(quantity(l))} {product?.unit}
                </p>
              )}
            </div>
            <div className="sx-line">
              <label className="ui-note">
                Ghi chú dòng
                <input
                  aria-label={"Ghi chú dòng " + (i + 1)}
                  maxLength={300}
                  value={l.note ?? ""}
                  disabled={locked}
                  onChange={(e) =>
                    edit(i, { note: e.target.value || undefined })
                  }
                />
              </label>
              {priced && (
                <label className="ui-gift">
                  <span>
                    <input
                      type="checkbox"
                      aria-label={"Hàng tặng " + (i + 1)}
                      checked={!!l.gift}
                      disabled={locked}
                      onChange={(e) =>
                        edit(
                          i,
                          e.target.checked
                            ? { gift: true, discount: 100 }
                            : { gift: undefined, discount: 0 },
                        )
                      }
                    />{" "}
                    Hàng tặng
                  </span>
                </label>
              )}
            </div>
            <div className="section-title">
              <small>
                {priced &&
                  (l.why ? l.why + " · " : "") + "Chuẩn " + cash(l.base)}
                {product?.nature === "Hàng hóa" &&
                  (priced ? " · " : "") +
                    supplyText(m.stock, m.way, l.sku, "", m.today)}
              </small>
              {priced && <b>{cash(amounts.breakdown[i].amount)}</b>}
            </div>
            {priced && l.vat !== product?.tax && (
              <p className="gold">Thuế khác mức mặc định {product?.tax}%.</p>
            )}
          </section>
        );
      })}
      {!lines.length && <p>Chưa có dòng hàng.</p>}
    </section>
  );
}
