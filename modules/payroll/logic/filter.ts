import { z } from "zod";
import { type Item, expression, fold, library, live } from "./catalog";
export const headings = {
  code: "Mã thành phần",
  english: "Tên tiếng Anh",
  name: "Tên thành phần",
  units: "Đơn vị áp dụng",
  type: "Loại thành phần",
  nature: "Tính chất",
  tax: "Chịu thuế",
  reduction: "Giảm trừ khi tính thuế",
  cap: "Định mức",
  kind: "Kiểu giá trị",
  formula: "Giá trị",
  note: "Mô tả",
  origin: "Nguồn tạo",
  visible: "Hiển thị trên phiếu lương",
  status: "Trạng thái",
};
export type Column = keyof typeof headings;
export const keys = Object.keys(headings) as Column[];
export const common: Column[] = [
  "code",
  "name",
  "units",
  "type",
  "nature",
  "kind",
  "formula",
  "origin",
  "status",
];
export const ops = [
  "Chứa",
  "Không chứa",
  "Bằng",
  "Khác",
  "Bắt đầu bằng",
  "Kết thúc bằng",
  "Trống",
  "Không trống",
] as const;
export const categorical = (k: Column) =>
  [
    "type",
    "status",
    "nature",
    "tax",
    "kind",
    "origin",
    "visible",
    "reduction",
  ].includes(k);
export function cell(r: Item, k: Column) {
  if (k === "formula") return expression(r);
  if (k === "units") return r.units.join(", ");
  if (k === "reduction")
    return r.nature === "Thu nhập" ? "" : r.reduction ? "Có" : "Không";
  if (k === "tax") return r.nature === "Thu nhập" ? r.tax : "";
  return r[k];
}
const column = z.enum(keys as [Column, ...Column[]]);
export const rule = z.strictObject({
  key: column,
  op: z.enum(ops),
  value: z.string().max(600),
});
export type Rule = z.infer<typeof rule>;
export const query = z.strictObject({
  screen: z.enum(["list", "system", "trash", "pick"]),
  q: z.string().max(160),
  status: z.string().max(25),
  orgs: z.array(z.string().max(40)).max(5),
  rules: z.array(rule).max(20),
  sort: column.optional(),
  desc: z.boolean(),
  offset: z.number().int().min(0).max(3000),
  size: z.number().int().min(1).max(100),
});
export type Query = z.infer<typeof query>;
export const emptyQuery: Query = {
  screen: "list",
  q: "",
  status: "",
  orgs: [],
  rules: [],
  desc: false,
  offset: 0,
  size: 25,
};
function match(row: Item, { key, value, op }: Rule) {
  const a = fold(cell(row, key)),
    b = fold(value);
  switch (op) {
    case "Chứa":
      return a.includes(b);
    case "Không chứa":
      return !a.includes(b);
    case "Bằng":
      return a === b;
    case "Khác":
      return a !== b;
    case "Bắt đầu bằng":
      return a.startsWith(b);
    case "Kết thúc bằng":
      return a.endsWith(b);
    case "Trống":
      return !a;
    case "Không trống":
      return !!a;
  }
}
export function filterRows(items: Item[], f: Query) {
  const codes = new Set(items.map((r) => r.code));
  const src =
    f.screen === "system"
      ? library
      : f.screen === "pick"
        ? library.filter((r) => !codes.has(r.code))
        : items.filter((r) => (f.screen === "trash" ? !live(r) : live(r)));
  const words = fold(f.q).split(/\s+/);
  const rows = src.filter((r) => {
    const label = fold(
      [r.name, r.code, r.english, r.code.replaceAll("_", " ")].join(" "),
    );
    return (
      (!f.status || r.status === f.status) &&
      (!f.orgs.length ||
        f.orgs.includes("VinaKIN") ||
        r.units.includes("VinaKIN") ||
        r.units.some((x) => f.orgs.includes(x))) &&
      words.every((w) => label.includes(w)) &&
      f.rules.every((c) => match(r, c))
    );
  });
  const key = f.sort;
  if (key)
    rows.sort(
      (a, b) =>
        cell(a, key).localeCompare(cell(b, key), "vi", { numeric: true }) *
        (f.desc ? -1 : 1),
    );
  return rows;
}
export const exportSpec = z.strictObject({
  filter: query,
  codes: z.array(z.string().max(100)).max(3000),
  columns: z.array(column).min(1).max(keys.length),
});
export function exportRows(
  items: Item[],
  { filter, codes, columns }: z.infer<typeof exportSpec>,
) {
  const rows = filterRows(items, filter).filter(
    (r) => !codes.length || codes.includes(r.code),
  );
  return [
    columns.map((k) => headings[k]),
    ...rows.map((r) => columns.map((k) => cell(r, k))),
  ];
}
