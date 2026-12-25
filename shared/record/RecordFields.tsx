import { Fragment, useState, type ReactNode } from "react";
import { Facts, Field, ListField, read } from "../../components/crm/SalesUI";
import { useSales } from "../../components/crm/useSales";
import { slugOf } from "../../components/crm/RecordLink";
import { type Kind, type Row } from "../../lib/crm/sales-model";
import { cash, num, vi } from "../../lib/crm/sales-calc";
import {
  extraText,
  formKinds,
  offered,
  readFields,
  shownGroups,
  wordKey,
  type FormKind,
  type ListKey,
  type ShownField,
} from "../../modules/settings/public";
import { hiddenTwin, twinLabels, type Marks } from "../data/logic/twins";
import { Combo } from "../ui/Combo";
import { Check, FormError, Group } from "../ui/form";

export type Slots = Record<string, (f: ShownField) => ReactNode>;
const marked = ["phone", "taxId", "email"] as const;
type Marked = (typeof marked)[number];
const isForm = (kind: Kind): kind is FormKind =>
  formKinds.some((k) => k === kind);
const isMarked = (key: string): key is Marked => marked.some((k) => k === key);

// Shown once a box is left: who already has this phone, tax code or email.
export function TwinNote({
  kind,
  field,
  value,
  self,
}: {
  kind: Kind;
  field: Marked;
  value: string;
  self?: string;
}) {
  const m = useSales(),
    found = m.twinsFor(kind, { [field]: value }, self);
  if (!found.length) return null;
  const seen = found.flatMap((x) => (x.row ? [x.row] : []));
  return (
    <small className="ui-twin" role="status">
      {seen.slice(0, 3).map((r) => (
        <span key={r.id}>
          Trùng với {r.id} · {r.name}{" "}
          <a
            href={m.href(slugOf(r), { view: r.id })}
            target="_blank"
            rel="noopener"
          >
            Mở hồ sơ đó
          </a>
        </span>
      ))}
      {!seen.length && <span>{hiddenTwin}</span>}
    </small>
  );
}
// Lets a record that looks like another through on the second press only.
export function useTwinGuard(kind: Kind, self?: string) {
  const m = useSales(),
    [warned, warn] = useState("");
  return (draft: Marks & { name?: string }) => {
    const [twin] = m.twinsFor(kind, draft, self),
      alike =
        kind === "customer" && draft.name
          ? m
              .rows("customer")
              .find(
                (r) =>
                  r.id !== self &&
                  !r.mergedInto &&
                  wordKey(r.name) === wordKey(draft.name!),
              )
          : undefined;
    if (!twin && !alike) return;
    const token = JSON.stringify([
      draft.name,
      draft.phone,
      draft.taxId,
      draft.email,
    ]);
    if (warned === token) return;
    warn(token);
    const row = twin?.row ?? (twin ? undefined : alike);
    throw new FormError({
      [twin?.field ?? "name"]:
        (twin ? twinLabels[twin.field] : "Tên") +
        (row
          ? " trùng với " + row.id + " · " + row.name + "."
          : " đã có hồ sơ, hỏi QLKD.") +
        " Bấm lưu lần nữa nếu vẫn muốn lưu.",
    });
  };
}

function OneField({
  field: f,
  kind,
  row,
  self,
}: {
  field: ShownField;
  kind: FormKind;
  row?: Row;
  self?: string;
}) {
  const kept = f.extra
      ? row?.extra?.[f.extra.key]
      : (row as Record<string, unknown> | undefined)?.[f.key],
    // A default from Settings is only for a record that does not exist yet.
    value = (kept ?? (row ? "" : (f.preset ?? ""))) as string | number;
  const base = {
    name: f.key,
    label: f.label,
    required: f.need,
    hint: f.hint,
  };
  if (f.type === "check")
    return (
      <Check
        name={f.key}
        label={f.label}
        hint={f.hint}
        value={kept === undefined ? f.preset === "1" : kept === true}
      />
    );
  if (f.list)
    return <ListField {...base} list={f.list} value={String(value)} />;
  if (f.hints)
    return <Combo {...base} free options={f.hints} value={String(value)} />;
  return (
    <Field
      {...base}
      type={f.type === "area" ? "textarea" : f.type}
      value={value}
      options={f.of}
      max={f.max}
      check={
        isMarked(f.key) && ["customer", "lead", "contact"].includes(kind)
          ? (v) => (
              <TwinNote
                kind={kind}
                field={f.key as Marked}
                value={v}
                self={self}
              />
            )
          : undefined
      }
    />
  );
}
// One form, drawn from its description and from what Settings says about it.
// Boxes that depend on other records come from the screen, through `slots`.
export function RecordFields({
  kind,
  row,
  self,
  slots = {},
}: {
  kind: FormKind;
  row?: Row;
  self?: string;
  slots?: Slots;
}) {
  const m = useSales();
  return shownGroups(m.db.settings, kind).map((g) => {
    const fields = g.fields.filter((f) => !f.slot || slots[f.key]);
    return fields.length ? (
      <Group key={g.name} name={g.name} fold={g.fold}>
        {fields.map((f) => (
          <Fragment key={f.key}>
            {slots[f.key] ? (
              slots[f.key](f)
            ) : (
              <OneField field={f} kind={kind} row={row} self={self} />
            )}
          </Fragment>
        ))}
      </Group>
    ) : null;
  });
}
export function useReadFields(kind: FormKind) {
  const m = useSales();
  return (f: FormData): Partial<Row> => {
    const { data, wrong } = readFields(f, m.db.settings, kind);
    if (Object.keys(wrong).length) throw new FormError(wrong);
    return data;
  };
}
// Own fields as label and value, for the detail screens.
export function useExtraFacts(row: Row): [string, string][] {
  const m = useSales();
  return m
    .extras(row.kind)
    .map((x) => [x.name, extraText(x, row.extra)] as [string, string]);
}

// What was filled in on the form and is not on the detail screen yet.
export function MoreFacts({
  row: r,
  skip = [],
  title = "Thông tin thêm",
}: {
  row: Row;
  skip?: string[];
  title?: string;
}) {
  const m = useSales();
  if (!isForm(r.kind)) return null;
  const items: [string, ReactNode][] = [];
  for (const f of shownGroups(m.db.settings, r.kind).flatMap((g) => g.fields)) {
    if (f.extra) {
      const text = extraText(f.extra, r.extra);
      if (text) items.push([f.label, text]);
      continue;
    }
    if (skip.includes(f.key) || f.key === "lines") continue;
    const v: unknown = Reflect.get(r, f.key);
    if (v === undefined || v === "" || v === false || v === 0) continue;
    const linked =
      typeof v === "string" &&
      ["contact", "deal", "order", "quote", "parent"].includes(f.key)
        ? m.db[v]
        : undefined;
    if (Array.isArray(v)) {
      if (v.length && v.every((x) => typeof x === "string"))
        items.push([f.label, v.join(", ")]);
    } else if (linked)
      items.push([
        f.label,
        <a key="l" href={m.href(slugOf(linked), { view: linked.id })}>
          {linked.id} · {linked.name}
        </a>,
      ]);
    else if (typeof v === "string")
      items.push([f.label, /^\d{4}-\d\d-\d\d$/.test(v) ? vi(v) : v]);
    else if (typeof v === "number")
      items.push([f.label, f.type === "money" ? cash(v) : num(v)]);
    else if (v === true) items.push([f.label, "Có"]);
  }
  return items.length ? (
    <section>
      <h3>{title}</h3>
      <Facts items={items} />
    </section>
  ) : null;
}

// Words picked one by one from a shared list, posted together.
export function Words({
  name,
  label,
  list,
  value,
  onChange,
}: {
  name: string;
  label: string;
  list: ListKey;
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const m = useSales(),
    all = offered(m.db.settings?.lists, list);
  return (
    <fieldset className="ui-words ui-wide">
      <legend>{label}</legend>
      <div className="sx-line">
        {[...new Set([...all, ...value])].map((word) => (
          <button
            key={word}
            type="button"
            aria-pressed={value.includes(word)}
            onClick={() =>
              onChange(
                value.includes(word)
                  ? value.filter((x) => x !== word)
                  : [...value, word],
              )
            }
          >
            {word}
          </button>
        ))}
        {!all.length && !value.length && (
          <small>Chưa có giá trị nào trong Thiết lập, Danh mục.</small>
        )}
      </div>
      <input type="hidden" name={name} value={value.join("|")} />
    </fieldset>
  );
}

export type Place = NonNullable<Row["places"]>[number];
export const maxPlaces = 5;
const blank: Place = { name: "", phone: "", address: "", ward: "", city: "" };
export const placesOf = (r?: Row): Place[] =>
  r?.places?.length
    ? r.places
    : r?.shipping
      ? [{ ...blank, address: r.shipping, main: true }]
      : [];
// A line nobody filled in is not an address.
export const filledPlaces = (all: Place[]) =>
  all.filter((x) => x.address.trim() || x.ward.trim() || x.city.trim());
export function Places({
  value,
  onChange,
}: {
  value: Place[];
  onChange: (next: Place[]) => void;
}) {
  const m = useSales();
  const edit = (i: number, data: Partial<Place>) =>
    onChange(value.map((x, j) => (j === i ? { ...x, ...data } : x)));
  const text = (
    i: number,
    key: "name" | "phone" | "address" | "ward",
    label: string,
  ) => (
    <label>
      {label}
      <input
        type={key === "phone" ? "tel" : "text"}
        value={value[i][key]}
        onChange={(e) => edit(i, { [key]: e.target.value })}
      />
    </label>
  );
  return (
    <div className="ui-wide sx-stack">
      {value.map((x, i) => (
        <section className="sx-box sx-stack" key={i}>
          <div className="section-title">
            <label>
              <input
                type="radio"
                name="mainPlace"
                checked={!!x.main || (i === 0 && !value.some((y) => y.main))}
                onChange={() =>
                  onChange(value.map((y, j) => ({ ...y, main: j === i })))
                }
              />{" "}
              Địa chỉ {i + 1} · Mặc định
            </label>
            <button
              type="button"
              onClick={() => onChange(value.filter((_, j) => j !== i))}
            >
              Bỏ địa chỉ
            </button>
          </div>
          <div className="sx-fields">
            {text(i, "name", "Người nhận")}
            {text(i, "phone", "Điện thoại")}
            <Combo
              free
              label="Tỉnh/thành"
              options={m.choices("city")}
              value={x.city}
              onPick={(city) => edit(i, { city })}
            />
            {text(i, "ward", "Phường/xã")}
            {text(i, "address", "Số nhà và đường")}
          </div>
        </section>
      ))}
      <div className="sx-line">
        <button
          type="button"
          disabled={value.length >= maxPlaces}
          onClick={() =>
            onChange([...value, { ...blank, main: !value.length }])
          }
        >
          Thêm địa chỉ giao
        </button>
        <button
          type="button"
          disabled={value.length >= maxPlaces}
          onClick={(e) => {
            const f = new FormData(e.currentTarget.form!);
            onChange([
              ...value,
              {
                name: "",
                phone: read(f, "phone"),
                address: read(f, "address"),
                ward: read(f, "ward"),
                city: read(f, "city"),
                main: !value.length,
              },
            ]);
          }}
        >
          Chép từ địa chỉ hóa đơn
        </button>
        <small>Tối đa {maxPlaces} địa chỉ.</small>
      </div>
    </div>
  );
}
