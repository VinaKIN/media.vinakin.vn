import { useRef, useState } from "react";
import { useSales } from "../useSales";
import { Dialog, Field, read, type Option } from "../SalesUI";
import { reps } from "../../../lib/crm/presentation";
import type { Item, Row } from "../../../lib/crm/sales-model";
import {
  cash,
  ensure,
  num,
  plus,
  returnValue,
  sum,
  vi,
  warrantyEnd,
} from "../../../lib/crm/sales-calc";
import { approvedReturns, careTypes } from "../../../lib/crm/sales-after";
import {
  available,
  canRefund,
  covered,
  docLabels,
  issuable,
  lowStock,
  returnable,
  shortages,
  tabOf,
  uninvoiced,
  type DocKind,
} from "../../../lib/crm/after-view";

const returnReasons = [
  "Sai kích thước",
  "Trầy xước khi giao",
  "Sai mẫu",
  "Lỗi sản xuất",
  "Khách đổi ý",
  "Khác",
];
const refundReasons = ["Trả hàng", "Thu thừa", "Khác"];
export const priorities: Option[] = [
  ["1", "Cao"],
  ["2", "Vừa"],
  ["3", "Thấp"],
];
type Condition = Item["condition"];

export function AfterForm({ kind, row }: { kind: DocKind; row?: Row }) {
  const m = useSales(),
    from = m.db[m.params.from ?? ""]?.kind === "order" ? m.params.from : "";
  const self = row?.id ?? "",
    [orderId, pick] = useState(row?.order ?? from ?? ""),
    [shipment, ship] = useState(row?.shipment ?? ""),
    [qty, count] = useState<Record<number, string>>(() =>
      Object.fromEntries(
        (row?.items ?? []).map((i) => [i.index, String(i.qty)]),
      ),
    ),
    [state, grade] = useState<Record<number, Condition>>(() =>
      Object.fromEntries((row?.items ?? []).map((i) => [i.index, i.condition])),
    ),
    [parts, need] = useState<{ sku: string; qty: string }[]>(
      row?.parts?.map((p) => ({ sku: p.sku, qty: String(p.qty) })) ?? [],
    ),
    submit = useRef(false);
  const order = orderId ? m.db[orderId] : undefined,
    required = !["care", "purchase"].includes(kind);
  const [choices] = useState(() =>
    from || row
      ? []
      : m
          .rows("order")
          .filter((o) => available(m.db, kind, o))
          .reverse(),
  );
  const shipments =
    order && kind === "invoice" ? uninvoiced(m.db, order, self) : [];
  const sent = order && kind === "warranty" ? covered(m.db, order) : [];
  const chosen = sent.find((d) => d.code + "|" + d.index === shipment);
  const lines = !order
    ? []
    : kind === "return"
      ? returnable(m.db, order, self)
      : kind === "stockout"
        ? issuable(m.db, order, self)
        : kind === "invoice"
          ? (shipments.find((s) => s.code === shipment)?.items ?? [])
          : [];
  const amountOf = (index: number, left: number) => {
    // Requests start from everything that is left; a return starts from nothing.
    const text = qty[index] ?? (kind === "return" ? "" : String(left));
    return Number(text) || 0;
  };
  const items = lines
    .map(({ index, left }) => ({
      index,
      qty: amountOf(index, left),
      value: 0,
      condition: state[index] ?? ("Còn bán được" as const),
    }))
    .filter((i) => i.qty > 0);
  const done = order ? approvedReturns(m.db, order.id) : [];
  const value =
    order && kind === "return"
      ? sum(items, (i) => returnValue(order, done, i.index, i.qty))
      : 0;
  const choose = (id: string) => {
    pick(id);
    ship("");
    count({});
    grade({});
    if (kind === "purchase" && m.db[id])
      need(
        shortages(m.db, m.db[id], m.stock).map((p) => ({
          sku: p.sku,
          qty: String(p.qty),
        })),
      );
  };
  const client = m.db[order?.customer ?? row?.customer ?? ""];
  const close = () =>
    from
      ? m.set({ view: from, op: "", from: "", section: "Sau bán" }, true)
      : m.close();
  const name = (index: number) => {
    const l = order!.lines![index];
    return l.sku + " · " + (m.db[l.sku]?.name ?? "");
  };
  const unit = (index: number) => m.db[order!.lines![index].sku]?.unit ?? "";
  const low = lowStock(m.db, m.stock);

  function save(f: FormData) {
    const get = (k: string) => read(f, k),
      data: Partial<Row> = { kind, note: get("note") };
    if (orderId) data.order = orderId;
    if (["return", "stockout", "invoice"].includes(kind)) {
      ensure(items.length, "Nhập số lượng cho ít nhất một dòng.");
      data.items = items;
    }
    if (kind === "return") data.reason = get("reason");
    if (kind === "refund") {
      data.reason = get("reason");
      data.amount = Number(get("amount"));
    }
    if (kind === "invoice")
      Object.assign(data, {
        shipment,
        org: get("org"),
        taxId: get("taxId"),
        address: get("address"),
        email: get("email"),
      });
    if (kind === "warranty") {
      ensure(chosen, "Chọn dòng đã giao.");
      Object.assign(data, {
        shipment: chosen.code,
        items: [
          {
            index: chosen.index,
            qty: Number(get("qty")),
            value: 0,
            condition: "Còn bán được",
          },
        ],
        eta: get("eta") || undefined,
        receiver: get("receiver"),
      });
    }
    if (kind === "care")
      Object.assign(data, {
        name: get("name"),
        customer: order?.customer ?? get("customer"),
        group: get("group"),
        priority: Number(get("priority") || 2),
      });
    if (kind === "purchase") {
      const wanted = parts.filter((p) => p.sku && Number(p.qty) > 0);
      ensure(wanted.length, "Chọn mã hàng cần mua.");
      ensure(
        new Set(wanted.map((p) => p.sku)).size === wanted.length,
        "Mỗi mã chỉ ghi một dòng.",
      );
      data.parts = wanted.map((p) => ({ sku: p.sku, qty: Number(p.qty) }));
    }
    const id = row?.id ?? m.next(kind),
      send = submit.current;
    submit.current = false;
    if (
      m.run(
        [
          { id, action: "save", data },
          ...(send ? [{ id, action: "submit" as const }] : []),
        ],
        (send ? "Đã gửi " : "Đã lưu ") + id,
      )
    )
      m.set(
        { view: id, op: "", from: "", edit: "", section: "", tab: tabOf(kind) },
        true,
      );
  }
  const drafts = ["return", "refund", "invoice"].includes(kind);
  return (
    <Dialog
      wide={["return", "invoice", "stockout", "purchase"].includes(kind)}
      title={(row ? "Sửa " + row.id + " · " : "Lập phiếu · ") + docLabels[kind]}
      save={drafts ? "Lưu nháp" : "Lưu phiếu"}
      onClose={row ? () => m.set({ edit: "" }, true) : close}
      onSave={save}
      bar={
        drafts && (
          <button type="submit" onClick={() => (submit.current = true)}>
            {kind === "invoice" ? "Lưu và gửi đề nghị" : "Lưu và trình duyệt"}
          </button>
        )
      }
    >
      {kind === "invoice" && (
        <p className="gold">
          CRM không tạo hóa đơn. Phiếu này chỉ gửi thông tin cho Kế toán.
        </p>
      )}
      {kind === "refund" && (
        <p className="gold">Chỉ ghi nhận trên CRM, không chuyển tiền thật.</p>
      )}
      {kind === "purchase" && (
        <p className="gold">
          Phiếu nội bộ, không ghi giá mua và không tự cộng tồn.
        </p>
      )}
      <div className="sx-fields">
        {from || row ? (
          (order || row?.order) && (
            <p>
              Đơn <b>{orderId}</b> · {client?.name}
            </p>
          )
        ) : (
          <label>
            Đơn hàng{required ? " *" : ""}
            <select
              value={orderId}
              required={required}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">
                {required ? "Chọn đơn hàng" : "Không gắn đơn"}
              </option>
              {choices.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.id} · {o.name} · {vi(o.date)}
                </option>
              ))}
            </select>
            {required && !choices.length && (
              <small>Chưa có đơn nào đủ điều kiện lập phiếu này.</small>
            )}
          </label>
        )}
        {kind === "invoice" && order && (
          <label>
            Phiếu giao *
            <select
              required
              value={shipment}
              onChange={(e) => {
                ship(e.target.value);
                count({});
              }}
            >
              <option value="">Chọn phiếu giao</option>
              {shipments.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.code} · {vi(s.date)}
                </option>
              ))}
            </select>
            {!shipments.length && (
              <small>Các lần giao đã có đề nghị hóa đơn hoặc chưa giao.</small>
            )}
          </label>
        )}
        {kind === "warranty" && order && (
          <label>
            Dòng đã giao *
            <select
              required
              value={shipment}
              onChange={(e) => ship(e.target.value)}
            >
              <option value="">Chọn dòng đã giao</option>
              {sent.map((d) => (
                <option key={d.code + d.index} value={d.code + "|" + d.index}>
                  {name(d.index)} · giao {vi(d.date)} · {num(d.left)}{" "}
                  {unit(d.index)}
                </option>
              ))}
            </select>
          </label>
        )}
        {kind === "care" && !order && (
          <Field
            name="customer"
            label="Khách hàng"
            required
            value={row?.customer}
            options={m
              .rows("customer")
              .filter((c) => c.active)
              .map((c) => [c.id, c.name + " · " + c.id])}
          />
        )}
      </div>

      {lines.map(({ index, left }) => (
        <fieldset key={index} className="sx-fields">
          <legend>{name(index)}</legend>
          <label>
            Số lượng ({unit(index)})
            <input
              type="number"
              min={0}
              max={left}
              step="any"
              value={qty[index] ?? (kind === "return" ? "" : String(left))}
              onChange={(e) => count({ ...qty, [index]: e.target.value })}
            />
            <small>
              Tối đa {num(left)} {unit(index)}
            </small>
          </label>
          {kind === "return" && (
            <label>
              Tình trạng
              <select
                value={state[index] ?? "Còn bán được"}
                onChange={(e) =>
                  grade({ ...state, [index]: e.target.value as Condition })
                }
              >
                <option>Còn bán được</option>
                <option>Hàng lỗi</option>
              </select>
            </label>
          )}
        </fieldset>
      ))}
      {order && !lines.length && ["return", "stockout"].includes(kind) && (
        <p>
          {kind === "return"
            ? "Đơn chưa giao hàng, hoặc đã trả hết số đã giao."
            : "Đơn đã giao đủ, hoặc phần còn lại đang có yêu cầu xuất."}
        </p>
      )}
      {kind === "return" && order && (
        <p role="status">
          Giá trị trả gồm VAT: <b>{cash(value)}</b>. Chỉ trừ vào đơn sau khi
          được duyệt.
        </p>
      )}

      <div className="sx-fields">
        {kind === "refund" && order && (
          <Field
            key={order.id}
            name="amount"
            type="number"
            label="Số tiền hoàn (đ)"
            min={1}
            step={1}
            max={canRefund(m.db, order, self)}
            value={row?.amount ?? canRefund(m.db, order, self)}
            hint={"Tối đa " + cash(canRefund(m.db, order, self))}
            required
          />
        )}
        {(kind === "return" || kind === "refund") && (
          <Field
            name="reason"
            label="Lý do"
            required
            value={row?.reason}
            options={kind === "return" ? returnReasons : refundReasons}
          />
        )}
        {kind === "invoice" && order && (
          <>
            <Field
              name="org"
              label="Tên đơn vị mua"
              value={row?.org ?? client?.name}
              required
            />
            <Field
              name="taxId"
              label="Mã số thuế"
              value={row?.taxId ?? client?.taxId}
            />
            <Field
              name="address"
              label="Địa chỉ hóa đơn"
              value={row?.address ?? client?.address ?? client?.city}
            />
            <Field
              name="email"
              type="email"
              label="Email nhận hóa đơn"
              value={row?.email ?? client?.email}
            />
          </>
        )}
        {kind === "warranty" && chosen && (
          <>
            <Field
              key={shipment}
              name="qty"
              type="number"
              label={"Số lượng (" + unit(chosen.index) + ")"}
              min={0.01}
              max={chosen.left}
              value={Math.min(1, chosen.left)}
              hint={
                "Bảo hành đến " +
                vi(
                  warrantyEnd(
                    chosen.date,
                    chosen.months ??
                      m.db[order!.lines![chosen.index].sku]?.warranty ??
                      0,
                  ),
                )
              }
              required
            />
            <Field
              name="eta"
              type="date"
              label="Hẹn xử lý"
              value={plus(m.today, 3)}
            />
            <Field
              name="receiver"
              label="Người xử lý"
              options={m.leader ? reps : [reps[0]]}
            />
          </>
        )}
        {kind === "care" && (
          <>
            <Field name="name" label="Nội dung" value={row?.name} required />
            <Field
              name="group"
              label="Loại phiếu"
              options={careTypes}
              value={row?.group}
              required
            />
            <Field
              name="priority"
              label="Ưu tiên"
              options={priorities}
              value={row?.priority ?? 2}
            />
          </>
        )}
      </div>
      {kind === "purchase" && (
        <>
          {parts.map((part, i) => (
            <div key={i} className="sx-fields">
              <label>
                Mã hàng
                <select
                  value={part.sku}
                  onChange={(e) =>
                    need(
                      parts.map((p, n) =>
                        n === i ? { ...p, sku: e.target.value } : p,
                      ),
                    )
                  }
                >
                  <option value="">Chọn mã hàng</option>
                  {m
                    .rows("product")
                    .filter((p) => p.active && p.nature === "Hàng hóa")
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.id} · {p.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Số lượng {m.db[part.sku]?.unit}
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={part.qty}
                  onChange={(e) =>
                    need(
                      parts.map((p, n) =>
                        n === i ? { ...p, qty: e.target.value } : p,
                      ),
                    )
                  }
                />
              </label>
              <button
                type="button"
                onClick={() => need(parts.filter((_, n) => n !== i))}
              >
                Bỏ dòng
              </button>
            </div>
          ))}
          <div className="sx-line">
            <button
              type="button"
              onClick={() => need([...parts, { sku: "", qty: "1" }])}
            >
              Thêm mã hàng
            </button>
            {order && (
              <button
                type="button"
                onClick={() =>
                  need(
                    shortages(m.db, order, m.stock).map((p) => ({
                      sku: p.sku,
                      qty: String(p.qty),
                    })),
                  )
                }
              >
                Lấy phần thiếu của đơn
              </button>
            )}
            {low.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  need(low.map((p) => ({ sku: p.sku, qty: String(p.qty) })))
                }
              >
                Lấy hàng dưới mức tồn ({low.length})
              </button>
            )}
          </div>
          {order && !shortages(m.db, order, m.stock).length && (
            <p>Đơn này không thiếu hàng.</p>
          )}
        </>
      )}
      <Field
        name="note"
        type="textarea"
        label={kind === "warranty" ? "Mô tả lỗi" : "Ghi chú"}
        value={row?.note}
        required={kind === "warranty"}
      />
    </Dialog>
  );
}
