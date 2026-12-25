// One person or company on file twice. Forms, spreadsheets and the save
// command all ask here, so they always agree on what counts as the same.
import {
  type DB,
  type Kind,
  type Row,
  list,
} from "../../../lib/crm/sales-model";
import type { DupeRules } from "../../../modules/settings/logic/schema";

// "+84 900 000 123", "0900.000.123" and "0900000123" are one number.
export const phoneKey = (v = "") =>
  v.replace(/\D/g, "").replace(/^(?:00)?84(?=\d{9}$)/, "0");
export const taxKey = (v = "") => v.replace(/[^\d]/g, "");
export type TwinField = DupeRules["fields"][number];
export const twinLabels: Record<TwinField, string> = {
  taxId: "Mã số thuế",
  phone: "Điện thoại",
  email: "Email",
};
const pools: Partial<Record<Kind, Kind[]>> = {
  customer: ["customer"],
  lead: ["lead", "customer"],
  contact: ["contact"],
};
export type Marks = Partial<
  Pick<Row, "phone" | "phone2" | "zalo" | "email" | "taxId">
>;
const keysOf = (r: Marks, field: TwinField) =>
  field === "phone"
    ? [r.phone, r.phone2].map((v) => phoneKey(v)).filter((v) => v.length > 7)
    : field === "taxId"
      ? [taxKey(r.taxId)].filter((v) => v.length > 8)
      : [(r.email ?? "").trim().toLowerCase()].filter(Boolean);

export function findTwins(
  db: DB,
  kind: Kind,
  draft: Marks,
  fields: readonly TwinField[],
  self = "",
) {
  const wanted = fields
    .map((field) => ({ field, keys: keysOf(draft, field) }))
    .filter((x) => x.keys.length);
  if (!wanted.length) return [];
  return (pools[kind] ?? []).flatMap((k) =>
    list(db, k).flatMap((row) => {
      if (row.id === self || row.mergedInto) return [];
      const hit = wanted.find(({ field, keys }) =>
        keysOf(row, field).some((v) => keys.includes(v)),
      );
      return hit ? [{ row, field: hit.field }] : [];
    }),
  );
}
export const hiddenTwin = "Đã có hồ sơ, hỏi QLKD.";
