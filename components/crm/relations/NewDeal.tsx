import { useState } from "react";
import { Building2, Plus, Search, Check } from "lucide-react";
import { Dialog, Field, ListField, options, read } from "../SalesUI";
import { LinesEditor, sellable } from "../LinesEditor";
import { Combo } from "../../../shared/ui/Combo";
import { Check as CheckBox, Drafted, useKept } from "../../../shared/ui/form";
import {
  RecordFields,
  useReadFields,
} from "../../../shared/record/RecordFields";
import { hiddenTwin } from "../../../shared/data/logic/twins";
import { steps, type Line } from "../../../lib/crm/sales-model";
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
  const warning = duplicates.length > 0,
    hidden = m.twinsFor("customer", { phone }).some((x) => !x.row);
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
        const id = m.addCustomers([parsed.data], {}, { segment });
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
      {hidden && (
        <p className="gold" role="status">
          {hiddenTwin}
        </p>
      )}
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
    <div className="rel-client" data-dialog-transient>
      <div className="rel-label">
        <label htmlFor="rel-client-in">Khách hàng *</label>
        <button
          type="button"
          data-opens-dialog
          aria-haspopup="dialog"
          onClick={start}
        >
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
            if (id) pick("");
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
              data-opens-dialog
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
// One form for a new deal and for changing an open one.
export function DealForm({ r }: { r?: Row }) {
  const p = useSales().params;
  return (
    <Drafted id={"deal:" + (r?.id ?? "new" + p.from + p.copy + p.sku)}>
      <DealBody r={r} />
    </Drafted>
  );
}
function DealBody({ r }: { r?: Row }) {
  const m = useSales(),
    p = m.params,
    from = m.db[p.from],
    copy = m.db[p.copy]?.kind === "deal" ? m.db[p.copy] : undefined,
    source = r ?? copy;
  const [kept, keep] = useKept(() => {
    const customer =
        source?.customer ??
        (from?.kind === "customer" ? from.id : from?.customer) ??
        "",
      product = m.db[p.sku];
    const lines: Line[] = source
      ? (source.lines ?? []).map((l) => ({ ...l, delivered: 0 }))
      : !product || !sellable(m.db, product, m.today)
        ? []
        : (p.sizes || "0x0x1").split(",").flatMap((s) => {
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
    return {
      customer,
      rep: source?.rep || m.db[customer]?.rep || reps[0],
      lines,
    };
  });
  const [originalCustomer] = useState(kept.customer);
  const { customer, rep, lines } = kept,
    chosen = m.db[customer],
    readAll = useReadFields("deal"),
    step = r?.step ?? 1;
  return (
    <Dialog
      title={r ? "Cập nhật cơ hội" : "Thêm cơ hội"}
      touched={originalCustomer !== customer}
      wide
      onSave={(f) => {
        const id = r?.id ?? m.next("deal");
        ensure(m.db[customer]?.kind === "customer", "Chọn khách hàng.");
        const data: Partial<Row> = {
          ...readAll(f),
          kind: "deal",
          customer,
          rep: m.leader ? (f.has("pool") ? "" : rep) : reps[0],
          lines,
          stockCheck: f.has("stockCheck"),
        };
        data.amount ??= 0;
        if (f.has("contact")) data.contact = read(f, "contact") || undefined;
        for (const k of ["source", "interest"] as const)
          if (f.has(k)) data[k] = read(f, k);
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
      <RecordFields
        kind="deal"
        row={source}
        slots={{
          customer: () => (
            <div className="ui-wide">
              <ClientPicker
                id={customer}
                rep={rep}
                pick={(code) =>
                  keep({
                    ...kept,
                    customer: code,
                    rep: m.db[code]?.rep || rep,
                  })
                }
              />
            </div>
          ),
          contact: (f) => (
            <Field
              key={"c" + customer}
              name="contact"
              label={f.label}
              required={f.need}
              options={options(
                m
                  .rows("contact")
                  .filter((x) => x.customer === customer && x.active),
              )}
              value={source?.customer === customer ? source.contact : ""}
            />
          ),
          rep: (f) =>
            m.leader ? (
              <>
                <label>
                  {f.label}
                  <select
                    value={rep}
                    onChange={(e) => keep({ ...kept, rep: e.target.value })}
                  >
                    {reps.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <CheckBox
                  name="pool"
                  label="Chuyển vào ao cơ hội"
                  value={!!r && !r.rep}
                />
              </>
            ) : null,
          step: () => (
            <p className="ui-wide">
              Bước {step} · {steps[step - 1]} · Tỷ lệ{" "}
              {m.db.settings.odds?.[step - 1] ?? 0}%. Đổi bước bằng nút Chuyển
              bước trong hồ sơ.
            </p>
          ),
          source: (f) => (
            <ListField
              key={"s" + customer}
              list="source"
              name="source"
              label={f.label}
              required={f.need}
              value={source?.source ?? chosen?.source ?? f.preset}
            />
          ),
          interest: (f) => (
            <Combo
              free
              name="interest"
              label={f.label}
              required={f.need}
              options={m
                .rows("category")
                .filter((x) => x.active)
                .map((x) => x.name)}
              value={source?.interest ?? f.preset}
            />
          ),
        }}
      />
      <LinesEditor
        priced={false}
        lines={lines}
        onChange={(next) => keep({ ...kept, lines: next })}
      />
      <CheckBox
        name="stockCheck"
        label="Đã kiểm tra tồn từng mã"
        value={source?.stockCheck}
      />
    </Dialog>
  );
}
