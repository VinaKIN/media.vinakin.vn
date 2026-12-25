import { useState } from "react";
import { useSales } from "../../../components/crm/useSales";
import { Paper } from "../../../components/crm/Paper";
import { leadTab } from "../../../lib/crm/after-view";
import { type Row } from "../../../lib/crm/sales-model";
import { num } from "../../../lib/crm/sales-calc";
import type { ModuleSlug } from "../../../config/business-menu.config";
import { FormError } from "../../../shared/ui/form";
import { offered } from "../logic/lists";
import {
  checkExtras,
  extraGroup,
  formGroups,
  formNames,
  nextExtraKey,
  viewOf,
  type FieldSpec,
} from "../logic/forms";
import { printColumns, printNames, printOf } from "../logic/rules";
import {
  extraTypes,
  formKinds,
  maxExtras,
  printKinds,
  type ExtraField,
  type FormKind,
  type FormView,
  type PrintKind,
  type PrintView,
} from "../logic/schema";
import {
  Dialog,
  EditButton,
  Field,
  read,
  SettingHead,
  type Place,
} from "./kit";

const screens: Record<FormKind, [ModuleSlug, Record<string, string>?]> = {
  customer: ["crm-customers"],
  lead: ["crm-customers", { tab: leadTab }],
  contact: ["crm-contacts"],
  deal: ["crm-deals"],
  quote: ["crm-quotes"],
  order: ["crm-orders"],
  activity: ["crm-activities"],
  product: ["crm-products"],
};
const usedBy = (kind: FormKind): Place[] => [
  [formNames[kind], ...screens[kind]],
  ["Nhập dữ liệu", "crm-all", { tab: "Thiết lập", section: "import" }],
];
function useKind() {
  const m = useSales(),
    kind = formKinds.find((k) => k === m.params.form) ?? "customer";
  return {
    m,
    kind,
    rows: m.rows(kind),
    can: m.role === "director",
    choice: (
      <label className="sx-label st-pick">
        Biểu mẫu
        <select
          value={kind}
          onChange={(e) => m.set({ form: e.target.value }, true)}
        >
          {formKinds.map((k) => (
            <option key={k} value={k}>
              {formNames[k]}
            </option>
          ))}
        </select>
      </label>
    ),
  };
}
const holds = (r: Row, key: string) => {
  const v: unknown = Reflect.get(r, key);
  return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== "";
};

export function FieldsPage() {
  const { kind, choice } = useKind();
  return (
    <>
      {choice}
      <FieldsOf key={kind} />
    </>
  );
}
function FieldsOf() {
  const { m, kind, rows, can } = useKind(),
    saved = viewOf(m.db.settings, kind),
    [view, change] = useState<FormView>(saved),
    dirty = JSON.stringify(view) !== JSON.stringify(saved);
  const at = (key: string, i: number) => {
    const n = view.order.indexOf(key);
    return n < 0 ? 1000 + i : n;
  };
  const groups = formGroups[kind].map((g) => ({
    ...g,
    fields: g.fields
      .map((f, i) => ({ f, i }))
      .sort((a, b) => at(a.f.key, a.i) - at(b.f.key, b.i))
      .map((x) => x.f),
  }));
  const toggle = (list: string[], key: string) =>
    list.includes(key) ? list.filter((x) => x !== key) : [...list, key];
  function move(g: (typeof groups)[number], i: number, by: number) {
    const fields = g.fields.map((f) => f.key);
    [fields[i], fields[i + by]] = [fields[i + by], fields[i]];
    // The order is kept whole, group after group.
    change({
      ...view,
      order: groups.flatMap((x) =>
        x === g ? fields : x.fields.map((f) => f.key),
      ),
    });
  }
  const hidden = view.hide.filter((k) => !saved.hide.includes(k)),
    touched = rows.filter((r) => hidden.some((k) => holds(r, k))).length;
  const lacking = view.need.filter((k) => !saved.need.includes(k)),
    short = rows.filter((r) => lacking.some((k) => !holds(r, k))).length;
  return (
    <>
      <SettingHead used={usedBy(kind)} keys={["forms"]} can={can} />
      <div className="scroll">
        <table className="st-fields">
          <thead>
            <tr>
              <th>Trường</th>
              <th>Hiện</th>
              <th>Bắt buộc</th>
              <th>Giá trị mặc định</th>
              <th>Thứ tự</th>
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g.name}>
              <tr>
                <th colSpan={5} scope="rowgroup">
                  {g.name}
                </th>
              </tr>
              {g.fields.map((f, i) => {
                const fixed = f.lock || (f.need ? "Luôn bắt buộc." : ""),
                  off = view.hide.includes(f.key);
                return (
                  <tr key={f.key} className={off ? "off" : undefined}>
                    <td>
                      {f.label}
                      {fixed && <small>{fixed}</small>}
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={"Hiện " + f.label}
                        checked={!off}
                        disabled={!!fixed || !can}
                        onChange={() =>
                          change({
                            ...view,
                            hide: toggle(view.hide, f.key),
                            need: view.need.filter((x) => x !== f.key),
                          })
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={"Bắt buộc " + f.label}
                        checked={!!f.need || view.need.includes(f.key)}
                        disabled={
                          !!f.need || off || !can || !canRequire(kind, f)
                        }
                        onChange={() =>
                          change({ ...view, need: toggle(view.need, f.key) })
                        }
                      />
                    </td>
                    <td>
                      <Preset
                        field={f}
                        can={can && !off}
                        value={view.set[f.key] ?? ""}
                        onValue={(v) => {
                          const set = { ...view.set, [f.key]: v };
                          if (!v) delete set[f.key];
                          change({ ...view, set });
                        }}
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        aria-label={"Đưa " + f.label + " lên"}
                        disabled={!i || !can}
                        onClick={() => move(g, i, -1)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        aria-label={"Đưa " + f.label + " xuống"}
                        disabled={i === g.fields.length - 1 || !can}
                        onClick={() => move(g, i, 1)}
                      >
                        ↓
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
      {dirty && (
        <p role="status">
          {hidden.length > 0 &&
            touched +
              " hồ sơ đang có dữ liệu ở trường vừa ẩn. Dữ liệu vẫn được giữ. "}
          {lacking.length > 0 &&
            short +
              " hồ sơ còn thiếu trường vừa bắt buộc, sẽ được hỏi khi sửa lần tới."}
          {!hidden.length &&
            !lacking.length &&
            "Áp dụng cho biểu mẫu mở từ bây giờ và tệp mẫu Excel tải mới."}
        </p>
      )}
      {can ? (
        <div className="sx-line">
          <button
            type="button"
            className="customer-button primary"
            disabled={!dirty}
            onClick={() =>
              m.run(
                {
                  id: "settings",
                  action: "save",
                  data: { forms: { ...m.db.settings.forms, [kind]: view } },
                },
                "Đã lưu trường của " + formNames[kind].toLowerCase() + ".",
              )
            }
          >
            Lưu
          </button>
          <button type="button" disabled={!dirty} onClick={() => change(saved)}>
            Bỏ thay đổi
          </button>
        </div>
      ) : (
        <p>Chỉ Giám đốc đổi được mục này.</p>
      )}
    </>
  );
}
// Boxes drawn by the screen that have no single value cannot be demanded.
const loose = [
  "tags",
  "brands",
  "interest",
  "places",
  "person",
  "image",
  "plan",
  "points",
  "attendees",
  "progress",
  "ratio",
  "bar",
  "minimum",
  "mode",
  "step",
];
const canRequire = (_: FormKind, f: FieldSpec) =>
  f.type !== "check" && !loose.includes(f.key);
function Preset({
  field: f,
  value,
  can,
  onValue,
}: {
  field: FieldSpec;
  value: string;
  can: boolean;
  onValue: (v: string) => void;
}) {
  const m = useSales();
  if (f.noDefault || (f.slot && f.key !== "terms")) return <small>—</small>;
  const label = "Mặc định " + f.label,
    of = f.list ? offered(m.db.settings?.lists, f.list) : f.of;
  if (f.type === "check")
    return (
      <input
        type="checkbox"
        aria-label={label}
        checked={value === "1"}
        disabled={!can}
        onChange={(e) => onValue(e.target.checked ? "1" : "")}
      />
    );
  if (of)
    return (
      <select
        aria-label={label}
        value={value}
        disabled={!can}
        onChange={(e) => onValue(e.target.value)}
      >
        <option value="">Không</option>
        {of.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    );
  return (
    <input
      type={
        f.type === "number" || f.type === "money"
          ? "number"
          : f.type === "date"
            ? "date"
            : "text"
      }
      aria-label={label}
      value={value}
      disabled={!can}
      onChange={(e) => onValue(e.target.value)}
    />
  );
}

const typeNames: Record<ExtraField["type"], string> = {
  text: "Chữ",
  number: "Số",
  date: "Ngày",
  choice: "Chọn một",
  check: "Có hoặc không",
};
export function ExtrasPage() {
  const { m, kind, rows, can, choice } = useKind(),
    all = m.db.settings?.extras?.[kind] ?? [],
    live = all.filter((x) => !x.off).length,
    [editing, edit] = useState<string>();
  const save = (next: ExtraField[], message: string) =>
    m.run(
      {
        id: "settings",
        action: "save",
        data: { extras: { ...m.db.settings.extras, [kind]: next } },
      },
      message,
    );
  const old = all.find((x) => x.key === editing);
  return (
    <>
      {choice}
      <SettingHead used={usedBy(kind)} keys={["extras"]} />
      <p>
        {live} trong tối đa {maxExtras} trường. Trường ở nhóm “{extraGroup}” của
        biểu mẫu, có trong chi tiết, bộ lọc, CSV và tệp mẫu Excel.
      </p>
      <div className="st-list">
        {all.map((x, i) => {
          const held = rows.filter((r) => {
            const v = r.extra?.[x.key];
            return v !== undefined && v !== "";
          }).length;
          return (
            <div key={x.key} className={x.off ? "off" : ""}>
              <b>{x.name}</b>
              <small>
                {typeNames[x.type]}
                {x.options?.length ? ": " + x.options.join(", ") : ""}
                {x.need ? " · Bắt buộc" : ""} · {num(held)} hồ sơ có dữ liệu
                {x.off ? " · Ngừng dùng" : ""}
              </small>
              {can && (
                <span>
                  <button
                    type="button"
                    disabled={!i}
                    aria-label={"Đưa " + x.name + " lên"}
                    onClick={() => {
                      const next = [...all];
                      [next[i - 1], next[i]] = [next[i], next[i - 1]];
                      save(next, "Đã đổi thứ tự.");
                    }}
                  >
                    ↑
                  </button>
                  <button type="button" onClick={() => edit(x.key)}>
                    Sửa
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      save(
                        all.map((y) =>
                          y === x ? { ...x, off: !x.off || undefined } : y,
                        ),
                        x.off
                          ? "Đã dùng lại " + x.name + "."
                          : "Đã ngừng dùng " +
                              x.name +
                              ". Dữ liệu vẫn được giữ.",
                      )
                    }
                  >
                    {x.off ? "Dùng lại" : "Ngừng dùng"}
                  </button>
                </span>
              )}
            </div>
          );
        })}
        {!all.length && <p>Chưa có trường nào.</p>}
      </div>
      <EditButton can={can} label="Thêm trường" onClick={() => edit("new")} />
      {editing && (
        <ExtraForm
          key={editing}
          old={old}
          close={() => edit(undefined)}
          save={(field) => {
            const next = old
                ? all.map((x) => (x === old ? { ...x, ...field } : x))
                : [...all, { ...field, key: nextExtraKey(all) }],
              wrong = checkExtras(all, next);
            if (wrong) throw new FormError({ name: wrong });
            return save(next, "Đã lưu trường " + field.name + ".");
          }}
        />
      )}
    </>
  );
}
function ExtraForm({
  old,
  save,
  close,
}: {
  old?: ExtraField;
  save: (x: Omit<ExtraField, "key">) => boolean;
  close: () => void;
}) {
  const [type, pick] = useState<ExtraField["type"]>(old?.type ?? "text");
  return (
    <Dialog
      title={old ? "Sửa trường " + old.name : "Thêm trường"}
      onClose={close}
      onSave={(f) => {
        const options = read(f, "options")
          .split(/\n/)
          .map((x) => x.trim())
          .filter(Boolean);
        if (type === "choice" && !options.length)
          throw new FormError({ options: "Nhập ít nhất một giá trị." });
        if (
          save({
            name: read(f, "name"),
            type,
            options: type === "choice" ? [...new Set(options)] : undefined,
            need: f.has("need") || undefined,
          })
        )
          close();
      }}
    >
      <div className="sx-fields">
        <Field name="name" label="Tên trường" value={old?.name} required />
        <label>
          Kiểu
          <select
            value={type}
            disabled={!!old}
            onChange={(e) => pick(e.target.value as ExtraField["type"])}
          >
            {extraTypes.map((t) => (
              <option key={t} value={t}>
                {typeNames[t]}
              </option>
            ))}
          </select>
        </label>
        {type === "choice" && (
          <Field
            name="options"
            label="Các giá trị, mỗi dòng một giá trị"
            type="textarea"
            value={old?.options?.join("\n")}
            required
          />
        )}
        {type !== "check" && (
          <label>
            <span>
              <input type="checkbox" name="need" defaultChecked={!!old?.need} />{" "}
              Bắt buộc nhập
            </span>
          </label>
        )}
      </div>
      {old && <p>Kiểu của trường đã tạo không đổi được.</p>}
    </Dialog>
  );
}

const papersOf: Record<PrintKind, "quote" | "order"> = {
  quoteShort: "quote",
  quoteFull: "quote",
  orderConfirm: "order",
  delivery: "order",
  payment: "order",
};
export function PrintsPage() {
  const m = useSales(),
    kind = printKinds.find((k) => k === m.params.form) ?? "quoteShort";
  return (
    <>
      <label className="sx-label st-pick">
        Mẫu in
        <select
          value={kind}
          onChange={(e) => m.set({ form: e.target.value }, true)}
        >
          {printKinds.map((k) => (
            <option key={k} value={k}>
              {printNames[k]}
            </option>
          ))}
        </select>
      </label>
      <PrintOf key={kind} kind={kind} />
    </>
  );
}
function PrintOf({ kind }: { kind: PrintKind }) {
  const m = useSales(),
    can = m.role === "director",
    saved = printOf(m.db.settings, kind),
    [view, change] = useState<PrintView>(saved),
    [people, name] = useState(saved.signers.join(", ")),
    now: PrintView = {
      ...view,
      signers: people
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 4),
    },
    dirty = JSON.stringify(now) !== JSON.stringify(saved),
    source = papersOf[kind];
  // The sample on screen: the newest paper that has something to show.
  const samples = m
      .rows(source)
      .filter((r) => r.lines?.length)
      .sort(
        (a, b) =>
          Number(["Nháp", "Trả lại", "Đã hủy"].includes(a.status)) -
            Number(["Nháp", "Trả lại", "Đã hủy"].includes(b.status)) ||
          b.date.localeCompare(a.date),
      ),
    [chosen, pick] = useState(""),
    sample = samples.find((r) => r.id === chosen) ?? samples[0];
  const area = (label: string, key: "opening" | "closing") => (
    <label className="sx-label">
      {label}
      <textarea
        rows={2}
        maxLength={1000}
        value={view[key]}
        disabled={!can}
        onChange={(e) => change({ ...view, [key]: e.target.value })}
      />
    </label>
  );
  return (
    <>
      <SettingHead
        used={[
          source === "quote"
            ? ["In báo giá", "crm-quotes"]
            : ["In đơn hàng", "crm-orders"],
        ]}
        keys={["prints"]}
        can={can}
      />
      <fieldset className="sx-line">
        <legend>Cột và dòng được in</legend>
        {printColumns[kind].map((c) => (
          <label key={c}>
            <span>
              <input
                type="checkbox"
                checked={!view.hide.includes(c)}
                disabled={!can}
                onChange={(e) =>
                  change({
                    ...view,
                    hide: e.target.checked
                      ? view.hide.filter((x) => x !== c)
                      : [...view.hide, c],
                  })
                }
              />{" "}
              {c}
            </span>
          </label>
        ))}
      </fieldset>
      <p>Mã, tên hàng, số lượng và thành tiền luôn được in.</p>
      {area("Lời đầu", "opening")}
      {area("Lời cuối", "closing")}
      <label className="sx-label">
        Người ký, cách nhau bằng dấu phẩy, tối đa 4
        <input
          value={people}
          maxLength={300}
          disabled={!can}
          onChange={(e) => name(e.target.value)}
        />
      </label>
      {can ? (
        <div className="sx-line">
          <button
            type="button"
            className="customer-button primary"
            disabled={!dirty}
            onClick={() =>
              m.run(
                {
                  id: "settings",
                  action: "save",
                  data: { prints: { ...m.db.settings.prints, [kind]: now } },
                },
                "Đã lưu mẫu " + printNames[kind].toLowerCase() + ".",
              )
            }
          >
            Lưu mẫu in
          </button>
          <button
            type="button"
            disabled={!dirty}
            onClick={() => {
              change(saved);
              name(saved.signers.join(", "));
            }}
          >
            Bỏ thay đổi
          </button>
        </div>
      ) : (
        <p>Chỉ Giám đốc đổi được mục này.</p>
      )}
      <h3>Xem trước khổ A4</h3>
      {sample ? (
        <>
          <label className="sx-label st-pick">
            Xem bằng
            <select value={sample.id} onChange={(e) => pick(e.target.value)}>
              {samples.slice(0, 50).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id} · {r.name}
                </option>
              ))}
            </select>
          </label>
          <div className="st-a4">
            <Paper row={sample} kind={kind} view={now} />
          </div>
        </>
      ) : (
        <p>Chưa có chứng từ để xem trước.</p>
      )}
    </>
  );
}
