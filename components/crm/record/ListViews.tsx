import { useState } from "react";
import { useSales } from "../useSales";
import { buyers, steps, type Row } from "../../../lib/crm/sales-model";
import { cash, total, vi } from "../../../lib/crm/sales-calc";
import { parseCustomer } from "../../../lib/crm/customer-demo";
import { activitiesOf } from "./RecordTabs";
import { QuickDialog, quickLabels, type QuickKind } from "./QuickActions";

// List on the left, latest activity and quick actions on the right.
export function Care({ rows }: { rows: Row[] }) {
  const m = useSales();
  const [id, pick] = useState(""),
    [quick, act] = useState<QuickKind>();
  const row = rows.find((r) => r.id === id) ?? rows[0];
  if (!row) return null;
  const last = activitiesOf(m, row).slice(0, 5);
  return (
    <div className="sx-care">
      <div className="sx-stack">
        {rows.map((r) => (
          <button
            key={r.id}
            type="button"
            aria-pressed={r.id === row.id}
            onClick={() => pick(r.id)}
          >
            {r.name} · {r.id}
          </button>
        ))}
      </div>
      <section className="panel sx-stack" aria-label={"Chăm sóc " + row.name}>
        <h3>{row.name}</h3>
        <small>
          {row.rep || "Chưa giao"}
          {row.kind === "deal"
            ? " · " + steps[(row.step ?? 1) - 1] + " · " + cash(total(row))
            : row.phone
              ? " · " + row.phone
              : ""}
        </small>
        <div className="sx-quick">
          {quickLabels.map(([kind, label]) => (
            <button key={kind} type="button" onClick={() => act(kind)}>
              {label}
            </button>
          ))}
          <button type="button" onClick={() => m.set({ view: row.id })}>
            Mở hồ sơ
          </button>
        </div>
        {!last.length && <p>Chưa có hoạt động.</p>}
        {last.map((a) => (
          <div key={a.id} className="sx-event">
            <b>
              {a.group} · {a.name}
            </b>
            <small>
              {vi(a.date)} {a.time} · {a.status}
              {a.result ? " · " + a.result : ""}
            </small>
          </div>
        ))}
      </section>
      {quick && (
        <QuickDialog row={row} kind={quick} close={() => act(undefined)} />
      )}
    </div>
  );
}

// Only harmless fields. Price, deal step and order status are never here.
const editable: Record<string, [keyof Row, string, string][]> = {
  customer: [
    ["group", "Nhóm", "select"],
    ["city", "Tỉnh/thành", "city"],
    ["source", "Nguồn", "source"],
    ["phone", "Điện thoại", "tel"],
    ["email", "Email", "email"],
    ["taxId", "Mã số thuế", "text"],
  ],
  deal: [
    ["name", "Tên cơ hội", "text"],
    ["next", "Hẹn tiếp theo", "date"],
    ["feedback", "Phản hồi", "text"],
  ],
};
type Draft = { from: Row; values: Record<string, string> };

export function QuickEdit({ rows }: { rows: Row[] }) {
  const m = useSales();
  const [drafts, change] = useState<Record<string, Draft>>({}),
    [errors, flag] = useState<Record<string, string>>({});
  const fields = editable[rows[0]?.kind ?? ""];
  if (!fields) return null;
  const locked = (r: Row) =>
    r.kind === "deal" ? !r.rep || r.status !== "Đang mở" : !r.active;
  // A value no longer offered stays in its own row until someone changes it.
  const options = (type: string, now: string) => {
    const all: readonly string[] =
      type === "select"
        ? buyers
        : type === "city" || type === "source"
          ? m.choices(type)
          : [];
    return now && !all.includes(now) ? [now, ...all] : all;
  };
  const value = (r: Row, key: string) =>
    drafts[r.id]?.values[key] ?? String(Reflect.get(r, key) ?? "");
  const count = Object.keys(drafts).length;
  function save() {
    const problems: Record<string, string> = {};
    const commands = Object.entries(drafts).map(([id, draft]) => {
      const now = m.db[id],
        data: Partial<Row> = { kind: draft.from.kind, ...draft.values };
      // Refuse to overwrite a field someone else changed meanwhile.
      if (
        Object.keys(draft.values).some(
          (k) => Reflect.get(now, k) !== Reflect.get(draft.from, k),
        )
      )
        problems[id] = "Vừa bị sửa ở nơi khác. Bỏ thay đổi rồi sửa lại.";
      const merged = { ...now, ...draft.values };
      if (now.kind === "customer") {
        const ok = parseCustomer({
          kind: "customer",
          name: merged.name,
          phone: merged.phone,
          email: merged.email,
        });
        if (!ok.success) problems[id] ??= ok.error.issues[0].message;
      } else if (!merged.name.trim()) problems[id] ??= "Cần tên cơ hội.";
      return { id, action: "save" as const, data };
    });
    flag(problems);
    if (Object.keys(problems).length) return;
    if (m.run(commands, "Đã lưu " + commands.length + " dòng.")) change({});
  }
  return (
    <>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Mã</th>
              {fields.map(([, label]) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  {r.kind === "customer" ? r.name : r.id}
                  {errors[r.id] && (
                    <small className="red" role="alert">
                      {errors[r.id]}
                    </small>
                  )}
                </td>
                {fields.map(([key, label, type]) => {
                  const props = {
                    "aria-label": label + " " + r.id,
                    "aria-invalid": !!errors[r.id],
                    disabled: locked(r),
                    value: value(r, key),
                    onChange: (e: { target: { value: string } }) => {
                      const from = drafts[r.id]?.from ?? r;
                      change({
                        ...drafts,
                        [r.id]: {
                          from,
                          values: {
                            ...drafts[r.id]?.values,
                            [key]: e.target.value,
                          },
                        },
                      });
                    },
                  };
                  return (
                    <td key={key}>
                      {["select", "city", "source"].includes(type) ? (
                        <select {...props}>
                          <option value="">—</option>
                          {options(type, value(r, key)).map((b) => (
                            <option key={b}>{b}</option>
                          ))}
                        </select>
                      ) : (
                        <input type={type} {...props} />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="sx-line">
        <button type="button" disabled={!count} onClick={save}>
          Lưu {count} dòng đã sửa
        </button>
        <button
          type="button"
          disabled={!count}
          onClick={() => {
            change({});
            flag({});
          }}
        >
          Bỏ thay đổi
        </button>
      </div>
    </>
  );
}
