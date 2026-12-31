import { useState } from "react";
import { RecordFields, useReadFields } from "../../shared/record/RecordFields";
import { Combo } from "../../shared/ui/Combo";
import {
  Drafted,
  FormError,
  MoneyInput,
  SeedWhen,
  useDraft,
  useKept,
} from "../../shared/ui/form";
import { docsOf } from "../../modules/settings/public";
import {
  approvals,
  cash,
  confirmed,
  ensure,
  makeLine,
  num,
  plus,
  reprice,
  sum,
  total,
  totals,
  vi,
} from "../../lib/crm/sales-calc";
import { stockRooms, type Line, type Row } from "../../lib/crm/sales-model";
import { latest } from "../../lib/crm/sales-store";
import { activeOrder, stoppedSku } from "../../lib/crm/sales-links";
import { ClientPicker } from "./ClientPicker";
import { freshLine, LinesEditor, renewLines, sellable } from "./LinesEditor";
import { Amounts } from "./Quotes";
import { placeText } from "./record/PersonForms";
import { Exposure } from "./SalesChecks";
import { Dialog, Field, ListField, options, read } from "./SalesUI";
import { useSales } from "./useSales";

const origins = {
  "": "Đơn mới",
  quote: "Từ báo giá",
  deal: "Từ cơ hội",
  order: "Đặt lại đơn cũ",
};
type Origin = keyof typeof origins;

// Where a new order comes from, asked before anything is typed.
function OrderOrigin() {
  const m = useSales(),
    from = m.db[m.params.from] ?? m.db[m.params.copy],
    now: Origin =
      from?.kind === "quote" || from?.kind === "order" ? from.kind : "",
    [kind, pick] = useState<Origin>(now);
  const rows =
    kind === "quote"
      ? m
          .rows("quote")
          .filter(
            (q) =>
              q.status === "Đồng ý" &&
              latest(m.db, q) &&
              (!q.until || q.until >= m.today) &&
              !activeOrder(m.db, q),
          )
      : kind === "deal"
        ? m.rows("deal").filter((d) => d.status === "Đang mở" && d.rep)
        : kind === "order"
          ? m.rows("order").filter((o) => o.status !== "Nháp")
          : [];
  return (
    <section className="sx-stack" aria-label="Nguồn tạo đơn">
      <div className="sx-line" role="group" aria-label="Tạo đơn từ">
        {(Object.keys(origins) as Origin[]).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={k === kind}
            onClick={() => {
              pick(k);
              if (!k && now) m.set({ from: "", copy: "" }, true);
            }}
          >
            {origins[k]}
          </button>
        ))}
      </div>
      {kind && (
        <Combo
          label={
            kind === "quote"
              ? "Báo giá khách đã đồng ý"
              : kind === "deal"
                ? "Cơ hội đang mở"
                : "Đơn cũ"
          }
          value={kind === now ? from?.id : ""}
          options={rows
            .slice()
            .reverse()
            .map((x) => [
              x.id,
              [x.id, m.db[x.customer ?? ""]?.name, vi(x.date), cash(total(x))]
                .filter(Boolean)
                .join(" · "),
            ])}
          onPick={(id) => {
            if (!id) return;
            if (kind === "deal")
              m.set({ view: id, op: "convert", from: "", copy: "" });
            else if (kind === "quote") m.set({ from: id, copy: "" }, true);
            else m.set({ copy: id, from: "" }, true);
          }}
          hint={
            kind === "order"
              ? "Lấy lại mã và số lượng; giá và tồn theo hôm nay."
              : kind === "deal"
                ? "Mở cơ hội và hộp Sinh đơn hàng."
                : "Giữ nguyên giá đã chốt trên báo giá."
          }
        />
      )}
    </section>
  );
}

export function DocumentForm(props: { order?: boolean; r?: Row }) {
  const p = useSales().params,
    id =
      (props.order ? "order:" : "quote:") +
      (props.r?.id ?? "new:" + [p.from, p.copy, p.sku].join("/"));
  return (
    <Drafted key={id} id={id}>
      <DocumentBody {...props} />
    </Drafted>
  );
}
function DocumentBody({ order = false, r }: { order?: boolean; r?: Row }) {
  const m = useSales(),
    p = m.params,
    draft = useDraft(),
    from = m.db[p.from],
    copy = m.db[p.copy],
    source = r || copy || from,
    kind = order ? "order" : "quote",
    docs = docsOf(m.db.settings);
  const q = order
    ? r?.quote
      ? m.db[r.quote]
      : from?.kind === "quote"
        ? from
        : undefined
    : undefined;
  // Ordering without a quote is for people who have bought before.
  const buyers = new Set(
    order && !q
      ? m
          .rows("order")
          .filter(confirmed)
          .map((o) => o.customer)
      : [],
  );
  // Ordering again: the goods of the old order at today's prices.
  const again = !r && order && copy?.kind === "order" ? copy : undefined,
    renewed = again && renewLines(m.db, again.lines ?? [], m.today);
  // A code sent here from the stock lookup joins the draft being changed.
  const wanted = r && !order ? m.db[p.sku] : undefined,
    added = sellable(m.db, wanted, m.today) ? wanted : undefined;
  const [kept, keep] = useKept(() => {
    const product = m.db[p.sku];
    let lines: Line[];
    if (product?.kind === "product" && p.sizes)
      lines = p.sizes.split(",").flatMap((s) => {
        const [w, h, n] = s.split("x").map(Number);
        return Number.isSafeInteger(w) &&
          Number.isSafeInteger(h) &&
          w > 0 &&
          h > 0 &&
          n >= 1 &&
          n <= 1e6
          ? [makeLine(product, n, m.today, w, h)]
          : [];
      });
    else {
      lines = (renewed ? renewed.lines : (source?.lines ?? [])).map((l) => ({
        ...l,
        delivered: 0,
      }));
      if (added) lines = [...lines, freshLine(added, m.today)];
    }
    return {
      customer:
        source?.kind === "customer" ? source.id : (source?.customer ?? ""),
      lines,
      discount: again ? 0 : (source?.discount ?? 0),
      plan: r?.plan ?? [],
      // Which of the customer's delivery addresses was picked, if any.
      place: -1,
    };
  });
  const { customer, discount, plan } = kept,
    selected = m.db[customer],
    id = r?.id ?? m.next(kind),
    readAll = useReadFields(kind);
  const lines = q ? kept.lines : reprice(m.db, kept.lines, customer, m.today),
    stopped = stoppedSku(m.db, lines),
    sums = totals(lines, discount);
  const places = selected?.places ?? [],
    place = places[kept.place],
    main = places.find((x) => x.main),
    // What the document already says, unless it was for somebody else.
    same =
      source && source.kind !== "customer" && source.customer === customer
        ? source
        : undefined;
  const dealFixed =
    !!r?.deal || source?.kind === "deal" || (!!copy?.deal && !again);
  const text = (key: "taxId" | "billing" | "invoiceEmail") =>
    r?.[key] || selected?.[key];
  const setPlan = (i: number, data: Partial<(typeof plan)[number]>) =>
    keep({
      ...kept,
      plan: plan.map((x, j) => (j === i ? { ...x, ...data } : x)),
    });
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
        if (!selected) throw new FormError({ customer: "Chọn khách hàng." });
        const get = (k: string) => read(f, k);
        const data: Partial<Row> = {
          ...readAll(f),
          kind,
          name: selected.name,
          customer,
          lines,
          discount,
          deal: dealFixed
            ? (r?.deal ?? (source?.kind === "deal" ? source.id : copy?.deal))
            : order
              ? undefined
              : get("deal") || undefined,
        };
        for (const k of ["contact", "issued"] as const)
          if (f.has(k)) data[k] = get(k) || undefined;
        for (const k of ["address", "terms"] as const)
          if (f.has(k)) data[k] = get(k);
        if (order) {
          for (const k of [
            "receiver",
            "phone",
            "billing",
            "taxId",
            "invoiceEmail",
          ] as const)
            if (f.has(k)) data[k] = get(k);
          ensure(
            sum(plan, (x) => x.amount) <= sums.amount,
            "Lịch thu vượt tổng tiền của đơn.",
          );
          Object.assign(data, {
            quote: q?.id,
            warehouse: get("warehouse"),
            due: get("due"),
            plan: plan.filter((x) => x.date && x.amount > 0),
          });
        } else data.until = get("until");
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
      {order && !r && <OrderOrigin />}
      {again && (
        <p role="status">
          Đặt lại theo {again.id}. Giá theo bảng giá hôm nay, không chép giá và
          mức giảm cũ.
          {renewed?.gone.length
            ? " Đã bỏ " +
              [...new Set(renewed.gone)].join(", ") +
              " vì là hàng tặng hoặc không còn bán."
            : ""}
        </p>
      )}
      <SeedWhen
        key={customer + kept.place}
        holds={
          !!draft?.seed &&
          (draft.seed.state as typeof kept | undefined)?.customer ===
            customer &&
          (draft.seed.state as typeof kept).place === kept.place
        }
      >
        <RecordFields
          kind={kind}
          row={
            again
              ? {
                  ...again,
                  issued: undefined,
                  eta: undefined,
                  deadline: undefined,
                  extra: undefined,
                }
              : same?.kind === "deal" && !same.place && same.site && m.db[same.site]?.kind === "site"
                ? { ...same, place: m.db[same.site].name } : same
          }
          slots={{
            customer: () => (
              <ClientPicker
                name="customer"
                value={customer}
                onPick={(code) => keep({ ...kept, customer: code, place: -1 })}
                required
                disabled={!!q || dealFixed}
                // A first order goes through a quote, so no new customer here.
                add={!order}
                only={order && !q ? (x) => buyers.has(x.id) : undefined}
              />
            ),
            contact: (f) => (
              <Field
                name="contact"
                label={f.label}
                required={f.need}
                options={options(
                  m
                    .rows("contact")
                    .filter((x) => x.customer === customer && x.active),
                )}
                value={same?.contact && m.db[same.contact] ? same.contact : ""}
              />
            ),
            until: (f) => (
              <Field
                name="until"
                label={f.label}
                type="date"
                value={r?.until || plus(m.today, docs.quoteDays)}
                hint={"Tối đa " + docs.quoteDays + " ngày."}
                required
              />
            ),
            deal: (f) => (
              <Field
                name="deal"
                label={f.label}
                disabled={dealFixed}
                required={f.need && !dealFixed}
                options={options(
                  m
                    .rows("deal")
                    .filter(
                      (d) =>
                        d.customer === customer &&
                        d.rep &&
                        (d.status === "Đang mở" || d.id === same?.deal),
                    ),
                )}
                value={source?.kind === "deal" ? source.id : same?.deal}
              />
            ),
            issued: (f) => (
              <Field
                name="issued"
                label={f.label}
                type="date"
                value={r?.issued || r?.date || m.today}
              />
            ),
            ...(!r && {
              note: (f) => (
                <Field
                  name="note"
                  label={f.label}
                  type="textarea"
                  value={
                    copy?.note ||
                    (order ? docs.orderNote : docs.quoteNote) ||
                    f.preset
                  }
                />
              ),
            }),
            warehouse: (f) => (
              <Field
                name="warehouse"
                label={f.label}
                value={
                  stockRooms.includes(same?.warehouse ?? "")
                    ? same?.warehouse
                    : stockRooms[0]
                }
                options={stockRooms}
                required
              />
            ),
            due: (f) => (
              <Field
                name="due"
                label={f.label}
                type="date"
                value={r?.due || plus(m.today, 14)}
              />
            ),
            receiver: (f) => (
              <Field
                name="receiver"
                label={f.label}
                value={
                  place
                    ? place.name || selected?.contact
                    : r?.receiver || main?.name || selected?.contact
                }
              />
            ),
            phone: (f) => (
              <Field
                name="phone"
                label={f.label}
                type="tel"
                value={
                  place
                    ? place.phone || selected?.phone
                    : r?.phone || main?.phone || selected?.phone
                }
              />
            ),
            address: (f) => (
              <Combo
                free
                name="address"
                label={f.label}
                required={f.need}
                options={[
                  ...new Set(
                    [...places.map(placeText), selected?.address].filter(
                      (x): x is string => !!x,
                    ),
                  ),
                ]}
                value={
                  place
                    ? placeText(place)
                    : same?.address ||
                      selected?.shipping ||
                      selected?.address ||
                      selected?.city
                }
                onPick={(v) => {
                  const at = places.findIndex((x) => placeText(x) === v);
                  if (order && at >= 0 && at !== kept.place)
                    keep({ ...kept, place: at });
                }}
              />
            ),
            terms: (f) => (
              <ListField
                list="terms"
                name="terms"
                label={f.label}
                required={f.need}
                value={same?.terms || selected?.terms || f.preset}
              />
            ),
            billing: (f) => (
              <Field
                name="billing"
                label={f.label}
                value={text("billing") || selected?.name}
              />
            ),
            taxId: (f) => (
              <Field name="taxId" label={f.label} value={text("taxId")} />
            ),
            invoiceEmail: (f) => (
              <Field
                name="invoiceEmail"
                label={f.label}
                type="email"
                value={text("invoiceEmail")}
              />
            ),
            plan: () => (
              <div className="ui-wide sx-stack">
                <b>Lịch thu dự kiến</b>
                {plan.map((x, i) => (
                  <div className="sx-line" key={i}>
                    <label>
                      Ngày thu {i + 1}
                      <input
                        type="date"
                        required
                        value={x.date}
                        onChange={(e) => setPlan(i, { date: e.target.value })}
                      />
                    </label>
                    <label>
                      Số tiền {i + 1}
                      <MoneyInput
                        required
                        value={x.amount || ""}
                        onValue={(n = 0) => setPlan(i, { amount: n })}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        keep({
                          ...kept,
                          plan: plan.filter((_, j) => j !== i),
                        })
                      }
                    >
                      Bỏ đợt
                    </button>
                  </div>
                ))}
                <div className="sx-line">
                  <button
                    type="button"
                    disabled={plan.length >= 12}
                    onClick={() =>
                      keep({
                        ...kept,
                        plan: [
                          ...plan,
                          {
                            date: plus(m.today, 14),
                            amount: Math.max(
                              0,
                              sums.amount - sum(plan, (x) => x.amount),
                            ),
                          },
                        ],
                      })
                    }
                  >
                    Thêm đợt thu
                  </button>
                  <small>
                    Còn {cash(sums.amount - sum(plan, (x) => x.amount))} chưa
                    xếp lịch, thu theo hạn thu. Đây là dự kiến, chưa ghi công
                    nợ.
                  </small>
                </div>
              </div>
            ),
          }}
        />
      </SeedWhen>
      {q && <p>Giữ nguyên giá và dòng hàng đã đồng ý theo {q.id}.</p>}
      <LinesEditor
        lines={lines}
        discount={discount}
        locked={!!q}
        onChange={(next) => keep({ ...kept, lines: next })}
        said={added ? "Đã thêm " + added.id + " vào báo giá." : ""}
      />
      {stopped && (
        <p className="red" role="alert">
          Mã {stopped} đã ngừng bán.{" "}
          {q
            ? "Cần lập phiên bản báo giá mới."
            : "Hãy thay hoặc bỏ dòng hàng này trước khi lưu."}
        </p>
      )}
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
              keep({
                ...kept,
                discount: Math.min(100, Math.max(0, Number(e.target.value))),
              })
            }
          />
        </label>
      </div>
      {selected && <Exposure customer={selected.id} amount={sums.amount} />}
      <Amounts lines={lines} discount={discount} />
      {sums.rate > 0 && m.db.settings.limits?.director == null && <p className="gold" role="status">Chưa thiết lập ngưỡng duyệt chiết khấu cấp Giám đốc. Kiểm tra cấu hình trước khi trình.</p>}
      <p>
        Chiết khấu so với giá chuẩn {num(sums.rate)}% ·{" "}
        <b>
          {
            ["Bạn tự quyết", "QLKD duyệt", "QLKD rồi Giám đốc duyệt"][
              approvals(sums.rate, m.db.settings.limits!).length
            ]
          }
        </b>
      </p>
    </Dialog>
  );
}
