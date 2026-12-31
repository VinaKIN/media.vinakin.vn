import { useRef, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  CheckCircle2,
  ShoppingCart,
} from "lucide-react";
import { useSales } from "../useSales";
import { Dialog, Facts } from "../SalesUI";
import {
  list,
  steps,
  stockRooms,
  type Row,
} from "../../../lib/crm/sales-model";
import {
  approvals,
  cash,
  components,
  plus,
  quantity,
  totals,
} from "../../../lib/crm/sales-calc";
import { creditStatus } from "../../../lib/crm/sales-links";
import {
  prepareLines,
  quoteEligible,
  type Conversion,
} from "../../../lib/crm/relations-model";
import { OrderLinks } from "./RelationUI";

const stepsUI = ["Đối chiếu nguồn", "Kiểm tra hàng hóa", "Xác nhận"];
const copyLines = (r: Row) =>
  (r.lines ?? []).map(({ sku, qty, vat }) => ({ sku, qty, vat }));
function evaluate(
  db: Record<string, Row>,
  row: Row,
  day: string,
  q: Row | undefined,
  f: Conversion,
) {
  try {
    const ready = prepareLines(db, row, day, q, f.lines);
    const value = totals(ready.lines, ready.discount);
    const queue = ready.bound ? [] : approvals(value.rate, db.settings.limits!);
    const credit = creditStatus(
      db,
      {
        ...row,
        id: "new",
        kind: "order",
        status: "Nháp",
        lines: ready.lines,
        discount: ready.discount,
      },
      day,
    );
    return { ready, value, queue, credit };
  } catch (e) {
    return {
      error:
        e instanceof Error && e.name !== "ZodError"
          ? e.message
          : "Kiểm tra số lượng và VAT của từng dòng.",
    };
  }
}
function Wizard({
  row: d,
  close,
  finish,
}: {
  row: Row;
  close: () => void;
  finish: (id: string) => void;
}) {
  const m = useSales(),
    client = m.db[d.customer!],
    won = d.status === "Thắng";
  const existing = list(m.db, "order").filter(
    (o) => o.deal === d.id && o.status !== "Đã hủy",
  );
  const needExtra = !!existing.length || won;
  const quotes = won
    ? []
    : list(m.db, "quote").filter((q) => quoteEligible(m.db, q, d, m.today));
  const [step, go] = useState(0),
    [busy, setBusy] = useState(false),
    lock = useRef(false);
  const [form, setForm] = useState<Conversion>(() => ({
    key: crypto.randomUUID(),
    quote: quotes.length === 1 ? quotes[0].id : undefined,
    additional: false,
    lines: copyLines(quotes.length === 1 ? quotes[0] : d),
    intent: "draft",
    advance: false,
    warehouse: stockRooms[0],
    address: client?.shipping || client?.address || client?.city || "",
    receiver: client?.contact || "",
    due: plus(m.today, 14),
    eta: d.eta,
    note: "",
  }));
  const patch = (change: Partial<Conversion>) =>
    setForm((old) => ({ ...old, ...change }));
  const q = form.quote ? m.db[form.quote] : undefined;
  const { error, ready, value, queue, credit } = evaluate(
    m.db,
    d,
    m.today,
    q,
    form,
  );
  const current = steps[(d.step ?? 1) - 1];
  const direct = !ready?.bound;
  const needed = new Map<string, number>();
  for (const l of ready?.lines ?? [])
    for (const part of components(l)) {
      if (m.db[part.sku]?.nature === "Hàng hóa")
        needed.set(
          part.sku,
          (needed.get(part.sku) ?? 0) + quantity(l) * part.qty,
        );
    }
  const shortage = [...needed].some(
    ([sku, n]) => m.stock(sku, form.warehouse).available < n,
  );
  const canMove =
    !won && (d.step === 8 || (d.step === 6 && !!d.feedback?.trim()));
  const blocked =
    won || !(d.step === 9 || (d.step === 8 && form.advance))
      ? "Cơ hội cần đạt bước 9 trước khi xác nhận."
      : direct && !d.feedback?.trim()
        ? "Cần phản hồi của khách trên cơ hội."
        : queue?.length
          ? "Cần trình và chờ cấp có thẩm quyền duyệt."
          : credit?.pending
            ? "Cần duyệt ngoại lệ công nợ. Hãy lưu nháp để xử lý."
            : !form.receiver.trim() || !form.address.trim() || !form.due
              ? "Bổ sung người nhận, địa chỉ giao và hạn thu."
              : shortage && (!form.eta || form.eta < m.today)
                ? "Thiếu hàng, cần ngày dự kiến hợp lệ."
                : "";
  const next = () => {
    if (lock.current) return;
    if (needExtra && !form.additional)
      return m.warn("Đánh dấu Tạo đơn bổ sung / đợt giao mới để tiếp tục.");
    if (step === 0) {
      go(1);
      return;
    }
    if (error || !ready) return m.warn(error || "Kiểm tra lại hàng hóa.");
    if (step === 1) {
      go(2);
      return;
    }
    if (form.intent === "confirm" && blocked) return m.warn(blocked);
    lock.current = true;
    setBusy(true);
    void m.convert(d.id, form).then((id) => {
      if (id) finish(id);
      else {
        lock.current = false;
        setBusy(false);
      }
    });
  };
  return (
    <Dialog
      title={"Sinh đơn hàng · " + d.id}
      wide
      onClose={() => {
        if (!lock.current) close();
      }}
      save={
        step === 2
          ? busy
            ? "Đang lưu…"
            : "Xác nhận sinh đơn hàng"
          : "Tiếp tục"
      }
      onSave={next}
      bar={
        step > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              go(step - 1);
              m.warn("");
            }}
          >
            Quay lại
          </button>
        )
      }
    >
      <ol className="rel-steps">
        {stepsUI.map((label, i) => (
          <li
            key={label}
            aria-current={i === step ? "step" : undefined}
            data-done={i < step}
          >
            <span>{i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      {step === 0 && (
        <>
          <Facts
            items={[
              ["Cơ hội", d.id + " · " + d.name],
              ["Khách hàng", client?.name],
              ["Người phụ trách", d.rep],
              ["Giai đoạn", d.step + ". " + current],
            ]}
          />
          <div className="rel-chips">
            {m.relations
              .get(d.id)
              ?.tags.filter((t) => t.group === "segment" || t.group === "brand")
              .map((t) => (
                <span key={t.id} className="rel-tag" data-group={t.group}>
                  {t.label}
                </span>
              ))}
          </div>
          {needExtra && (
            <section className="rel-warning">
              <b>
                {existing.length
                  ? "Cơ hội này đã sinh đơn " +
                    existing.map((o) => o.id).join(", ")
                  : "Cơ hội đã Thắng"}
              </b>
              <OrderLinks row={d} />
              {won && (
                <p>
                  Hồ sơ đã Thắng. Khi lưu sẽ tạo cơ hội tiếp nối và liên kết về{" "}
                  {d.id}.
                </p>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={form.additional}
                  onChange={(e) => patch({ additional: e.target.checked })}
                />{" "}
                Tạo đơn bổ sung / đợt giao mới
              </label>
            </section>
          )}
          <label className="rel-field">
            Nguồn dòng hàng
            <select
              value={form.quote ?? ""}
              onChange={(e) => {
                const id = e.target.value;
                patch({
                  quote: id || undefined,
                  lines: copyLines(m.db[id] ?? d),
                  intent: "draft",
                });
              }}
            >
              <option value="">Hàng hóa của cơ hội · Duyệt riêng</option>
              {quotes.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.id} · Khách đã đồng ý
                </option>
              ))}
            </select>
          </label>
          {!q && (
            <p>
              Đơn trực tiếp phải được trình duyệt, kể cả khi nằm trong ngưỡng tự
              động.
            </p>
          )}
        </>
      )}
      {step === 1 && (
        <>
          <div className="rel-lines">
            {form.lines.map((l, i) => (
              <section key={l.sku + i}>
                <div>
                  <b>
                    {l.sku} · {m.db[l.sku]?.name}
                  </b>
                  <small>
                    Khả dụng {m.stock(l.sku, form.warehouse).available} ·{" "}
                    {m.db[l.sku]?.unit}
                  </small>
                </div>
                {(["qty", "vat"] as const).map((k) => (
                  <label key={k}>
                    {k === "qty" ? "Số lượng" : "VAT (%)"}
                    <input
                      type="number"
                      required
                      min={k === "qty" ? 0.01 : 0}
                      max={k === "qty" ? 1e6 : 100}
                      step={k === "qty" ? "any" : 0.01}
                      value={Number.isFinite(l[k]) ? l[k] : ""}
                      onChange={(e) =>
                        patch({
                          lines: form.lines.map((x, j) =>
                            i === j ? { ...x, [k]: e.target.valueAsNumber } : x,
                          ),
                          intent: "draft",
                        })
                      }
                    />
                  </label>
                ))}
                <strong>{value ? cash(value.breakdown[i].amount) : "—"}</strong>
              </section>
            ))}
          </div>
          {shortage && (
            <p className="gold">
              Thiếu hàng khả dụng. Bổ sung ngày dự kiến trước khi xác nhận.
            </p>
          )}
          <div className="sx-fields">
            {(
              [
                ["receiver", "Người nhận"],
                ["address", "Địa chỉ giao"],
                ["due", "Hạn thu"],
                ["eta", "Ngày dự kiến có hàng"],
                ["note", "Ghi chú giao hàng"],
              ] as const
            ).map(([k, label]) => (
              <label key={k}>
                {label}
                <input
                  type={k === "due" || k === "eta" ? "date" : "text"}
                  value={form[k] ?? ""}
                  onChange={(e) =>
                    patch({
                      [k]:
                        (k === "due" || k === "eta") && !e.target.value
                          ? undefined
                          : e.target.value,
                    })
                  }
                />
              </label>
            ))}
            <label>
              Kho
              <select
                value={form.warehouse}
                onChange={(e) => patch({ warehouse: e.target.value })}
              >
                {stockRooms.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
        </>
      )}
      {error && (
        <div className="rel-warning" role="alert">
          {error}
        </div>
      )}
      {step > 0 && ready && value && (
        <>
          {q && direct && (
            <p className="gold">
              Dòng hàng đã thay đổi. {q.id} chỉ dùng để tham khảo. Đơn sẽ được
              duyệt riêng.
            </p>
          )}
          <div className="rel-amount">
            <span>
              Trước thuế <b>{cash(value.net)}</b>
            </span>
            <span>
              VAT <b>{cash(value.tax)}</b>
            </span>
            <span>
              Tổng gồm VAT <strong>{cash(value.amount)}</strong>
            </span>
          </div>
          <small>
            {ready.bound
              ? "Theo báo giá " + q?.id
              : queue?.length
                ? "Cần duyệt: " +
                  queue
                    .map((a) => (a === "manager" ? "QLKD" : "Giám đốc"))
                    .join(" → ")
                : "Trong ngưỡng · Tự động qua khi trình đơn"}
          </small>
        </>
      )}
      {step === 2 && (
        <>
          <b>
            {client?.name} · {form.lines.length} dòng hàng · {form.warehouse}
          </b>
          {canMove && (
            <label>
              <input
                type="checkbox"
                checked={form.advance}
                onChange={(e) =>
                  patch({ advance: e.target.checked, intent: "draft" })
                }
              />{" "}
              Chuyển giai đoạn cơ hội sang{" "}
              {d.step === 6 ? "Chốt sale" : "Đơn đặt hàng (bước 9)"}
            </label>
          )}
          <div className="rel-choice">
            {(["draft", "submit", "confirm"] as const).map((intent) =>
              intent === "submit" && !direct ? null : (
                <label key={intent}>
                  <input
                    type="radio"
                    name="intent"
                    checked={form.intent === intent}
                    disabled={intent === "confirm" && !!blocked}
                    onChange={() => patch({ intent })}
                  />
                  {intent === "draft"
                    ? "Lưu đơn Nháp"
                    : intent === "submit"
                      ? "Gửi duyệt"
                      : "Xác nhận đơn"}
                </label>
              ),
            )}
          </div>
          {blocked && <p className="gold">{blocked}</p>}
        </>
      )}
    </Dialog>
  );
}
export function ConvertButton({ row }: { row: Row }) {
  const m = useSales();
  const [open, show] = useState(m.params.op === "convert"),
    [id, created] = useState(""),
    [menu, toggle] = useState(false);
  if (m.role === "director" || !row.customer || !m.db[row.customer]?.active) return null;
  const close = () => {
    show(false);
    if (m.params.op === "convert") m.set({ op: "" }, true);
    m.warn("");
  };
  const start = () => {
    toggle(false);
    created("");
    m.warn("");
    show(true);
  };
  return (
    <>
      <div className="rel-trigger">
        <button
          type="button"
          className="customer-button primary"
          onClick={start}
        >
          <ShoppingCart size={16} /> Sinh đơn hàng
        </button>
        <button
          type="button"
          aria-label="Tùy chọn sinh đơn"
          aria-expanded={menu}
          onClick={() => toggle(!menu)}
        >
          <ChevronDown size={15} />
        </button>
        {menu && (
          <div className="rel-actions panel">
            <button type="button" onClick={start}>
              Sinh đơn hàng
            </button>
            <button
              type="button"
              onClick={() => {
                toggle(false);
                m.set({ section: "Báo giá & đơn", part: "Mua hàng" });
              }}
            >
              Xem đơn đã liên kết
            </button>
          </div>
        )}
      </div>
      {open && (
        <Wizard
          row={row}
          close={close}
          finish={(code) => {
            close();
            created(code);
          }}
        />
      )}
      {id && (
        <div className="rel-toast" role="status">
          <CheckCircle2 size={18} /> Đã tạo {id}
          <a
            href={m.href("crm-orders", {
              highlight: id.replace(/^ĐH-/, "DH-"),
              via: row.id,
            })}
          >
            Xem tại Đơn hàng <ArrowRight size={15} />
          </a>
          <button
            type="button"
            onClick={() => {
              created("");
              m.set({ section: "Báo giá & đơn", part: "Bán hàng" });
            }}
          >
            Ở lại Cơ hội
          </button>
        </div>
      )}
    </>
  );
}
