import { RecordDialog } from "./record/RecordDialog";
import { QuoteOverview } from "./record/RecordOverviews";
import {
  Activities,
  Notes,
  activityTab,
  noteTab,
  recordCounts,
} from "./record/RecordTabs";
import {
  ApprovalSteps,
  LinkedOrders,
  PrintQuote,
  Versions,
  quoteTabs,
} from "./record/QuoteTabs";
import { useState } from "react";
import { useSales } from "./useSales";
import {
  Dialog,
  Grid,
  Field,
  read,
  Facts,
  Timeline,
  NewButton,
  Missing,
  Tabs,
  type KPI,
} from "./SalesUI";
import { Reason } from "./People";
import { StockLookup } from "./StockLookup";
import { Drawing } from "./Products";
import { supplyText } from "../../lib/crm/lots";
import { titles } from "../../lib/group/model";
import {
  approvals,
  area,
  makeLine,
  reprice,
  quantity,
  totals,
  vi,
  num,
  cash,
  total,
  plus,
  quoteDays,
  confirmed,
  ensure,
  tariff,
} from "../../lib/crm/sales-calc";
import { type Row, stockRooms, type Line } from "../../lib/crm/sales-model";
import { latest } from "../../lib/crm/sales-store";
import { activeOrder, stoppedSku } from "../../lib/crm/sales-links";
import { RecordLink, RelatedActivities } from "./RecordLink";
import { Exposure } from "./SalesChecks";
export function DocumentForm({
  order = false,
  r,
}: {
  order?: boolean;
  r?: Row;
}) {
  const m = useSales(),
    p = m.params,
    from = m.db[p.from],
    copy = m.db[p.copy],
    source = r || copy || from;
  const q = order
    ? r?.quote
      ? m.db[r.quote]
      : from?.kind === "quote"
        ? from
        : undefined
    : undefined;
  const [customer, set] = useState(
    source?.kind === "customer" ? source.id : (source?.customer ?? ""),
  );
  function blank(item: Row) {
    const w = item.unit === "m²" ? 1000 : 0;
    return makeLine(item, 1, m.today, w, w);
  }
  // A code sent here from the stock lookup joins the draft being changed.
  const wanted = r && !order ? m.db[p.sku] : undefined,
    added =
      wanted?.kind === "product" && wanted.active && tariff(wanted, m.today)
        ? wanted
        : undefined;
  const [items, update] = useState<Line[]>(() => {
    const sizeItem = m.db[p.sku];
    if (sizeItem?.kind === "product" && p.sizes)
      return p.sizes.split(",").flatMap((s) => {
        const [w, h, n] = s.split("x").map(Number);
        return Number.isSafeInteger(w) &&
          Number.isSafeInteger(h) &&
          w > 0 &&
          h > 0 &&
          n >= 1 &&
          n <= 1e6
          ? [makeLine(sizeItem, n, m.today, w, h)]
          : [];
      });
    const lines = (source?.lines ?? []).map((l) => ({ ...l, delivered: 0 }));
    return added ? [...lines, blank(added)] : lines;
  });
  const products = m
    .rows("product")
    .filter(
      (x) =>
        x.active &&
        tariff(x, m.today) &&
        !x.parts?.some((part) => !m.db[part.sku]?.active),
    )
    .sort((a, b) => a.id.localeCompare(b.id));
  const [choice, pick] = useState(p.sku);
  const sku = products.find((x) => x.id === choice)?.id ?? products[0]?.id;
  const [discount, reduce] = useState(source?.discount ?? 0);
  const [said, tell] = useState(
    added ? "Đã thêm " + added.id + " vào báo giá." : "",
  );
  const selected = m.db[customer],
    kind = order ? "order" : "quote",
    id = r?.id ?? m.next(kind);
  const lines = q ? items : reprice(m.db, items, customer, m.today);
  const stopped = stoppedSku(m.db, lines);
  const amount = totals(lines, discount);
  function edit(i: number, data: Partial<Line>) {
    update(lines.map((l, j) => (i === j ? { ...l, ...data } : l)));
  }
  function add(code: string) {
    update([...lines, blank(m.db[code])]);
  }
  return (
    <Dialog
      wide
      touched={!!added}
      title={
        (r ? "Sửa " : order ? "Tạo " : "Lập ") +
        (order ? "đơn hàng" : "báo giá") +
        " · " +
        id
      }
      save="Lưu nháp"
      onSave={(f) => {
        ensure(selected, "Chọn khách hàng.");
        const data: Partial<Row> = {
          kind,
          name: selected.name,
          customer,
          lines,
          discount,
          note: read(f, "note"),
          deal: source?.kind === "deal" ? source.id : source?.deal,
        };
        if (order)
          Object.assign(data, {
            quote: q?.id,
            warehouse: read(f, "warehouse"),
            receiver: read(f, "receiver"),
            address: read(f, "address"),
            due: read(f, "due"),
            eta: read(f, "eta") || undefined,
          });
        else data.until = read(f, "until");
        if (m.run({ id, action: "save", data }, "Đã lưu nháp " + id))
          m.set(
            {
              view: id,
              op: "",
              edit: "",
              copy: "",
              from: "",
              section: "",
              sizes: "",
              sku: "",
            },
            true,
          );
      }}
    >
      <div className="sx-fields" key={customer}>
        <label>
          Khách hàng *
          <select
            required
            disabled={!!q || source?.kind === "deal" || !!source?.deal}
            value={customer}
            onChange={(e) => set(e.target.value)}
          >
            <option value="">Chọn khách hàng</option>
            {m
              .rows("customer")
              .filter(
                (x) =>
                  x.active &&
                  (!order ||
                    q ||
                    m
                      .rows("order")
                      .some((o) => o.customer === x.id && confirmed(o))),
              )
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} · {x.id}
                </option>
              ))}
          </select>
        </label>
        {order ? (
          <>
            <Field
              name="warehouse"
              label="Kho"
              value={
                stockRooms.includes(r?.warehouse ?? "")
                  ? r?.warehouse
                  : stockRooms[0]
              }
              options={stockRooms}
            />
            <Field
              name="receiver"
              label="Người nhận"
              value={r?.receiver || selected?.contact}
            />
            <Field
              name="address"
              label="Địa chỉ giao"
              value={
                r?.address ||
                selected?.shipping ||
                selected?.address ||
                selected?.city
              }
            />
            <Field
              name="due"
              label="Hạn thu"
              type="date"
              value={r?.due || plus(m.today, 14)}
            />
            <Field
              name="eta"
              label="Ngày dự kiến có hàng"
              type="date"
              value={r?.eta}
            />
          </>
        ) : (
          <Field
            name="until"
            label="Hiệu lực đến"
            type="date"
            value={r?.until || plus(m.today, quoteDays)}
            hint={"Tối đa " + quoteDays + " ngày."}
            required
          />
        )}
      </div>
      {q ? (
        <p>Giữ nguyên giá và dòng hàng đã đồng ý theo {q.id}.</p>
      ) : (
        <div className="sx-line">
          <label>
            Hàng hóa
            <select
              aria-label="Mã hàng"
              value={sku ?? ""}
              onChange={(e) => pick(e.target.value)}
            >
              {products.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.id} · {x.name} · {x.color}
                </option>
              ))}
            </select>
          </label>
          <button type="button" disabled={!sku} onClick={() => add(sku)}>
            Thêm dòng
          </button>
        </div>
      )}
      {!order && (
        <details className="sx-lookup">
          <summary>Tra giá và tồn kho</summary>
          <StockLookup
            onAdd={(code) => {
              if (!tariff(m.db[code], m.today))
                return m.warn(code + " chưa có giá đang áp dụng.");
              add(code);
              tell("Đã thêm " + code + " vào báo giá.");
            }}
          />
        </details>
      )}
      {said && (
        <p className="green" role="status">
          {said} Bấm Lưu nháp để giữ.
        </p>
      )}
      {stopped && (
        <p className="red" role="alert">
          Mã {stopped} đã ngừng bán.{" "}
          {q
            ? "Cần lập phiên bản báo giá mới."
            : "Hãy thay hoặc bỏ dòng hàng này trước khi lưu."}
        </p>
      )}
      {lines.map((l, i) => {
        const product = m.db[l.sku],
          size = area(l.width, l.height, l.qty, l.minimum);
        function field(
          key: "qty" | "width" | "height" | "vat" | "price" | "discount",
          label: string,
          max: number,
          min = 0,
        ) {
          return (
            <label>
              {label}
              <input
                aria-label={label + " " + (i + 1)}
                type="number"
                min={min}
                max={max}
                step={
                  key === "discount" ||
                  key === "vat" ||
                  (key === "qty" && !l.width)
                    ? "0.01"
                    : 1
                }
                required={key === "qty" || key === "width" || key === "height"}
                value={l[key]}
                disabled={!!q}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (n >= 0 && n <= max) edit(i, { [key]: n });
                }}
              />
            </label>
          );
        }
        return (
          <section className="panel sx-stack" key={i}>
            <div className="section-title">
              <b>
                {l.sku} · {product.name} · {product.color}
              </b>
              {!q && (
                <button
                  type="button"
                  onClick={() => update(lines.filter((_, j) => i !== j))}
                >
                  Bỏ dòng
                </button>
              )}
            </div>
            {product.unit === "m²" && (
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
                {!q && (
                  <button type="button" onClick={() => add(l.sku)}>
                    Thêm ô cửa
                  </button>
                )}
              </>
            )}
            <div className="sx-line">
              {field("qty", "Số lượng", 1000000, 1)}
              {field("price", "Đơn giá", 1e11)}
              {field("discount", "Giảm dòng (%)", 100)}
              {field("vat", "VAT (%)", 100)}
            </div>
            <div className="section-title">
              <small>
                {l.why} · Chuẩn {cash(l.base)}
                {product.nature === "Hàng hóa" &&
                  " · " + supplyText(m.stock, m.way, l.sku, "", m.today)}
              </small>
              <b>{cash(amount.breakdown[i].amount)}</b>
            </div>
            {l.vat !== product.tax && (
              <p className="gold">Thuế khác mức mặc định {product.tax}%.</p>
            )}
          </section>
        );
      })}
      <div className="sx-fields">
        <label>
          Chiết khấu toàn đơn (%)
          <input
            aria-label="Chiết khấu toàn đơn"
            type="number"
            min={0}
            max={100}
            step=".01"
            disabled={!!q}
            value={discount}
            onChange={(e) =>
              reduce(Math.min(100, Math.max(0, Number(e.target.value))))
            }
          />
        </label>
        <Field name="note" label="Ghi chú" value={r?.note} />
      </div>
      {selected && <Exposure customer={selected.id} amount={amount.amount} />}
      <Amounts lines={lines} discount={discount} />
      <p>
        Chiết khấu so với giá chuẩn {num(totals(lines, discount).rate)}% ·{" "}
        <b>
          {
            ["Bạn tự quyết", "QLKD duyệt", "QLKD rồi Giám đốc duyệt"][
              approvals(totals(lines, discount).rate, m.db.settings.limits!)
                .length
            ]
          }
        </b>
      </p>
    </Dialog>
  );
}
function Amounts({ lines, discount }: { lines: Line[]; discount?: number }) {
  const x = totals(lines, discount);
  return (
    <Facts
      items={[
        ["Tiền hàng", cash(x.catalog)],
        ["Giảm theo chính sách", cash(x.policy)],
        ["Chiết khấu thêm", cash(x.extra) + " · " + num(x.rate) + "%"],
        ["Trước thuế", cash(x.net)],
        ["VAT", cash(x.tax)],
        [
          "Tổng gồm VAT",
          <strong className="amount" key="vat">
            {cash(x.amount)}
          </strong>,
        ],
      ]}
    />
  );
}
export function PrintBody({ r }: { r: Row }) {
  const m = useSales();
  return (
    <section className="sx-document sx-stack">
      <h3>
        VinaKIN Group · {r.kind === "order" ? "Xác nhận đơn hàng" : "Báo giá"}{" "}
        {r.id}
      </h3>
      <p>
        <RecordLink id={r.customer} /> · {vi(r.date)}
        {r.until ? " · Hiệu lực đến " + vi(r.until) : ""}
      </p>
      {r.address && (
        <p>
          {r.receiver} · {r.address}
        </p>
      )}
      {r.lines?.map((l, i) => (
        <div key={i} className="sx-event">
          <b>
            {l.sku} · {m.db[l.sku].name} · {m.db[l.sku].color}
          </b>
          <span>
            {l.width ? l.width + " × " + l.height + " mm · " : ""}
            {num(quantity(l))} {m.db[l.sku].unit} × {cash(l.price)} · CK{" "}
            {l.discount}% · VAT {l.vat}%
          </span>
        </div>
      ))}
      <Amounts lines={r.lines ?? []} discount={r.discount} />
      <p>{r.note}</p>
      <div className="sx-print">Dữ liệu giả định</div>
    </section>
  );
}
export function Approval({ r }: { r: Row }) {
  const m = useSales(),
    next = r.approval?.[r.approved?.length ?? 0];
  if (r.status === "Nháp" && !r.quote)
    return (
      <button
        type="button"
        className="customer-button primary"
        onClick={() =>
          m.run({ id: r.id, action: "submit" }, "Đã kiểm tra ngưỡng duyệt.")
        }
      >
        Trình duyệt
      </button>
    );
  if (r.status !== "Chờ duyệt" || !next) return null;
  return (
    <section className="sx-stack">
      <b>
        Chờ {titles[next]} · Đã qua {r.approved?.length ?? 0} cấp
      </b>
      {r.creator === next || r.sender === next ? (
        <p className="red">Không được tự duyệt. Cần người khác lập và trình.</p>
      ) : (
        m.role === next && (
          <div className="sx-line">
            <button type="button" onClick={() => m.set({ op: "reject" })}>
              Trả lại
            </button>
            <button
              type="button"
              className="customer-button primary"
              onClick={() =>
                m.run(
                  { id: r.id, action: "approve" },
                  "Đã duyệt cấp " + titles[next],
                )
              }
            >
              Duyệt
            </button>
          </div>
        )
      )}
    </section>
  );
}
export function Quotes() {
  const m = useSales(),
    p = m.params,
    rows = m.rows("quote").reverse(),
    cur = m.db[p.view],
    r = cur?.kind === "quote" ? cur : undefined;
  const state = (x: Row) =>
    !latest(m.db, x)
      ? "Bản cũ"
      : x.until! < m.today && x.status !== "Đồng ý" && x.status !== "Từ chối"
        ? "Hết hiệu lực"
        : x.status;
  const stat = (s: string): KPI => [
    s,
    rows.filter((x) => state(x) === s).length,
    (x) => state(x) === s,
  ];
  const versions = rows.filter((x) => x.series === r?.series);
  const deal = r?.deal ? m.db[r.deal] : undefined;
  const linked = r && activeOrder(m.db, r);
  const stopped = r && stoppedSku(m.db, r.lines);
  const closed = !!r?.deal && deal?.status !== "Đang mở";
  const actions = r && (
    <>
      {["Nháp", "Trả lại"].includes(r.status) && (
        <button type="button" onClick={() => m.set({ edit: "1" })}>
          Sửa
        </button>
      )}
      <button type="button" onClick={() => m.set({ view: "new", copy: r.id })}>
        Nhân bản
      </button>
      {!linked &&
        !closed &&
        ["Đã gửi", "Đã duyệt", "Đồng ý", "Từ chối"].includes(r.status) && (
          <button
            type="button"
            onClick={() => {
              if (m.run({ action: "version", id: r.id }))
                m.set({
                  view: r.series + "~" + (versions.length + 1),
                  edit: "1",
                });
            }}
          >
            Tạo phiên bản
          </button>
        )}
      <button type="button" onClick={() => m.set({ op: "print" })}>
        In báo giá
      </button>
    </>
  );
  return (
    <>
      <Grid
        title="Danh sách báo giá"
        rows={rows}
        metrics={[
          stat("Nháp"),
          stat("Chờ duyệt"),
          stat("Đã gửi"),
          stat("Đồng ý"),
        ]}
        tools={<NewButton label="Lập báo giá" />}
        cols={[
          ["Mã báo giá", (x) => x.id],
          ["Khách hàng", (x) => m.db[x.customer!]?.name ?? ""],
          ["Tổng gồm VAT", total, (x) => cash(total(x))],
          ["Trạng thái", state],
          ["Hiệu lực", (x) => x.until ?? "", (x) => vi(x.until)],
          ["Phụ trách", (x) => x.rep],
        ]}
        filters={[
          ["Trạng thái", state],
          ["Nhân viên", (x) => x.rep],
        ]}
      />
      {p.view === "new" || (p.edit && r) ? (
        <DocumentForm r={r} />
      ) : r && p.op === "reject" ? (
        <Reason row={r} action="reject" title="Trả lại báo giá" />
      ) : r && p.op === "print" ? (
        <PrintQuote row={r} />
      ) : r ? (
        <RecordDialog row={r} title={r.id + " · " + state(r)} bar={actions}>
          <Tabs
            names={[
              "Chi tiết",
              quoteTabs.versions,
              quoteTabs.approval,
              quoteTabs.orders,
              activityTab,
              noteTab,
              "Lịch sử",
            ]}
            param="section"
            counts={{
              ...recordCounts(m, r),
              [quoteTabs.versions]: versions.length,
              [quoteTabs.orders]: m
                .rows("order")
                .filter((o) => versions.some((v) => v.id === o.quote)).length,
            }}
          />
          {p.section === quoteTabs.versions ? (
            <Versions key={r.id} row={r} versions={versions} state={state} />
          ) : p.section === "Lịch sử" ? (
            <Timeline id={r.id} />
          ) : p.section === noteTab ? (
            <Notes row={r} />
          ) : p.section === activityTab ? (
            <Activities row={r} />
          ) : p.section === quoteTabs.approval ? (
            <>
              <ApprovalSteps row={r} />
              <Approval r={r} />
            </>
          ) : p.section === quoteTabs.orders ? (
            <LinkedOrders versions={versions} />
          ) : (
            <QuoteOverview r={r}>
              <Approval r={r} />
              {state(r) === "Đã duyệt" && (
                <button
                  type="button"
                  onClick={() =>
                    m.run(
                      { id: r.id, action: "send" },
                      "Đã đánh dấu gửi. Không gửi ra ngoài.",
                    )
                  }
                >
                  Đánh dấu đã gửi · Không gửi ra ngoài
                </button>
              )}
              {!closed && state(r) === "Đã gửi" && (
                <div className="sx-line">
                  <button
                    type="button"
                    onClick={() => m.run({ id: r.id, action: "agree" })}
                  >
                    Khách đồng ý
                  </button>
                  <button
                    type="button"
                    onClick={() => m.run({ id: r.id, action: "decline" })}
                  >
                    Khách từ chối
                  </button>
                </div>
              )}
              {linked && (
                <p>
                  Đã có đơn <RecordLink id={linked.id} /> · Không thể tạo phiên
                  bản mới.
                </p>
              )}
              {state(r) === "Đồng ý" &&
                !closed &&
                deal?.step === 7 &&
                r.until! >= m.today && (
                  <button
                    type="button"
                    onClick={() =>
                      m.run(
                        { id: deal.id, action: "move", step: 8 },
                        "Đã chuyển cơ hội sang bước 8.",
                      )
                    }
                  >
                    Chuyển bước 8
                  </button>
                )}
              {state(r) === "Đồng ý" &&
                !linked &&
                !closed &&
                r.until! >= m.today &&
                (stopped ? (
                  <p className="red" role="alert">
                    Mã {stopped} đã ngừng bán. Cần thay mã trên phiên bản báo
                    giá mới trước khi lập đơn.
                  </p>
                ) : (
                  <a
                    className="sx-link"
                    href={m.href("crm-orders", { view: "new", from: r.id })}
                  >
                    Tạo đơn hàng
                  </a>
                ))}
              {r.deal && (
                <RecordLink id={r.deal} label={"Về cơ hội " + r.deal} />
              )}
              <RelatedActivities row={r} />
              {r.reason && <p>{r.reason}</p>}
              <PrintBody r={r} />
            </QuoteOverview>
          )}
        </RecordDialog>
      ) : p.view && !/^[\da-f]{8}-/.test(p.view) ? (
        <Missing />
      ) : null}
    </>
  );
}
