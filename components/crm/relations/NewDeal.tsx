import { useState } from "react";
import { Building2, Plus, Search, Check } from "lucide-react";
import { Dialog, Field, read } from "../SalesUI";
import { useSales } from "../useSales";
import { parseCustomer } from "../../../lib/crm/customer-demo";
import { matchCustomers } from "../../../lib/crm/relations";
import {
  priceGroup,
  quickSource,
  segments,
  related,
} from "../../../lib/crm/relations-model";
import { ensure, makeLine } from "../../../lib/crm/sales-calc";
import { reps } from "../../../lib/crm/presentation";
import type { Row } from "../../../lib/crm/sales-model";

function QuickCustomer({
  initial,
  rep,
  done,
  cancel,
}: {
  initial: string;
  rep: string;
  done: (id: string) => void;
  cancel: () => void;
}) {
  const m = useSales();
  const [name, setName] = useState(initial),
    [phone, setPhone] = useState(""),
    [segment, choose] = useState("");
  const [allow, allowDuplicate] = useState(false);
  const duplicates = matchCustomers(m.rows("customer"), name, phone).slice(
    0,
    5,
  );
  const warning = duplicates.length > 0;
  return (
    <Dialog
      title="Thêm khách hàng mới"
      save="Lưu khách hàng"
      onClose={cancel}
      onSave={(f) => {
        ensure(segment, "Chọn loại khách hàng.");
        ensure(
          !warning || allow,
          "Chọn lại khách đã có hoặc xác nhận tạo riêng.",
        );
        const parsed = parseCustomer({
          name,
          phone,
          rep,
          type: priceGroup(segment),
          source: quickSource,
          city: read(f, "city"),
          contact: read(f, "contact"),
        });
        ensure(
          parsed.success,
          parsed.error?.issues[0]?.message ?? "Kiểm tra thông tin khách hàng.",
        );
        const id = m.addCustomers([parsed.data], {}, segment);
        if (id) done(id);
      }}
    >
      <div className="sx-fields">
        <label>
          Tên khách hàng / Công ty *
          <input
            required
            maxLength={160}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              allowDuplicate(false);
            }}
          />
        </label>
        <label>
          Loại khách hàng *
          <select
            required
            value={segment}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Chọn loại khách hàng</option>
            {segments.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Số điện thoại
          <input
            type="tel"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              allowDuplicate(false);
            }}
          />
        </label>
        <Field label="Khu vực" name="city" />
        <Field label="Người liên hệ" name="contact" />
        <label>
          Tag phân khúc
          <select value={segment} onChange={(e) => choose(e.target.value)}>
            <option value="">Theo loại khách hàng</option>
            {segments.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      {warning && (
        <section className="rel-warning" aria-live="polite">
          <b>Có thể đã có khách hàng này</b>
          {duplicates.map((x) => (
            <button type="button" key={x.id} onClick={() => done(x.id)}>
              Chọn {x.id} · {x.name}
            </button>
          ))}
          <label>
            <input
              type="checkbox"
              checked={allow}
              onChange={(e) => allowDuplicate(e.target.checked)}
            />{" "}
            Đã kiểm tra, vẫn tạo khách hàng riêng
          </label>
        </section>
      )}
    </Dialog>
  );
}

function ClientPicker({
  id,
  rep,
  pick,
}: {
  id: string;
  rep: string;
  pick: (id: string) => void;
}) {
  const m = useSales(),
    customer = m.db[id];
  const [text, search] = useState(""),
    [open, show] = useState(false),
    [quick, add] = useState(false),
    [at, focus] = useState(0);
  const active = m.rows("customer").filter((x) => x.active && !x.mergedInto);
  const options = (text ? matchCustomers(active, text) : active).slice(0, 20);
  const start = () => {
    show(false);
    add(true);
    m.warn("");
  };
  const select = (code: string) => {
    pick(code);
    search("");
    focus(0);
    show(false);
    add(false);
    m.warn("");
  };
  return (
    <div className="rel-client">
      <div className="rel-label">
        <label htmlFor="rel-client-in">Khách hàng *</label>
        <button type="button" onClick={start}>
          <Plus size={14} /> Thêm khách hàng mới
        </button>
      </div>
      <div
        className="rel-lookup"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) show(false);
        }}
      >
        <Search size={16} />
        <input
          role="combobox"
          aria-expanded={open}
          aria-controls="rel-client-list"
          aria-autocomplete="list"
          aria-activedescendant={open ? "rel-opt-" + at : undefined}
          id="rel-client-in"
          autoComplete="off"
          value={
            open ? text : customer ? customer.id + " · " + customer.name : text
          }
          placeholder="Tên, mã khách, số điện thoại"
          onFocus={() => show(true)}
          onClick={() => show(true)}
          onChange={(e) => {
            search(e.target.value);
            show(true);
            focus(0);
            pick("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && open) {
              e.preventDefault();
              e.stopPropagation();
              show(false);
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              show(true);
              const next = Math.min(
                options.length,
                Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)),
              );
              focus(next);
              document
                .getElementById("rel-opt-" + next)
                ?.scrollIntoView({ block: "nearest" });
            }
            if (e.key === "Enter" && open) {
              e.preventDefault();
              if (options[at]) select(options[at].id);
              else start();
            }
          }}
        />
        {open && (
          <div role="listbox" id="rel-client-list">
            {options.map((r, i) => (
              <button
                key={r.id}
                type="button"
                role="option"
                tabIndex={-1}
                id={"rel-opt-" + i}
                aria-selected={i === at}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => select(r.id)}
              >
                {r.id} · {r.name}
              </button>
            ))}
            <button
              type="button"
              role="option"
              id={"rel-opt-" + options.length}
              aria-selected={at === options.length}
              onMouseDown={(e) => e.preventDefault()}
              onClick={start}
            >
              + Tạo khách hàng mới...
            </button>
          </div>
        )}
      </div>
      {customer ? (
        <section className="rel-selected">
          <Building2 size={21} />
          <b>{customer.name}</b>
          <span>
            {customer.id} · {customer.city || "Chưa có khu vực"}
          </span>
          <span className="rel-tag">
            <Check size={14} />{" "}
            {related(customer).segment || customer.group || "Khách hàng"}
          </span>
          {m
            .rows("deal")
            .some((d) => d.customer === id && d.status === "Đang mở") && (
            <small className="gold">Khách hàng đang có cơ hội mở.</small>
          )}
        </section>
      ) : (
        <small>Tìm khách hiện có hoặc thêm mới ngay tại đây.</small>
      )}
      {quick && (
        <QuickCustomer
          initial={text}
          rep={rep}
          done={select}
          cancel={() => {
            add(false);
            m.warn("");
          }}
        />
      )}
    </div>
  );
}
export function NewDeal() {
  const m = useSales(),
    p = m.params,
    from = m.db[p.from],
    copy = m.db[p.copy]?.kind === "deal" ? m.db[p.copy] : undefined;
  const origin =
    copy?.customer ??
    (from?.kind === "customer" ? from.id : from?.customer) ??
    "";
  const [customer, pick] = useState(origin),
    [rep, assign] = useState(copy?.rep || m.db[origin]?.rep || reps[0]);
  const products = m.rows("product").filter((x) => x.active);
  const [sku, choose] = useState(products[0]?.id ?? ""),
    [qty, amount] = useState(1);
  const [lines, items] = useState<NonNullable<Row["lines"]>>(() => {
    if (copy) return (copy.lines ?? []).map((l) => ({ ...l, delivered: 0 }));
    const product = m.db[p.sku];
    if (product?.kind !== "product") return [];
    return (p.sizes || "0x0x1").split(",").flatMap((s) => {
      const [w, h, n] = s.split("x").map(Number);
      return Number.isSafeInteger(w) &&
        Number.isSafeInteger(h) &&
        w >= 0 &&
        h >= 0 &&
        n > 0 &&
        n <= 1e6
        ? [makeLine(product, n, m.today, w, h)]
        : [];
    });
  });
  return (
    <Dialog
      title="Thêm cơ hội"
      wide
      onSave={(f) => {
        const id = m.next("deal"),
          get = (k: string) => read(f, k);
        ensure(m.db[customer]?.kind === "customer", "Chọn khách hàng.");
        const data: Partial<Row> = {
          kind: "deal",
          name: get("name"),
          customer,
          rep: m.leader ? (f.has("pool") ? "" : rep) : reps[0],
          lines,
          note: get("note"),
          next: get("next") || undefined,
          verification: get("verification"),
          proposal: get("proposal"),
          feedback: get("feedback"),
          due: get("due") || undefined,
          eta: get("eta") || undefined,
          rival: get("rival"),
          stockCheck: f.has("stockCheck"),
          amount: Number(get("amount")),
        };
        if (m.run({ action: "save", id, data }, "Đã lưu " + id))
          m.set(
            {
              view: id,
              from: "",
              op: "",
              copy: "",
              sku: "",
              sizes: "",
              edit: "",
              section: "",
            },
            true,
          );
      }}
    >
      <div className="rel-editor">
        <ClientPicker
          id={customer}
          rep={rep}
          pick={(code) => {
            pick(code);
            if (m.db[code]?.rep) assign(m.db[code].rep);
          }}
        />
        <div className="rel-deal-fields">
          <Field name="name" label="Tên cơ hội" value={copy?.name} required />
          <div className="sx-fields">
            <Field
              type="number"
              name="amount"
              label="Giá trị dự kiến (₫)"
              step={1}
              value={copy?.amount}
            />
            <Field
              name="verification"
              label="Kết quả kiểm tra"
              value={copy?.verification}
            />
            <Field
              name="eta"
              label="Ngày dự kiến có hàng"
              type="date"
              value={copy?.eta}
            />
            <Field
              name="due"
              label="Ngày dự kiến chốt"
              type="date"
              value={copy?.due}
            />
            {m.leader && (
              <>
                <label>
                  Người phụ trách
                  <select value={rep} onChange={(e) => assign(e.target.value)}>
                    {reps.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <input type="checkbox" name="pool" /> Chuyển vào ao cơ hội
                </label>
              </>
            )}
          </div>
          <Field name="note" label="Nhu cầu" value={copy?.note} />
          <details>
            <summary>Thông tin theo dõi</summary>
            <div className="sx-fields">
              <Field
                name="next"
                type="date"
                label="Hẹn tiếp theo"
                value={copy?.next}
              />
              <Field
                name="proposal"
                label="Phương án kỹ thuật"
                value={copy?.proposal}
              />
              <Field
                name="feedback"
                label="Phản hồi của khách"
                value={copy?.feedback}
              />
              <Field name="rival" label="Đối thủ" value={copy?.rival} />
            </div>
          </details>
        </div>
      </div>
      <section className="rel-goods">
        <b>Hàng hóa · {lines.length}</b>
        <div className="sx-line">
          <select
            aria-label="Chọn hàng"
            value={sku}
            onChange={(e) => choose(e.target.value)}
          >
            {products.map((x) => (
              <option key={x.id} value={x.id}>
                {x.id} · {x.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            aria-label="Số lượng"
            min="0.01"
            step="any"
            value={qty}
            onChange={(e) => amount(Number(e.target.value))}
          />
          <button
            type="button"
            disabled={!sku || qty <= 0 || qty > 1e6}
            onClick={() => {
              try {
                items([...lines, makeLine(m.db[sku], qty, m.today)]);
              } catch {
                m.warn("Kiểm tra giá có hiệu lực của mã hàng.");
              }
            }}
          >
            Thêm dòng
          </button>
        </div>
        {lines.map((l, i) => (
          <div key={i} className="sx-line">
            {l.sku} · {m.db[l.sku]?.name} × {l.qty} · Khả dụng{" "}
            {m.stock(l.sku).available}
            <button
              type="button"
              onClick={() => items(lines.filter((_, j) => j !== i))}
            >
              Bỏ
            </button>
          </div>
        ))}
        <label>
          <input
            type="checkbox"
            name="stockCheck"
            defaultChecked={copy?.stockCheck}
          />{" "}
          Đã kiểm tra tồn từng mã
        </label>
      </section>
    </Dialog>
  );
}
