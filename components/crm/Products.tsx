import { RecordDialog } from "./record/RecordDialog";
import { CategoryDetail, PolicyDetail } from "./catalog/RuleDetail";
import { useState } from "react";
import { useGroup } from "./useGroup";
import { StopCheck } from "./SalesChecks";
import { useSales } from "./useSales";
import {
  Field,
  Grid,
  Tabs,
  read,
  Dialog,
  Facts,
  NewButton,
  options,
  Timeline,
  Missing,
  type KPI,
  type Column,
} from "./SalesUI";
import {
  type Row,
  stockRooms,
  warehouses,
  buyers,
} from "../../lib/crm/sales-model";
import {
  area,
  retailValue,
  mul,
  trialPoints,
  trialDiscount,
  adjustedPrice,
  tariff,
  cash,
  num,
  vi,
  sum,
  short,
  confirmed,
  descendants,
  makeLine,
  reprice,
  totals,
  ensure,
  productSales,
  saleValue,
  monthKey,
} from "../../lib/crm/sales-calc";
import { type Command } from "../../lib/crm/sales-store";
import { lotTab, supplyText } from "../../lib/crm/lots";
import { Lots } from "./web/Lots";
import { RankRules } from "./web/Ranks";
import { rankNames, rankTab, tiersOf } from "../../lib/crm/dealers";
import { searchKey } from "../../lib/crm/customer-demo";
const tabs = [
  "Danh mục",
  "Tồn kho",
  "Xuất nhập",
  "Combo",
  "Chiết khấu & điểm",
  lotTab,
];
const details = [
  "Thông tin",
  "Giá",
  "Tồn kho",
  "Giao dịch",
  "Bảo hành",
  "Tài liệu",
  "Lịch sử",
];
export function Drawing({
  row,
  width = 1400,
  height = 1750,
}: {
  row: Row;
  width?: number;
  height?: number;
}) {
  const scale = 124 / Math.max(width, height, 1),
    w = width * scale,
    h = height * scale;
  const color =
    (
      {
        Champagne: "#e6c690",
        "Bạc xước": "#e4e9f0",
        "Đồng nâu": "#b87f58",
        Đen: "#242c39",
        Graphite: "#526073",
      } as Record<string, string>
    )[row.color ?? ""] ?? "#90b5dd";
  return (
    <svg
      className="sx-drawing"
      role="img"
      aria-label={"Minh họa " + row.name}
      viewBox="-90 -78 180 156"
    >
      {row.parent === "LH4" ? (
        <g fill={color} stroke="#7399be" strokeWidth="2">
          <rect x="-19" y="-56" width="38" height="112" rx="9" />
          <rect x="-7" y="-28" width="75" height="15" rx="6" />
          <circle cy="22" r="6" fill="#142b45" />
        </g>
      ) : (
        <g
          stroke={color}
          strokeWidth="5"
          transform={"translate(" + -w / 2 + " " + -h / 2 + ")"}
        >
          <rect width={w} height={h} fill="#70baff30" />
          <path d={"M" + w / 2 + " 0v" + h} />
          <path
            d={"M0 " + h + " L" + w / 2 + " 0 L" + w + " " + h}
            strokeWidth="1.2"
            strokeDasharray="4 3"
            fill="none"
          />
          <path
            d={"M4 " + h * 0.6 + " L" + w * 0.27 + " " + h * 0.35}
            stroke="#c9ebff"
            strokeWidth="2"
          />
        </g>
      )}
    </svg>
  );
}
function Size({ row }: { row: Row }) {
  const m = useSales(),
    [units, set] = useState([[1235, 2415, 3]]);
  const sizes = units.map(([w, h, n]) => area(w, h, n, row.minimum)),
    billed = sum(sizes, (s) => s.billed) / 100;
  const values = {
    view: "new",
    sku: row.id,
    sizes: units.map((u) => u.join("x")).join(","),
  };
  return (
    <section className="sx-stack">
      <h3>Máy tính kích thước</h3>
      {units.map((u, i) => (
        <div className="sx-size" key={i}>
          <Drawing row={row} width={u[0]} height={u[1]} />
          <div>
            <div className="sx-line">
              {["Rộng (mm)", "Cao (mm)", "Số bộ"].map((label, j) => (
                <label key={j}>
                  {label}
                  <input
                    type="number"
                    min={1}
                    value={u[j] || ""}
                    onChange={(e) =>
                      set(
                        units.map((v, k) =>
                          k !== i
                            ? v
                            : v.map((x, l) =>
                                l === j ? Number(e.target.value) : x,
                              ),
                        ),
                      )
                    }
                  />
                </label>
              ))}
            </div>
            <p>
              Thực {num(sizes[i].actual / 100)} m² · Tính tiền{" "}
              {num(sizes[i].billed / 100)} m²{" "}
              {sizes[i].minimum ? "· Áp dụng tối thiểu" : ""}
            </p>
            {units.length > 1 && (
              <button
                type="button"
                onClick={() => set(units.filter((_, j) => i !== j))}
              >
                Bỏ ô
              </button>
            )}
          </div>
        </div>
      ))}
      <small>Minh họa, không dùng để sản xuất</small>
      <div className="sx-line">
        <button type="button" onClick={() => set([...units, [1000, 2000, 1]])}>
          Thêm ô cửa
        </button>
        <b>
          {num(billed)} m² ·{" "}
          {cash(mul(billed, tariff(row, m.today)?.price ?? 0))}
        </b>
      </div>
      {units.every((u) => u.every((n) => n > 0 && Number.isInteger(n))) && (
        <div className="sx-line">
          <a className="sx-link" href={m.href("crm-quotes", values)}>
            Lập báo giá
          </a>
          <a className="sx-link" href={m.href("crm-deals", values)}>
            Tạo cơ hội
          </a>
        </div>
      )}
    </section>
  );
}
function ProductFiles({ brand }: { brand?: string }) {
  const { current, error } = useGroup(false, false);
  // The media library writes the same brands in mixed case.
  const files =
    current?.media.filter(
      (f) => f.brand.toUpperCase() === brand?.toUpperCase(),
    ) ?? [];
  return (
    <>
      <h3>{brand || "Chưa chọn thương hiệu"}</h3>
      {error ? (
        <p role="alert">{error}</p>
      ) : files.length ? (
        files.map((f) => (
          <p key={f.id}>
            {f.kind} · v{f.version} · {vi(f.at.slice(0, 10))}
          </p>
        ))
      ) : (
        <p>Chưa có tài liệu cho thương hiệu này.</p>
      )}
    </>
  );
}
function ProductForm({ source, editing }: { source?: Row; editing: boolean }) {
  const m = useSales(),
    day = m.today,
    t = source && tariff(source, day);
  const [nature, choose] = useState(source?.nature ?? "Hàng hóa");
  const [parts, change] = useState(source?.parts ?? []);
  const real = m
    .rows("product")
    .filter((p) => p.nature === "Hàng hóa" && p.active);
  const stringFields = [
    ["name", "Tên sản phẩm"],
    ["brand", "Thương hiệu"],
    ["origin", "Xuất xứ"],
    ["color", "Màu nhôm"],
    ["spec", "Quy cách"],
    ["unit", "Đơn vị chính"],
    ["convert", "Đơn vị quy đổi"],
    ["mode", "Cách tính số lượng"],
    ["description", "Mô tả"],
    ["keywords", "Từ khóa"],
    ["note", "Diễn giải khi bán"],
    ["terms", "Điều kiện bảo hành"],
  ] as const;
  const numeric = [
    ["ratio", "Tỷ lệ quy đổi"],
    ["length", "Dài (mm)"],
    ["width", "Rộng (mm)"],
    ["height", "Cao (mm)"],
    ["radius", "Bán kính"],
    ["weight", "Khối lượng (kg)"],
    ["density", "Tỷ trọng"],
    ["minStock", "Tồn tối thiểu"],
    ["warranty", "Bảo hành (tháng)"],
    ["tax", "Thuế (%)"],
  ] as const;
  return (
    <Dialog
      title={editing ? "Sửa hàng hóa" : "Thêm hàng hóa"}
      wide
      save="Lưu hàng hóa"
      onSave={(f) => {
        const id = read(f, "id").toUpperCase();
        ensure(
          editing ? id === source?.id : !m.db[id],
          editing ? "Không thể đổi mã hàng đã tạo." : "Mã đã tồn tại.",
        );
        const from = read(f, "from"),
          price = Number(read(f, "price"));
        const tariffRow = {
          from,
          price,
          ...Object.fromEntries(
            ["dealer", "builder", "project"]
              .filter((k) => read(f, k))
              .map((k) => [k, Number(read(f, k))]),
          ),
        };
        const data: Partial<Row> = {
          kind: "product",
          ...Object.fromEntries(stringFields.map(([k]) => [k, read(f, k)])),
          ...Object.fromEntries(numeric.map(([k]) => [k, Number(read(f, k))])),
          nature,
          parent: read(f, "parent"),
          warehouse: read(f, "warehouse"),
          minimum: Math.round(Number(read(f, "minimum")) * 100),
          prices: [
            ...(editing ? (source?.prices ?? []) : []).filter(
              (x) => x.from !== from,
            ),
            tariffRow,
          ],
          parts,
        };
        m.run({ id, action: "save", data }, "Đã lưu " + id, {
          view: id,
          edit: "",
          copy: "",
          section: "",
        });
      }}
    >
      <h3>Nhận diện và quy cách</h3>
      <div className="sx-fields">
        <Field
          label="Mã hàng"
          name="id"
          value={editing ? source?.id : m.next("product")}
          required
        />
        <Field
          label="Loại hàng"
          name="parent"
          options={options(m.rows("category"))}
          value={source?.parent}
          required
        />
        <label>
          Tính chất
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
        <Field
          name="warehouse"
          label="Kho mặc định"
          value={
            stockRooms.includes(source?.warehouse ?? "")
              ? source?.warehouse
              : stockRooms[0]
          }
          options={stockRooms}
        />
        {stringFields.map(([k, label]) => (
          <Field
            key={k}
            name={k}
            label={label}
            required={k === "name" || k === "unit"}
            value={source?.[k] ?? (k === "unit" ? "bộ" : "")}
          />
        ))}
        {numeric.map(([k, label]) => (
          <Field
            key={k}
            name={k}
            label={label}
            type="number"
            value={source?.[k] ?? (k === "tax" ? 8 : k === "ratio" ? 1 : 0)}
            max={k === "tax" ? 100 : undefined}
          />
        ))}
        <Field
          label="Tối thiểu (m²)"
          name="minimum"
          type="number"
          value={(source?.minimum ?? 0) / 100}
        />
      </div>
      <h3>Giá bán trước thuế</h3>
      <div className="sx-fields">
        {(
          [
            ["price", "Niêm yết"],
            ["dealer", "Đại lý"],
            ["builder", "Nhà thầu"],
            ["project", "Dự án"],
          ] as const
        ).map(([k, label]) => (
          <Field
            key={k}
            name={k}
            label={label}
            value={t?.[k]}
            required={k === "price"}
            type="number"
            step={1}
          />
        ))}
        <Field
          name="from"
          label="Ngày hiệu lực"
          type="date"
          value={day}
          required
        />
      </div>
      {nature === "Combo" && (
        <>
          <h3>Thành phần</h3>
          {parts.map((p, i) => (
            <div key={i} className="sx-line">
              <select
                aria-label="Thành phần"
                value={p.sku}
                onChange={(e) =>
                  change(
                    parts.map((x, j) =>
                      j === i ? { ...x, sku: e.target.value } : x,
                    ),
                  )
                }
              >
                {real.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.id} · {x.name}
                  </option>
                ))}
              </select>
              <input
                aria-label="Số lượng thành phần"
                type="number"
                min={1}
                value={p.qty}
                onChange={(e) =>
                  change(
                    parts.map((x, j) =>
                      j === i ? { ...x, qty: Number(e.target.value) } : x,
                    ),
                  )
                }
              />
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
            onClick={() => change([...parts, { sku: real[0].id, qty: 1 }])}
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
function ProductDetail({ row: r }: { row: Row }) {
  const m = useSales(),
    section = m.params.section || details[0],
    day = m.today;
  const links = [
    ...m.rows("deal"),
    ...m.rows("quote"),
    ...m.rows("order"),
  ].filter((x) =>
    x.lines?.some((l) => l.sku === r.id || l.parts.some((p) => p.sku === r.id)),
  );
  return (
    <RecordDialog
      row={r}
      title={r.id + " · " + r.name}
      bar={
        m.leader && (
          <>
            <button type="button" onClick={() => m.set({ edit: "1" })}>
              Sửa
            </button>
            <button
              type="button"
              onClick={() => m.set({ view: "new", copy: r.id })}
            >
              Nhân bản
            </button>
            <button type="button" onClick={() => m.set({ op: "variants" })}>
              Tạo biến thể
            </button>
            <button type="button" onClick={() => m.set({ op: "toggle" })}>
              {r.active ? "Ngừng theo dõi" : "Mở lại"}
            </button>
            {r.nature === "Hàng hóa" && (
              <button
                type="button"
                aria-pressed={!!r.keep}
                onClick={() =>
                  m.run(
                    { id: r.id, action: "keep" },
                    r.keep
                      ? "Đã bỏ khỏi hàng giữ hạng."
                      : "Đã đánh dấu hàng giữ hạng.",
                  )
                }
              >
                {r.keep ? "Bỏ hàng giữ hạng" : "Đánh dấu hàng giữ hạng"}
              </button>
            )}
          </>
        )
      }
    >
      <Tabs names={details} param="section" />
      {section === details[0] && (
        <>
          <Drawing row={r} />
          <Facts
            items={[
              ["Biến thể", r.color],
              ["Loại hàng", m.db[r.parent ?? ""]?.name],
              ["Thương hiệu", r.brand],
              ["Xuất xứ", r.origin],
              ["Quy cách", r.spec],
              ["Đơn vị", r.unit],
              ["Tình trạng", r.active ? "Đang bán" : "Ngừng theo dõi"],
              ...(r.nature === "Hàng hóa"
                ? ([
                    [
                      "Nguồn hàng",
                      supplyText(m.stock, m.way, r.id, "", m.today),
                    ],
                    ["Hàng giữ hạng", r.keep ? "Có" : "Không"],
                  ] as [string, string][])
                : []),
              ["Giá niêm yết", cash(tariff(r, day)?.price ?? 0)],
              ["Mô tả", r.description],
            ]}
          />
          {r.nature === "Combo" && (
            <Facts
              items={[
                ["Giá mua lẻ", cash(retailValue(m.db, r, day))],
                [
                  "Chênh lệch mua lẻ − combo",
                  cash(
                    retailValue(m.db, r, day) - (tariff(r, day)?.price ?? 0),
                  ),
                ],
                ["Có thể bán", num(m.stock(r.id).available) + " combo"],
              ]}
            />
          )}
          {r.parts?.map((p) => (
            <p key={p.sku}>
              {p.sku} · {m.db[p.sku]?.name} × {p.qty}
            </p>
          ))}
          {r.unit === "m²" && <Size row={r} />}
        </>
      )}
      {section === "Giá" &&
        [...(r.prices ?? [])].reverse().map((v) => (
          <div key={v.from}>
            <h3>
              {vi(v.from)} · {v.from > day ? "Đặt lịch" : "Bảng giá"}
            </h3>
            <Facts
              items={[
                ["Niêm yết", cash(v.price)],
                ["Đại lý", cash(v.dealer ?? v.price)],
                ["Nhà thầu", cash(v.builder ?? v.price)],
                ["Dự án", cash(v.project ?? v.price)],
              ]}
            />
          </div>
        ))}
      {section === "Tồn kho" && (
        <p>
          Mức tối thiểu của toàn công ty: {num(r.minStock ?? 0)} {r.unit}. Hàng
          lỗi không tính vào tồn thực.
        </p>
      )}
      {section === "Tồn kho" &&
        warehouses.map((w) => {
          const s = m.stock(r.id, w);
          return (
            <section key={w}>
              <h3>{w}</h3>
              <p>
                Thực {num(s.actual)} · Giữ {num(s.held)} · Khả dụng{" "}
                {num(s.available)} · Hàng lỗi {num(s.defective ?? 0)}
              </p>
              {!!s.shortage && (
                <p className="gold">
                  Còn thiếu {num(s.shortage)} {r.unit} để giữ đủ hàng.
                </p>
              )}
              {Object.entries(s.orders)
                .filter(([id]) => m.db[id])
                .map(([id, n]) => (
                  <a
                    className="sx-link"
                    key={id}
                    href={m.href("crm-orders", { view: id })}
                  >
                    {id} · Giữ {n}
                  </a>
                ))}
            </section>
          );
        })}
      {section === "Giao dịch" && (
        <>
          <b>Doanh số theo tháng · gồm VAT</b>
          <Facts
            items={Array.from({ length: 12 }, (_, i) => [
              "Tháng " + (i + 1),
              cash(
                sum(links, (x) =>
                  x.kind === "order"
                    ? productSales(
                        x,
                        [r.id],
                        monthKey(i) + "-01",
                        monthKey(i) + "-31",
                      )
                    : 0,
                ),
              ),
            ])}
          />
          {links.map((x) => (
            <a
              key={x.id}
              className="sx-link"
              href={m.href(
                x.kind === "order"
                  ? "crm-orders"
                  : x.kind === "deal"
                    ? "crm-deals"
                    : "crm-quotes",
                { view: x.id },
              )}
            >
              {x.id} · {m.db[x.customer ?? ""]?.name} · {x.status}
            </a>
          ))}
        </>
      )}
      {section === "Bảo hành" && (
        <p>
          {r.warranty} tháng · {r.terms || "Theo thỏa thuận bàn giao"}
        </p>
      )}
      {section === "Tài liệu" && (
        <>
          <ProductFiles brand={r.brand} />
          <a className="sx-link" href={m.href("crm-media")}>
            Tra cứu catalogue, bản vẽ, mặt cắt và video
          </a>
        </>
      )}
      {section === "Lịch sử" && <Timeline id={r.id} />}
    </RecordDialog>
  );
}
export function Toggle({ row }: { row: Row }) {
  const m = useSales();
  return (
    <Dialog
      title={row.active ? "Ngừng theo dõi" : "Mở lại"}
      save="Xác nhận"
      onSave={(f) => {
        if (
          m.run({
            id: row.id,
            action: "toggle",
            reason: read(f, "reason"),
            confirmStop: f.has("confirmStop"),
          })
        )
          m.close();
      }}
    >
      <p>{row.name} · Giữ lại toàn bộ giao dịch.</p>
      <StopCheck row={row} />
      <Field name="reason" label="Lý do" required />
    </Dialog>
  );
}
function Bulk({ source, rows }: { source?: Row; rows: Row[] }) {
  const m = useSales(),
    mode = m.params.op;
  const [cmds, preview] = useState<Command[]>([]),
    [remove, skip] = useState<string[]>([]);
  const selected = cmds.filter((x) => !remove.includes(x.id));
  const [error, bad] = useState("");
  function compute(f: FormData) {
    if (cmds.length) {
      ensure(selected.length, "Chọn ít nhất một dòng.");
      if (m.run(selected, "Đã lưu " + selected.length + " mã.")) m.close();
      return;
    }
    const seen = new Set<string>();
    function product(
      id: string,
      d: Partial<Row>,
      i: number,
      allow = false,
    ): Command {
      const key = id.trim().toUpperCase(),
        before = m.db[key];
      ensure(
        key &&
          /^[\p{L}\d_-]+$/u.test(key) &&
          !seen.has(key) &&
          (!before || (allow && before.kind === "product")),
        "Dòng " + i + " · Mã không hợp lệ hoặc trùng " + key,
      );
      seen.add(key);
      return { id: key, action: "save", data: { ...d, kind: "product" } };
    }
    const next: Command[] = [];
    if (mode === "variants" && source) {
      const colors = read(f, "colors").split(","),
        sizes = read(f, "sizes").split(",");
      for (const color of colors)
        for (const spec of sizes) {
          const id =
            source.id +
            "-" +
            searchKey(color.trim() + "-" + spec.trim()).replace(
              /[^a-z0-9]+/g,
              "-",
            );
          next.push(
            product(
              id,
              { ...source, color: color.trim(), spec: spec.trim() },
              next.length + 1,
            ),
          );
        }
    } else if (mode === "bulk") {
      const pct = Number(read(f, "pct"));
      for (const r of rows) {
        const old = tariff(r, m.today)!;
        if (read(f, "toggle") && r.active !== (read(f, "toggle") === "on"))
          next.push({ action: "toggle", id: r.id, reason: read(f, "reason") });
        else
          next.push(
            product(
              r.id,
              {
                parent: read(f, "parent") || r.parent,
                brand: read(f, "brand") || r.brand,
                tax: read(f, "tax") ? Number(read(f, "tax")) : r.tax,
                prices: pct
                  ? [
                      ...r.prices!.filter((x) => x.from !== m.today),
                      {
                        ...old,
                        price: adjustedPrice(old.price, pct),
                        from: m.today,
                      },
                    ]
                  : r.prices,
              },
              next.length + 1,
              true,
            ),
          );
      }
    } else {
      const lines = read(f, "rows").split(/\r?\n/);
      ensure(lines.length <= 200, "Tối đa 200 dòng.");
      const errors: string[] = [];
      lines.forEach((line, i) => {
        try {
          const [id, name, group, unit, v, tax = "8", ...other] = line
            .split("\t")
            .map((x) => x.trim());
          const parent = m
            .rows("category")
            .find((c) => c.active && (c.id === group || c.name === group));
          ensure(
            !other.length &&
              parent &&
              name &&
              unit &&
              Number.isSafeInteger(Number(v)) &&
              Number(v) > 0 &&
              Number(tax) >= 0 &&
              Number(tax) <= 100,
            "Dòng " + (i + 1) + " · Kiểm tra tên, loại, đơn vị, giá và thuế.",
          );
          const p = m.db[id.toUpperCase()];
          next.push(
            product(
              id,
              {
                name,
                parent: parent.id,
                nature: p?.nature ?? "Hàng hóa",
                unit,
                tax: Number(tax),
                prices: [
                  ...(p?.prices ?? []).filter((x) => x.from !== m.today),
                  { from: m.today, price: Number(v) },
                ],
              },
              i + 1,
              read(f, "mode") === "Cập nhật theo mã",
            ),
          );
        } catch (e) {
          errors.push((e as Error).message);
        }
      });
      if (errors.length) {
        bad(errors.join(" · "));
        return;
      }
    }
    bad("");
    preview(next);
  }
  return (
    <Dialog
      wide
      title={
        mode === "variants"
          ? "Tạo biến thể"
          : mode === "bulk"
            ? "Cập nhật hàng loạt"
            : "Dán từ Excel"
      }
      save={cmds.length ? "Lưu " + selected.length + " dòng" : "Xem trước"}
      onSave={compute}
    >
      {cmds.length ? (
        <>
          <button
            type="button"
            onClick={() => {
              preview([]);
              skip([]);
            }}
          >
            Nhập lại
          </button>
          {cmds.map((c) => {
            const old = m.db[c.id],
              r = { ...old, ...c.data };
            return (
              <label key={c.id}>
                <input
                  type="checkbox"
                  checked={!remove.includes(c.id)}
                  onChange={(e) =>
                    skip(
                      e.target.checked
                        ? remove.filter((x) => x !== c.id)
                        : [...remove, c.id],
                    )
                  }
                />
                {c.id} · {r.name} {r.color} {r.spec} ·{" "}
                {old
                  ? [
                      old.parent,
                      old.brand,
                      old.tax + "%",
                      cash(tariff(old, m.today)?.price ?? 0),
                    ].join(" ")
                  : "Thêm"}{" "}
                →{" "}
                {c.action === "toggle"
                  ? old.active
                    ? "Ngừng"
                    : "Mở lại"
                  : [
                      r.parent,
                      r.brand,
                      r.tax + "%",
                      cash(tariff(r, m.today)?.price ?? 0),
                    ].join(" ")}
              </label>
            );
          })}
        </>
      ) : mode === "variants" ? (
        <>
          <Field name="colors" label="Màu, cách nhau bằng dấu phẩy" required />
          <Field
            name="sizes"
            label="Quy cách, cách nhau bằng dấu phẩy"
            required
          />
        </>
      ) : mode === "bulk" ? (
        <div className="sx-fields">
          <Field
            name="parent"
            label="Loại mới"
            options={options(m.rows("category"))}
          />
          <Field name="brand" label="Thương hiệu" />
          <Field name="tax" label="Thuế (%)" type="number" max={100} />
          <Field name="pct" label="Thay đổi giá (%)" type="number" min={-99} />
          <Field
            name="toggle"
            label="Chỉ đổi trạng thái"
            options={[
              ["on", "Mở lại"],
              ["off", "Ngừng"],
            ]}
          />
          <Field name="reason" label="Lý do đổi trạng thái" />
        </div>
      ) : (
        <>
          <p>
            Mã · Tên · Loại (VD Phụ kiện) · Đơn vị · Giá (đồng) · Thuế (%). Dán
            tối đa 200 dòng, không gồm tiêu đề.
          </p>
          <Field
            name="mode"
            label="Chế độ"
            options={["Chỉ thêm mới", "Cập nhật theo mã"]}
            value="Chỉ thêm mới"
            required
          />
          <Field
            name="rows"
            type="textarea"
            label="Dữ liệu từ Excel"
            required
          />
        </>
      )}
      {error && (
        <p role="alert" className="red">
          {error}
        </p>
      )}
    </Dialog>
  );
}
function Movement() {
  const m = useSales(),
    [mode, choose] = useState("Nhập kho");
  return (
    <Dialog
      title="Phiếu kho"
      save="Ghi sổ"
      onSave={(f) => {
        const qty = Number(read(f, "qty"));
        ensure(mode === "Điều chỉnh" || qty > 0, "Số lượng phải dương.");
        if (
          m.run({
            action: "save",
            id: m.next("movement"),
            data: {
              kind: "movement",
              name: mode,
              warehouse: read(f, "warehouse"),
              sku: read(f, "sku"),
              to: read(f, "to"),
              qty: mode === "Chuyển kho" ? -qty : qty,
              note: read(f, "note"),
            },
          })
        )
          m.close();
      }}
    >
      <div className="sx-fields">
        <label>
          Nghiệp vụ
          <select value={mode} onChange={(e) => choose(e.target.value)}>
            {["Nhập kho", "Chuyển kho", "Điều chỉnh"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <Field
          name="sku"
          label="Mã hàng"
          required
          options={options(
            m.rows("product").filter((x) => x.nature === "Hàng hóa"),
          )}
        />
        <Field
          name="warehouse"
          label="Kho"
          options={mode === "Chuyển kho" ? warehouses : stockRooms}
          required
        />
        {mode === "Chuyển kho" && (
          <Field name="to" label="Kho nhận" options={stockRooms} required />
        )}
        <Field
          name="qty"
          label="Số lượng"
          type="number"
          min={mode === "Điều chỉnh" ? -100000 : 0.01}
          required
        />
        <Field name="note" label="Lý do" required />
      </div>
    </Dialog>
  );
}
function Points() {
  const m = useSales(),
    [id, pick] = useState("KH-101"),
    [value, amount] = useState(10000000);
  const revenue = sum(
    m.rows("order").filter((o) => o.customer === id),
    (o) => saleValue(o),
  );
  const type = m.params.section || "CKTL",
    base = type === "CKTL" ? revenue : value;
  return (
    <div className="panel sx sx-stack">
      <Tabs names={["CKTL", "CKĐH", "DOIDIEM"]} param="section" />
      <p>Chưa áp dụng tự động · Bảng tính thử nội bộ</p>
      <div className="sx-line">
        <select
          aria-label="Khách hàng"
          value={id}
          onChange={(e) => pick(e.target.value)}
        >
          {m.rows("customer").map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <label>
          Giá trị đơn (đ)
          <input
            type="number"
            min={0}
            value={value}
            onChange={(e) => amount(Number(e.target.value))}
          />
        </label>
      </div>
      {type === "DOIDIEM" ? (
        <p>100.000 đ = 1 điểm · {trialPoints(value)} điểm</p>
      ) : (
        <>
          <p>
            {type === "CKTL" ? "Doanh số năm" : "Đơn hàng"} {cash(base)} · Từ
            100 triệu giảm 1%, từ 500 triệu giảm 2%
          </p>
          <b>Giảm thử {cash(trialDiscount(value, base))}</b>
        </>
      )}
    </div>
  );
}
export function Products() {
  const { params, db } = useSales();
  return params.tab === lotTab || db[params.view]?.kind === "lot" ? (
    <Lots tabs={tabs} />
  ) : (
    <Catalogue />
  );
}
function Catalogue() {
  const m = useSales(),
    p = m.params,
    tab = p.tab || tabs[0],
    row = m.db[p.view],
    items = m.rows("product").sort((a, b) => a.id.localeCompare(b.id));
  const [expanded, expand] = useState<string[]>([]);
  const stock = (r: Row) => m.stock(r.id, p.kho),
    qty = (r: Row) => stock(r).available;
  const low = (r: Row) =>
      r.nature === "Hàng hóa" && qty(r) > 0 && qty(r) < (r.minStock ?? 0),
    out = (r: Row) => r.nature === "Hàng hóa" && qty(r) <= 0;
  const sold = new Set(
    m
      .rows("order")
      .filter((o) => confirmed(o) && o.date.startsWith("2026-12"))
      .flatMap((o) => o.lines?.map((l) => l.sku)),
  );
  const metrics: KPI[] = [
    ["Mã đang bán", items.filter((r) => r.active).length, (r) => r.active],
    ["Tồn khả dụng thấp", items.filter(low).length, low],
    ["Hết hàng", items.filter(out).length, out],
    ["Mã có đơn T12", sold.size, (r) => sold.has(r.id)],
  ];
  const type = (r: Row) => m.db[r.parent ?? ""]?.name || "—",
    status = (r: Row) =>
      !r.active
        ? "Ngừng"
        : r.nature === "Dịch vụ"
          ? "Dịch vụ"
          : out(r)
            ? "Hết hàng"
            : low(r)
              ? "Tồn thấp"
              : "Còn hàng";
  const mode = tab === "Xuất nhập",
    grouped = p.group === "1" && tab === "Danh mục";
  const groups = new Map<string, Row[]>();
  for (const r of items) groups.set(r.name, [...(groups.get(r.name) ?? []), r]);
  const roots = new Set(
    [...groups.values()].filter((a) => a.length > 1).map((a) => a[0].id),
  );
  const rows = mode
    ? m.rows("movement").reverse()
    : tab === "Combo"
      ? items.filter((x) => x.nature === "Combo")
      : grouped
        ? items
            .filter(
              (r) => groups.get(r.name)?.[0] === r || expanded.includes(r.name),
            )
            .sort((a, b) => a.name.localeCompare(b.name))
        : items;
  const cols: Column[] = mode
    ? [
        ["Mã phiếu", (r) => r.id],
        ["Nghiệp vụ", (r) => r.name],
        ["Mã hàng", (r) => r.sku!],
        ["Kho", (r) => r.warehouse!],
        ["Số lượng", (r) => r.qty!],
        ["Ngày", (r) => r.date, (r) => vi(r.date)],
        ["Lý do", (r) => r.note ?? ""],
      ]
    : [
        [
          "Mã",
          (r) =>
            grouped && roots.has(r.id)
              ? (expanded.includes(r.name) ? "− " : "+ ") + r.id
              : r.id,
        ],
        ["Sản phẩm", (r) => r.name],
        ["Biến thể", (r) => r.color ?? "—"],
        ["Loại", type],
        ["ĐVT", (r) => r.unit ?? ""],
        [
          "Giá bán",
          (r) => tariff(r, m.today)?.price ?? 0,
          (r) => cash(tariff(r, m.today)?.price ?? 0),
        ],
        ["Thuế", (r) => r.tax ?? 0, (r) => r.tax + "%"],
        ["Khả dụng", qty, (r) => (r.nature === "Dịch vụ" ? "—" : num(qty(r)))],
        ["Trạng thái", status],
      ];
  if (tab === "Combo")
    cols.push([
      "Mua lẻ",
      (r) => retailValue(m.db, r, m.today),
      (r) => cash(retailValue(m.db, r, m.today)),
    ]);
  if (tab === "Tồn kho")
    cols.splice(
      2,
      5,
      ...warehouses.map((w): Column => [w, (r) => m.stock(r.id, w).available]),
      ["Thực", (r) => stock(r).actual],
      ["Đang giữ", (r) => stock(r).held],
      ["Chờ nhập", (r) => stock(r).shortage ?? 0],
    );
  return (
    <>
      <Grid
        title={tab}
        rows={rows}
        cols={cols}
        metrics={metrics}
        before={
          <>
            <Tabs names={tabs} fresh={[lotTab]} />
            {p.source === "art" && (
              <p>Minh họa sản phẩm bằng SVG · Chưa kết nối dịch vụ tạo ảnh.</p>
            )}
            {tab === tabs[4] && <Points />}
            {tab === "Tồn kho" && (
              <details className="panel sx">
                <summary>Đề nghị nhập thêm</summary>
                {items
                  .filter((r) => out(r) || low(r))
                  .map((r) => (
                    <p key={r.id}>
                      {r.id} · {r.name} · Cần {(r.minStock ?? 0) - qty(r)}{" "}
                      {r.unit}
                    </p>
                  ))}
              </details>
            )}
          </>
        }
        filters={
          mode
            ? []
            : [
                ["Loại", type],
                ["Thương hiệu", (r) => r.brand ?? ""],
                ["Màu", (r) => r.color ?? ""],
                ["Tình trạng", status],
              ]
        }
        card={mode ? undefined : (r) => <Drawing row={r} />}
        open={(r) => {
          if (grouped && roots.has(r.id) && !expanded.includes(r.name))
            expand([...expanded, r.name]);
          else m.set({ view: r.id, section: "", op: "" });
        }}
        bulk={
          !mode && m.leader
            ? (chosen) => (
                <button
                  onClick={() =>
                    m.set({
                      op: "bulk",
                      ids: chosen.map((x) => x.id).join(","),
                    })
                  }
                >
                  Cập nhật hàng loạt
                </button>
              )
            : undefined
        }
        tools={
          <>
            {!mode && (
              <select
                aria-label="Kho"
                value={p.kho ?? ""}
                onChange={(e) => m.set({ kho: e.target.value })}
              >
                <option value="">Tất cả kho</option>
                {warehouses.map((w) => (
                  <option key={w}>{w}</option>
                ))}
              </select>
            )}
            {tab === tabs[0] && (
              <button onClick={() => m.set({ group: grouped ? "" : "1" })}>
                {grouped ? "Theo mã" : "Theo sản phẩm gốc"}
              </button>
            )}
            {m.leader &&
              (mode ? (
                <button
                  className="customer-button primary"
                  onClick={() => m.set({ op: "movement" })}
                >
                  Lập phiếu kho
                </button>
              ) : (
                <>
                  <button onClick={() => m.set({ op: "paste" })}>
                    Dán từ Excel
                  </button>
                  <NewButton label="Thêm hàng hóa" />
                </>
              ))}
          </>
        }
      />
      {m.leader && ["paste", "variants", "bulk"].includes(p.op) ? (
        <Bulk
          source={row}
          rows={items.filter((x) => p.ids?.split(",").includes(x.id))}
        />
      ) : p.op === "movement" && m.leader ? (
        <Movement />
      ) : p.op === "toggle" && row && m.leader ? (
        <Toggle row={row} />
      ) : m.leader &&
        (p.view === "new" || (p.edit && row?.kind === "product")) ? (
        <ProductForm editing={!!p.edit} source={p.copy ? m.db[p.copy] : row} />
      ) : row?.kind === "product" ? (
        <ProductDetail row={row} />
      ) : row?.kind === "movement" ? (
        <Dialog title={row.id} side>
          <Facts
            items={[
              ["Loại", row.name],
              ["Mã", row.sku],
              ["Kho", row.warehouse],
              ["Kho nhận", row.to],
              ["Lý do", row.note],
            ]}
          />
          <Timeline id={row.id} />
        </Dialog>
      ) : p.view ? (
        <Missing />
      ) : null}
    </>
  );
}
function Trial() {
  const m = useSales(),
    [id, set] = useState("KH-101"),
    [sku, pick] = useState("SP-04"),
    [qty, quantity] = useState(10),
    [day, when] = useState(m.today);
  const client = m.db[id],
    product = m.db[sku],
    valid =
      client && product && day && qty > 0 && qty <= 1e6 && tariff(product, day);
  const l = valid && reprice(m.db, [makeLine(product, qty, day)], id, day)[0];
  return (
    <div className="sx panel sx-stack">
      <div className="sx-line">
        <label>
          Khách
          <select value={id} onChange={(e) => set(e.target.value)}>
            {m.rows("customer").map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Hàng hóa
          <select value={sku} onChange={(e) => pick(e.target.value)}>
            {m.rows("product").map((r) => (
              <option key={r.id} value={r.id}>
                {r.id} · {r.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Số lượng
          <input
            type="number"
            value={qty}
            onChange={(e) => quantity(Number(e.target.value))}
          />
        </label>
        <label>
          Ngày
          <input
            type="date"
            value={day}
            onChange={(e) => when(e.target.value)}
          />
        </label>
      </div>
      {l ? (
        <Facts
          items={[
            ["Niêm yết", cash(tariff(product, day)!.price)],
            ["Giá nhóm", cash(l.list)],
            ["Áp dụng", l.why],
            ["Đơn giá", cash(l.base)],
            ["Tổng gồm VAT", cash(totals([l]).amount)],
          ]}
        />
      ) : (
        <p>Chọn ngày có bảng giá và số lượng hợp lệ.</p>
      )}
    </div>
  );
}
export function Rules() {
  const m = useSales(),
    p = m.params,
    cat = m.slug === "crm-product-categories",
    kind = cat ? "category" : "policy",
    rows = m.rows(kind),
    current = m.db[p.view],
    r = current?.kind === kind ? current : undefined;
  const products = m.rows("product"),
    orders = m.rows("order").filter(confirmed);
  const codes = (r: Row) => {
    const ids = descendants(m.db, r.id);
    return products.filter((x) => ids.has(x.parent ?? "")).map((x) => x.id);
  };
  const stock = (r: Row) => sum(codes(r), (id) => m.stock(id).available);
  const sold = (r: Row) =>
    orders.filter((o) => o.lines?.some((l) => codes(r).includes(l.sku)));
  const revenue = (r: Row) =>
    sum(
      sold(r).filter((o) => o.recorded),
      (o) => productSales(o, codes(r)),
    );
  const status = (r: Row) =>
    !r.active
      ? "Ngừng"
      : r.rank && !tiersOf(m.db).apply
        ? "Chờ bật giá theo hạng"
        : r.from && m.today < r.from
          ? "Đặt lịch"
          : r.until && m.today > r.until
            ? "Hết hiệu lực"
            : "Đang áp dụng";
  const overlaps = (r: Row) =>
    rows.some(
      (x) =>
        x !== r &&
        x.active &&
        r.active &&
        x.from! <= r.until! &&
        x.until! >= r.from! &&
        (!x.group || !r.group || x.group === r.group) &&
        (!x.sku || !r.sku || x.sku === r.sku) &&
        (!x.parent || !r.parent || x.parent === r.parent),
    );
  const metrics: KPI[] = cat
    ? [
        ["Loại hàng", rows.length, () => true],
        ["Mã hàng", products.length, (r) => !!codes(r).length],
        [
          "Có giao dịch",
          rows.filter((r) => sold(r).length).length,
          (r) => sold(r).length > 0,
        ],
        [
          "Doanh số gồm VAT",
          short(sum(orders, (o) => saleValue(o))),
          (r) => revenue(r) > 0,
        ],
      ]
    : [
        ["Chính sách", rows.length, () => true],
        ...["Đang áp dụng", "Đặt lịch", "Hết hiệu lực"].map((s): KPI => [
          s,
          rows.filter((r) => status(r) === s).length,
          (r) => status(r) === s,
        ]),
      ];
  const cols: Column[] = cat
    ? [
        ["Loại hàng", (r) => r.name],
        ["Nhóm cha", (r) => m.db[r.parent ?? ""]?.name || "Gốc"],
        ["Số mã", (r) => codes(r).length],
        ["Khả dụng", stock],
        ["Đơn", (r) => sold(r).length],
        ["Doanh số gồm VAT", revenue, (r) => cash(revenue(r))],
        ["Theo dõi", (r) => (r.active ? "Có" : "Ngừng")],
      ]
    : [
        ["Chính sách", (r) => r.name],
        ["Nhóm", (r) => r.group || "Tất cả"],
        ["Từ hạng", (r) => (r.rank ? rankNames[r.rank] : "—")],
        ["Ưu đãi", (r) => r.discount!, (r) => r.discount + "%"],
        ["Ưu tiên", (r) => r.priority!],
        ["Hiệu lực", (r) => vi(r.from) + " – " + vi(r.until)],
        ["Trạng thái", (r) => status(r) + (overlaps(r) ? " · Chồng chéo" : "")],
      ];
  const limits = m.db.settings.limits!,
    tier = m.db.settings.creditTier,
    unset = "Chưa cấu hình";
  function tree(parent: string): React.ReactNode {
    return rows
      .filter((x) => (x.parent || "") === parent)
      .map((x) => (
        <div key={x.id} style={{ paddingLeft: 14 }}>
          <button onClick={() => m.set({ view: x.id, section: "" })}>
            {x.name} · {codes(x).length}
          </button>
          {tree(x.id)}
        </div>
      ));
  }
  return (
    <>
      <Grid
        title={cat ? "Cây loại hàng" : "Chính sách giá"}
        rows={rows}
        cols={cols}
        metrics={metrics}
        tools={
          m.leader && (
            <NewButton label={cat ? "Thêm loại" : "Thêm chính sách"} />
          )
        }
        before={
          cat ? (
            <details className="panel sx">
              <summary>Xem cây phân cấp</summary>
              {tree("")}
            </details>
          ) : (
            <>
              <Tabs
                names={["Chính sách", "Thử giá", "Ngưỡng duyệt", rankTab]}
              />
              {p.tab === rankTab && <RankRules />}
              {p.tab === "Thử giá" && <Trial />}
              {p.tab === "Ngưỡng duyệt" && (
                <section className="panel sx">
                  <Facts
                    items={[
                      [
                        "Ngưỡng QLKD",
                        limits.manager === null
                          ? "Chưa đặt"
                          : limits.manager + "%",
                      ],
                      [
                        "Ngưỡng Giám đốc",
                        limits.director === null
                          ? "Chưa đặt"
                          : limits.director + "%",
                      ],
                      [
                        "QLKD duyệt vượt hạn mức nợ",
                        tier?.over == null ? unset : "Tới " + tier.over + "%",
                      ],
                      [
                        "QLKD duyệt nợ quá hạn",
                        tier?.late == null
                          ? unset
                          : "Tới " + tier.late + " ngày",
                      ],
                    ]}
                  />
                  {m.role === "director" && (
                    <button onClick={() => m.set({ op: "limits" })}>
                      Đặt ngưỡng duyệt
                    </button>
                  )}
                  <Timeline id="settings" />
                </section>
              )}
            </>
          )
        }
      />
      {p.op === "limits" && m.role === "director" ? (
        <Dialog
          title="Ngưỡng duyệt"
          onSave={(f) => {
            const n = (k: string) => (read(f, k) ? Number(read(f, k)) : null);
            if (
              m.run({
                id: "settings",
                action: "save",
                data: {
                  limits: { manager: n("manager"), director: n("director") },
                  creditTier: { over: n("over"), late: n("late") },
                },
              })
            )
              m.close();
          }}
        >
          <div className="sx-fields">
            <Field
              name="manager"
              label="QLKD (%)"
              value={limits.manager ?? ""}
              type="number"
              max={100}
            />
            <Field
              name="director"
              label="Giám đốc (%)"
              type="number"
              max={100}
              value={limits.director ?? ""}
            />
            <Field
              name="over"
              label="QLKD duyệt vượt hạn mức nợ tới (%)"
              type="number"
              max={100}
              value={tier?.over ?? ""}
            />
            <Field
              name="late"
              label="QLKD duyệt nợ quá hạn tới (ngày)"
              type="number"
              step={1}
              value={tier?.late ?? ""}
            />
          </div>
          <p>
            Khi để trống, mọi chiết khấu thêm đều cần QLKD duyệt. Phiếu đang chờ
            giữ nguyên ngưỡng đã gửi. Hai ngưỡng công nợ để trống thì mọi ngoại
            lệ đều do Giám đốc duyệt.
          </p>
        </Dialog>
      ) : p.op === "toggle" && r && m.leader ? (
        <Toggle row={r} />
      ) : m.leader && (p.view === "new" || (r && p.edit)) ? (
        <Dialog
          title={cat ? "Loại hàng hóa" : "Chính sách giá"}
          onSave={(f) => {
            const v = (k: string) => read(f, k),
              n = (k: string) => Number(v(k));
            if (
              m.run({
                id: r?.id ?? m.next(kind),
                action: "save",
                data: {
                  kind,
                  name: v("name"),
                  parent: v("parent"),
                  ...(!cat
                    ? {
                        group: v("group"),
                        rank: n("rank") as Row["rank"],
                        sku: v("sku"),
                        priority: n("priority"),
                        minQty: n("minQty"),
                        threshold: n("threshold"),
                        discount: n("discount"),
                        from: v("from"),
                        until: v("until"),
                      }
                    : {}),
                },
              })
            )
              m.close();
          }}
        >
          <div className="sx-fields">
            <Field name="name" label="Tên" required value={r?.name} />
            <Field
              name="parent"
              label={cat ? "Nhóm cha" : "Loại hàng"}
              options={options(m.rows("category").filter((x) => x !== r))}
              value={r?.parent}
            />
            {!cat && (
              <>
                <Field
                  name="group"
                  label="Nhóm khách"
                  options={buyers}
                  value={r?.group}
                />
                <Field
                  name="rank"
                  label="Từ hạng đại lý"
                  options={[1, 2, 3].map((x) => [String(x), rankNames[x]])}
                  value={r?.rank || ""}
                />
                <Field
                  name="sku"
                  label="Mã hàng"
                  options={options(products)}
                  value={r?.sku}
                />
                {(
                  [
                    ["priority", "Ưu tiên"],
                    ["minQty", "Số lượng từ"],
                    ["threshold", "Giá trị từ (đ)"],
                    ["discount", "Giảm (%)"],
                  ] as const
                ).map(([k, l]) => (
                  <Field
                    key={k}
                    type="number"
                    name={k}
                    label={l}
                    value={r?.[k] ?? 0}
                    max={k === "discount" ? 100 : undefined}
                  />
                ))}
                <Field
                  type="date"
                  name="from"
                  label="Từ ngày"
                  value={r?.from ?? m.today}
                  required
                />
                <Field
                  type="date"
                  name="until"
                  label="Đến ngày"
                  value={r?.until}
                  required
                />
              </>
            )}
          </div>
        </Dialog>
      ) : r ? (
        cat ? (
          <CategoryDetail key={r.id} row={r} cols={cols} />
        ) : (
          <PolicyDetail key={r.id} row={r} cols={cols} />
        )
      ) : p.view ? (
        <Missing />
      ) : null}
    </>
  );
}
