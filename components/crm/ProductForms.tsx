import { useMemo, useState } from "react";
import { RecordFields, useReadFields } from "../../shared/record/RecordFields";
import {
  dropPicture,
  keepPicture,
  Picture,
  pictureError,
  shrink,
} from "../../shared/ui/pictures";
import { Drafted, FormError, useKept } from "../../shared/ui/form";
import { Combo } from "../../shared/ui/Combo";
import { parseText } from "../../shared/data/logic/sheet";
import { numberOf } from "../../shared/data/logic/import-plan";
import { offered } from "../../modules/settings/public";
import {
  cash,
  descendants,
  ensure,
  num,
  plus,
  sum,
  tariff,
  vi,
} from "../../lib/crm/sales-calc";
import {
  buyers,
  idFor,
  stockRooms,
  warehouses,
  type DB,
  type Row,
} from "../../lib/crm/sales-model";
import { rankNames } from "../../lib/crm/dealers";
import { GoodsPicker } from "./GoodsPicker";
import { Dialog, Field, ListField, options, read } from "./SalesUI";
import { useSales } from "./useSales";

// How a quantity is worked out. Sets of doors wait for decision C03: only a
// finished result is typed in, no formula is made up here.
export const countModes = ["Số lượng", "Diện tích", "Mét", "Cây"] as const;
const modeOf = (r?: Row) =>
  r?.unit === "m²"
    ? "Diện tích"
    : r?.bar
      ? "Cây"
      : r?.unit === "mét"
        ? "Mét"
        : "Số lượng";
const columns = [
  ["price", "Niêm yết"],
  ["dealer", "Đại lý"],
  ["builder", "Nhà thầu"],
  ["project", "Dự án"],
] as const;
// Prices are kept before tax, whichever way they were typed.
export const beforeTax = (amount: number, tax: number) =>
  Math.round((amount * 100) / (100 + tax));

export function ProductForm({
  source,
  editing,
}: {
  source?: Row;
  editing: boolean;
}) {
  const m = useSales(),
    day = m.today,
    readAll = useReadFields("product"),
    t = source && tariff(source, day);
  const [nature, choose] = useState(source?.nature ?? "Hàng hóa"),
    [parent, sort] = useState(source?.parent ?? ""),
    [unit, measure] = useState(source?.unit ?? "bộ"),
    [mode, count] = useState<string>(modeOf(source)),
    [tax, levy] = useState(String(source?.tax ?? 8)),
    [gross, include] = useState(false),
    [parts, change] = useState(source?.parts ?? []);
  const [picture, take] = useState<Blob>(),
    [cleared, clear] = useState(false),
    [pictureNote, tell] = useState("");
  const real = (p: Row) => p.nature === "Hàng hóa" && !!p.active;
  // A new code starts from what its category says.
  function under(id: string) {
    sort(id);
    const c = m.db[id];
    if (editing || !c) return;
    if (c.unit) switchUnit(c.unit);
    if (c.tax !== undefined) levy(String(c.tax));
  }
  function switchUnit(next: string) {
    measure(next);
    if (next === "m²") count("Diện tích");
    else if (mode === "Diện tích") count(next === "mét" ? "Mét" : "Số lượng");
  }
  function switchMode(next: string) {
    count(next);
    if (next === "Diện tích") measure("m²");
    else if (next !== "Số lượng") measure("mét");
    else if (unit === "m²" || unit === "mét") measure("bộ");
  }
  return (
    <Dialog
      title={editing ? "Sửa hàng hóa" : "Thêm hàng hóa"}
      wide
      save="Lưu hàng hóa"
      onSave={(f) => {
        const id = read(f, "id").toUpperCase();
        if (editing) ensure(id === source?.id, "Không thể đổi mã hàng đã tạo.");
        else if (m.db[id]) throw new FormError({ id: "Mã đã tồn tại." });
        const from = read(f, "from"),
          vat = Number(tax),
          typed = (k: string) => Number(read(f, k)),
          net = (n: number) => (gross ? beforeTax(n, vat) : n);
        const row = {
          from,
          price: net(typed("price")),
          ...Object.fromEntries(
            ["dealer", "builder", "project"]
              .filter((k) => read(f, k))
              .map((k) => [k, net(typed(k))]),
          ),
        };
        const data: Partial<Row> = {
          ...readAll(f),
          kind: "product",
          nature,
          parent,
          unit,
          mode: mode === "Diện tích" || mode === "Cây" ? mode : "Số lượng",
          bar: mode === "Cây" ? typed("bar") : undefined,
          tax: vat,
          prices: [
            ...(editing ? (source?.prices ?? []) : []).filter(
              (x) => x.from !== from,
            ),
            row,
          ],
          parts,
        };
        if (f.has("minimum")) data.minimum = Math.round(typed("minimum") * 100);
        if (f.has("ratio")) data.ratio = typed("ratio") || 1;
        const key = picture ? id + "@" + (m.revision + 1) : "";
        if (key) data.image = key;
        else if (cleared) data.image = "";
        else if (!editing) data.image = source?.image;
        if (
          !m.run({ id, action: "save", data }, "Đã lưu " + id, {
            view: id,
            edit: "",
            copy: "",
            section: "",
          })
        )
          return;
        // The picture comes after the record: losing it must not lose the code.
        if (picture)
          keepPicture(key, picture).catch(() =>
            m.say("Đã lưu " + id + ". " + pictureError),
          );
        const old = editing ? source?.image : "";
        if (
          old &&
          (key || cleared) &&
          !m.rows("product").some((x) => x.id !== id && x.image === old)
        )
          dropPicture(old).catch(() => {});
      }}
    >
      <RecordFields
        kind="product"
        row={source}
        slots={{
          id: (f) => (
            <Field
              label={f.label}
              name="id"
              value={editing ? source?.id : m.next("product")}
              required
            />
          ),
          parent: (f) => (
            <Combo
              name="parent"
              label={f.label}
              options={m
                .rows("category")
                .filter((x) => x.active || x.id === parent)
                .sort(byOrder)
                .map((x) => [x.id, x.name] as const)}
              value={parent}
              onPick={under}
              required
            />
          ),
          nature: (f) => (
            <label>
              {f.label}
              <select
                disabled={editing}
                value={nature}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === "Combo" || v === "Hàng hóa" || v === "Dịch vụ")
                    choose(v);
                }}
              >
                {["Hàng hóa", "Dịch vụ", "Combo"].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          ),
          image: () => (
            <div className="sx-stack">
              <span>Ảnh</span>
              <div className="ui-photo">
                <Picture
                  blob={picture}
                  id={cleared ? undefined : source?.image}
                  label={"Ảnh " + (source?.name ?? "hàng hóa")}
                >
                  <small>Chưa có ảnh, dùng hình minh họa.</small>
                </Picture>
              </div>
              <input
                type="file"
                aria-label="Chọn ảnh"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  shrink(file).then(
                    (b) => {
                      take(b);
                      clear(false);
                      tell(
                        "Đã thu nhỏ còn " + Math.ceil(b.size / 1024) + " KB.",
                      );
                    },
                    (error: Error) => tell(error.message),
                  );
                }}
              />
              {(picture || (source?.image && !cleared)) && (
                <button
                  type="button"
                  onClick={() => {
                    take(undefined);
                    clear(true);
                    tell("");
                  }}
                >
                  Bỏ ảnh
                </button>
              )}
              <small role="status">
                {pictureNote ||
                  "Ảnh được thu nhỏ và chỉ giữ trong trình duyệt này."}
              </small>
            </div>
          ),
          unit: (f) => (
            <ListField
              list="unit"
              name="unit"
              label={f.label}
              required
              value={unit}
              onPick={switchUnit}
            />
          ),
          mode: (f) => (
            <label>
              {f.label}
              <select value={mode} onChange={(e) => switchMode(e.target.value)}>
                {countModes.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <small>
                {mode === "Diện tích"
                  ? "Rộng × cao, có mức tối thiểu mỗi ô."
                  : mode === "Cây"
                    ? "Chiều dài một cây × số cây, giá theo mét."
                    : mode === "Mét"
                      ? "Nhập thẳng số mét, có số lẻ."
                      : "Đếm theo đơn vị."}
              </small>
            </label>
          ),
          bar: (f) =>
            mode === "Cây" ? (
              <Field
                name="bar"
                type="number"
                label={f.label}
                min={1}
                max={100000}
                step={1}
                value={source?.bar ?? 6000}
                required
              />
            ) : null,
          minimum: () =>
            mode === "Diện tích" ? (
              <Field
                label="Tối thiểu mỗi ô (m²)"
                name="minimum"
                type="number"
                step={0.01}
                value={(source?.minimum ?? 0) / 100}
              />
            ) : null,
          ratio: (f) => (
            <Field
              name="ratio"
              label={f.label}
              type="number"
              value={source?.ratio ?? 1}
            />
          ),
          tax: (f) => (
            <label>
              {f.label}
              <input
                name="tax"
                type="number"
                min={0}
                max={100}
                step="0.01"
                required
                value={tax}
                onChange={(e) => levy(e.target.value)}
              />
            </label>
          ),
          prices: () => (
            <>
              {columns.map(([k, label]) => (
                <Field
                  key={k}
                  name={k}
                  label={label + " (đ)"}
                  value={t?.[k]}
                  required={k === "price"}
                  type="money"
                />
              ))}
              <Field
                name="from"
                label="Ngày hiệu lực"
                type="date"
                value={day}
                required
              />
              <label className="ui-check">
                <span>
                  <input
                    type="checkbox"
                    checked={gross}
                    onChange={(e) => include(e.target.checked)}
                  />{" "}
                  Giá vừa nhập đã gồm thuế
                </span>
                <small>
                  {gross
                    ? "Khi lưu sẽ đổi về giá trước thuế theo mức " + tax + "%."
                    : "Đang nhập giá trước thuế."}
                </small>
              </label>
            </>
          ),
        }}
      />
      {nature === "Combo" && (
        <>
          <h3>Thành phần</h3>
          {parts.map((p, i) => (
            <div key={i} className="sx-line">
              <GoodsPicker
                label={"Thành phần " + (i + 1)}
                value={p.sku}
                only={real}
                onPick={(sku) =>
                  change(parts.map((x, j) => (j === i ? { ...x, sku } : x)))
                }
              />
              <label>
                Số lượng
                <input
                  aria-label={"Số lượng thành phần " + (i + 1)}
                  type="number"
                  min={0.01}
                  step="0.01"
                  value={p.qty}
                  onChange={(e) =>
                    change(
                      parts.map((x, j) =>
                        j === i ? { ...x, qty: Number(e.target.value) } : x,
                      ),
                    )
                  }
                />
              </label>
              <button
                type="button"
                onClick={() => change(parts.filter((_, j) => i !== j))}
              >
                Bỏ
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              const next = m
                .rows("product")
                .find((x) => real(x) && !parts.some((p) => p.sku === x.id));
              if (next) change([...parts, { sku: next.id, qty: 1 }]);
            }}
          >
            Thêm thành phần
          </button>
          <p>
            Mua lẻ{" "}
            {cash(
              sum(parts, (p) => (tariff(m.db[p.sku], day)?.price ?? 0) * p.qty),
            )}
          </p>
        </>
      )}
    </Dialog>
  );
}
// Categories in the order Settings gave them, then by name.
export const byOrder = (a: Row, b: Row) =>
  (a.rankOrder ?? 1e6) - (b.rankOrder ?? 1e6) || a.name.localeCompare(b.name);

type Slip = { sku: string; qty: string }[];
export const slipKinds = ["Nhập kho", "Chuyển kho", "Điều chỉnh"] as const;
// Lines copied from a spreadsheet: code, then quantity.
export function readSlip(db: DB, text: string) {
  const lines: Slip = [],
    errors: string[] = [];
  parseText(text).forEach((cells, i) => {
    const p = db[(cells[0] ?? "").trim().toUpperCase()],
      qty = numberOf(cells[1] ?? "");
    if (!i && !p && (qty === undefined || qty !== qty)) return; // the heading row
    if (p?.kind !== "product" || p.nature !== "Hàng hóa")
      errors.push(
        "Dòng " + (i + 1) + ": không có mã " + (cells[0] || "trống") + ".",
      );
    else if (!qty) errors.push("Dòng " + (i + 1) + ": số lượng không hợp lệ.");
    else lines.push({ sku: p.id, qty: String(qty) });
  });
  if (!errors.length && !lines.length) errors.push("Chưa có dòng nào.");
  return { lines, errors };
}
// One slip, many codes. Every line shows the stock it will leave behind.
export function StockSlip() {
  return (
    <Drafted id="slip:new">
      <SlipBody />
    </Drafted>
  );
}
function SlipBody() {
  const m = useSales(),
    [kept, keep] = useKept(() => ({
      mode: slipKinds[0] as string,
      from: stockRooms[0] as string,
      to: "",
      lines: [{ sku: "", qty: "" }] as Slip,
    })),
    [text, write] = useState(""),
    [wrong, tell] = useState<string[]>([]);
  const { mode, from, to, lines } = kept,
    moving = mode === "Chuyển kho",
    rooms: readonly string[] = moving ? warehouses : stockRooms;
  const filled = lines.filter((l) => l.sku || l.qty);
  const edit = (i: number, data: Partial<Slip[number]>) =>
    keep({
      ...kept,
      lines: lines.map((l, j) => (j === i ? { ...l, ...data } : l)),
    });
  const change = (qty: string) => (moving ? -Number(qty) : Number(qty));
  // Two lines of one code draw on the same stock.
  const left = (i: number, room: string, sign = 1) =>
    m.stock(lines[i].sku, room).available +
    sign *
      sum(
        lines.slice(0, i + 1).filter((l) => l.sku === lines[i].sku),
        (l) => change(l.qty) || 0,
      );
  return (
    <Dialog
      title="Phiếu kho"
      wide
      save="Ghi sổ"
      onSave={(f) => {
        ensure(filled.length, "Nhập ít nhất một dòng hàng.");
        ensure(filled.length <= 200, "Tối đa 200 dòng một phiếu.");
        filled.forEach((l, i) => {
          const n = Number(l.qty);
          ensure(l.sku, "Dòng " + (i + 1) + ": chọn mã hàng.");
          ensure(
            Number.isFinite(n) && n !== 0 && (mode === "Điều chỉnh" || n > 0),
            "Dòng " + (i + 1) + ": số lượng không hợp lệ.",
          );
        });
        const first = m.next("movement"),
          at = Number(first.replace(/^\D+/, "")),
          prefix = first.match(/^\D+/)![0];
        if (
          m.run(
            filled.map((l, i) => ({
              action: "save" as const,
              id: idFor(prefix, at + i),
              data: {
                kind: "movement" as const,
                name: mode,
                warehouse: from,
                sku: l.sku,
                to: moving ? to : "",
                qty: change(l.qty),
                note: read(f, "note"),
                paper: read(f, "paper"),
                date: read(f, "date") || m.today,
                slip: first,
              },
            })),
            "Đã ghi phiếu " + first + " · " + filled.length + " dòng.",
          )
        )
          m.close();
      }}
    >
      <div className="sx-fields">
        <label>
          Nghiệp vụ *
          <select
            value={mode}
            onChange={(e) =>
              keep({
                ...kept,
                mode: e.target.value,
                from: stockRooms[0],
                to: "",
              })
            }
          >
            {slipKinds.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <Field
          name="date"
          label="Ngày"
          type="date"
          value={m.today}
          hint="Không ghi trước ngày hôm nay."
        />
        <label>
          {moving ? "Kho xuất *" : "Kho *"}
          <select
            value={from}
            onChange={(e) => keep({ ...kept, from: e.target.value })}
          >
            {rooms.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {moving && (
          <label>
            Kho đến *
            <select
              required
              value={to}
              onChange={(e) => keep({ ...kept, to: e.target.value })}
            >
              <option value="">Chọn kho đến</option>
              {stockRooms
                .filter((s) => s !== from)
                .map((s) => (
                  <option key={s}>{s}</option>
                ))}
            </select>
          </label>
        )}
        <Field name="note" label="Lý do" required />
        <Field name="paper" label="Chứng từ liên quan" />
      </div>
      <h3>Dòng hàng · {filled.length}</h3>
      {lines.map((l, i) => {
        const p = m.db[l.sku],
          n = Number(l.qty),
          known = p?.kind === "product" && !!n;
        return (
          <div key={i} className="sx-line">
            <GoodsPicker
              label={"Mã hàng " + (i + 1)}
              value={l.sku}
              only={(x) => x.nature === "Hàng hóa"}
              onPick={(sku) => edit(i, { sku })}
            />
            <label>
              Số lượng {p?.unit}
              <input
                aria-label={"Số lượng " + (i + 1)}
                type="number"
                step="0.01"
                min={mode === "Điều chỉnh" ? -100000 : 0.01}
                max={1000000}
                value={l.qty}
                onChange={(e) => edit(i, { qty: e.target.value })}
              />
            </label>
            {known && (
              <p
                role="status"
                className={left(i, from) < 0 ? "red" : undefined}
              >
                {from}: còn {num(left(i, from))} {p.unit}
                {moving && to
                  ? " · " +
                    to +
                    ": thành " +
                    num(left(i, to, -1)) +
                    " " +
                    p.unit
                  : ""}
              </p>
            )}
            {lines.length > 1 && (
              <button
                type="button"
                aria-label={"Bỏ dòng " + (i + 1)}
                onClick={() =>
                  keep({ ...kept, lines: lines.filter((_, j) => j !== i) })
                }
              >
                Bỏ
              </button>
            )}
          </div>
        );
      })}
      <button
        type="button"
        onClick={() =>
          keep({ ...kept, lines: [...lines, { sku: "", qty: "" }] })
        }
      >
        Thêm dòng
      </button>
      <details className="sx-lookup">
        <summary>Dán nhiều dòng từ Excel</summary>
        <label className="sx-label">
          Mã hàng · Số lượng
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
            const got = readSlip(m.db, text);
            tell(got.errors);
            if (got.errors.length) return;
            keep({ ...kept, lines: [...filled, ...got.lines] });
            write("");
          }}
        >
          Thêm các dòng này
        </button>
      </details>
    </Dialog>
  );
}

export function CategoryForm({ r }: { r?: Row }) {
  const m = useSales();
  return (
    <Dialog
      title="Loại hàng hóa"
      onSave={(f) => {
        const v = (k: string) => read(f, k),
          code = v("code").toUpperCase();
        if (
          code &&
          m
            .rows("category")
            .some((x) => x.id !== r?.id && x.code?.toUpperCase() === code)
        )
          throw new FormError({ code: "Mã loại đã có." });
        if (
          m.run({
            id: r?.id ?? m.next("category"),
            action: "save",
            data: {
              kind: "category",
              name: v("name"),
              parent: v("parent"),
              code,
              description: v("description"),
              unit: v("unit"),
              tax: v("tax") === "" ? undefined : Number(v("tax")),
              rankOrder:
                v("rankOrder") === "" ? undefined : Number(v("rankOrder")),
            },
          })
        )
          m.close();
      }}
    >
      <div className="sx-fields">
        <Field name="name" label="Tên" required value={r?.name} />
        <Field name="code" label="Mã loại" value={r?.code} />
        <Field
          name="parent"
          label="Nhóm cha"
          options={options(
            m.rows("category").filter((x) => x !== r && x.active),
          )}
          value={r?.parent}
        />
        <Field
          name="rankOrder"
          label="Thứ tự hiển thị"
          type="number"
          step={1}
          max={9999}
          value={r?.rankOrder}
        />
        <Field
          name="unit"
          label="Đơn vị cho mã mới"
          options={offered(m.db.settings.lists, "unit")}
          value={r?.unit}
        />
        <Field
          name="tax"
          label="Thuế cho mã mới (%)"
          type="number"
          max={100}
          value={r?.tax}
        />
        <Field
          name="description"
          label="Mô tả"
          type="textarea"
          value={r?.description}
        />
      </div>
      <p>Đơn vị và thuế chỉ điền sẵn cho mã tạo sau, không đổi mã đang có.</p>
    </Dialog>
  );
}
// Two running policies that could both match one line. Which one wins is
// decided by priority, then by the larger cut.
export const clashing = (a: Partial<Row>, b: Row) =>
  !!b.active &&
  (a.from ?? "") <= (b.until ?? "9999") &&
  (a.until || "9999") >= (b.from ?? "") &&
  (!a.group || !b.group || a.group === b.group) &&
  (!a.sku || !b.sku || a.sku === b.sku) &&
  (!a.parent || !b.parent || a.parent === b.parent);
// How many codes and customers a policy reaches.
export function reach(
  db: DB,
  products: Row[],
  customers: Row[],
  r: Partial<Row>,
) {
  const within = r.parent && db[r.parent] ? descendants(db, r.parent) : null;
  return {
    codes: products.filter(
      (p) =>
        p.active &&
        (!r.sku || p.id === r.sku) &&
        (!within || within.has(p.parent ?? "")),
    ).length,
    clients: customers.filter(
      (c) => c.active && !c.mergedInto && (!r.group || c.group === r.group),
    ).length,
  };
}
export function PolicyForm({ r, copy }: { r?: Row; copy?: Row }) {
  const m = useSales(),
    source = r ?? copy;
  const [draft, set] = useState<Partial<Row>>({
    group: source?.group ?? "",
    parent: source?.parent ?? "",
    sku: source?.sku ?? "",
    from: copy ? m.today : (r?.from ?? m.today),
    until: copy ? plus(m.today, 30) : (r?.until ?? ""),
  });
  const rows = m.rows("policy"),
    products = m.rows("product"),
    customers = m.rows("customer");
  const near = useMemo(
    () =>
      draft.from && draft.until
        ? rows.filter((x) => x.id !== r?.id && clashing(draft, x))
        : [],
    [rows, draft, r?.id],
  );
  const hit = reach(m.db, products, customers, draft);
  return (
    <Dialog
      title="Chính sách giá"
      wide
      onSave={(f) => {
        const v = (k: string) => read(f, k),
          n = (k: string) => Number(v(k));
        if (draft.from! > draft.until!)
          throw new FormError({ until: "Ngày kết thúc trước ngày bắt đầu." });
        if (
          m.run({
            id: r?.id ?? m.next("policy"),
            action: "save",
            data: {
              kind: "policy",
              name: v("name"),
              parent: draft.parent,
              group: draft.group,
              rank: n("rank") as Row["rank"],
              sku: draft.sku,
              priority: n("priority"),
              minQty: n("minQty"),
              threshold: n("threshold"),
              discount: n("discount"),
              from: draft.from,
              until: draft.until,
            },
          })
        )
          m.close();
      }}
    >
      <div className="sx-fields">
        <Field
          name="name"
          label="Tên"
          required
          value={copy ? copy.name + " (bản sao)" : r?.name}
        />
        <label>
          Nhóm khách
          <select
            value={draft.group}
            onChange={(e) => set({ ...draft, group: e.target.value })}
          >
            <option value="">Tất cả</option>
            {buyers.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <Field
          name="rank"
          label="Từ hạng đại lý"
          options={[1, 2, 3].map((x) => [String(x), rankNames[x]])}
          value={source?.rank || ""}
        />
        <Combo
          label="Loại hàng"
          options={[
            ["", "Tất cả loại hàng"],
            ...m.rows("category").map((x) => [x.id, x.name] as const),
          ]}
          value={draft.parent}
          onPick={(parent) => set({ ...draft, parent })}
        />
        <Combo
          label="Mã hàng"
          options={[
            ["", "Tất cả mã"],
            ...products.map((x) => [x.id, x.id + " · " + x.name] as const),
          ]}
          value={draft.sku}
          onPick={(sku) => set({ ...draft, sku })}
        />
        <Field
          type="number"
          name="discount"
          label="Giảm (%)"
          value={source?.discount ?? 0}
          max={100}
        />
        <Field
          type="number"
          name="priority"
          label="Ưu tiên"
          value={source?.priority ?? 0}
          hint="Số lớn được xét trước."
        />
        <Field
          type="number"
          name="minQty"
          label="Số lượng từ"
          value={source?.minQty ?? 0}
        />
        <Field
          type="money"
          name="threshold"
          label="Giá trị từ (đ)"
          value={source?.threshold ?? 0}
        />
        <label>
          Từ ngày *
          <input
            type="date"
            required
            value={draft.from}
            onChange={(e) => set({ ...draft, from: e.target.value })}
          />
        </label>
        <label>
          Đến ngày *
          <input
            type="date"
            name="until"
            required
            value={draft.until}
            onChange={(e) => set({ ...draft, until: e.target.value })}
          />
        </label>
      </div>
      <p role="status">
        Áp dụng cho {hit.codes} mã hàng đang bán và {hit.clients} khách.
      </p>
      {near.length > 0 && (
        <section className="sx-box sx-stack" role="status">
          <b className="gold">Chồng với {near.length} chính sách</b>
          {near.slice(0, 5).map((x) => (
            <span key={x.id}>
              {x.name} · giảm {x.discount}% · ưu tiên {x.priority ?? 0} ·{" "}
              {vi(x.from)} – {vi(x.until)}
            </span>
          ))}
          <small>
            Mỗi dòng hàng chỉ nhận một chính sách: ưu tiên cao hơn trước, bằng
            nhau thì lấy mức giảm lớn hơn.
          </small>
        </section>
      )}
    </Dialog>
  );
}
