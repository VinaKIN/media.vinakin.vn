import { z } from "zod";
import type { Row } from "../../../lib/crm/sales-model";
import type { Actor } from "./control";
import {
  active,
  allowed,
  keyTax,
  blank,
  submit,
  type Family,
  type Item,
  type Registry,
} from "./registry";

export const managing = [
  "unit",
  "position",
  "customerGroup",
  "materialGroup",
  "supplierGroup",
  "supplier",
  "warehouse",
] as const;
export type Managed = (typeof managing)[number];
export function managed(k: Family): k is Managed {
  return managing.some((x) => x === k);
}
export const stateOf = (r: Item) => r.data.usage || "Đang dùng";
export const levels = ["Đang dùng", "Ngừng dùng"];
export const catalogFields: Record<Managed, string[]> = {
  unit: [
    "parent",
    "level",
    "site",
    "short",
    "sort",
    "area",
    "head",
    "responsibility",
    "registration",
    "issued",
    "place",
    "address",
    "usage",
  ],
  position: ["unit", "title", "cluster", "responsibility", "usage"],
  customerGroup: ["parent", "note", "usage"],
  materialGroup: ["parent", "note", "usage"],
  supplierGroup: ["parent", "note", "usage"],
  supplier: [
    "parent",
    "type",
    "tax",
    "phone",
    "email",
    "address",
    "note",
    "usage",
  ],
  warehouse: ["head", "address", "note"],
};
export const headings: Record<string, string> = {
  id: "Mã",
  name: "Tên",
  parent: "Mã cấp trên",
  level: "Cấp tổ chức",
  site: "Khu vực",
  short: "Tên viết tắt",
  sort: "Thứ tự",
  area: "Lĩnh vực",
  head: "Mã người phụ trách",
  responsibility: "Nhiệm vụ",
  registration: "Số đăng ký",
  issued: "Ngày cấp",
  place: "Nơi cấp",
  address: "Địa chỉ",
  unit: "Mã đơn vị",
  title: "Chức danh",
  cluster: "Nhóm vị trí",
  note: "Diễn giải",
  type: "Loại hình",
  tax: "Mã số thuế",
  phone: "Điện thoại",
  email: "Email mẫu",
  usage: "Trạng thái sử dụng",
};
export const columnsFor = (kind: Managed) => [
  "id",
  "name",
  ...catalogFields[kind],
];
const normal = (s: string) =>
  s.trim().toLocaleLowerCase("vi").normalize("NFC").replace(/\s+/g, " ");
export const mapping = (header: string[], k: Managed) =>
  header.map(
    (h) => columnsFor(k).find((x) => normal(headings[x]) === normal(h)) ?? "",
  );
function guard(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
export function validateMap(kind: Managed, map: string[]) {
  const used = map.filter(Boolean);
  guard(
    used.includes("id") && used.includes("name"),
    "Cần ghép cột Mã và Tên.",
  );
  guard(
    used.length === new Set(used).size &&
      used.every((x) => columnsFor(kind).includes(x)),
    "Mỗi trường chỉ ghép một lần, đúng danh mục.",
  );
}
export type Verdict = {
  line: number;
  id: string;
  name: string;
  state: "Thêm" | "Sửa" | "Trùng" | "Lỗi" | "Bỏ qua";
  message: string;
};
export type Batch = { rows: Verdict[]; next: Registry; valid: number };
export function editableSheet(k: Family, actor: Actor) {
  return managed(k) && allowed(actor, k);
}
// Chạy thử trên bản sao. Khi xác nhận, lớp lưu kiểm tra lại phiên bản trước khi ghi cả lô.
export async function previewSheet(
  reg: Registry,
  actor: Actor,
  kind: Managed,
  values: string[][],
  map: string[],
  update: boolean,
  at: string,
  tick?: (n: number) => Promise<void>,
): Promise<Batch> {
  guard(editableSheet(kind, actor), "Không có quyền nhập danh mục này.");
  validateMap(kind, map);
  guard(
    values.length > 0 && values.length <= 5000,
    "Chọn từ 1 đến 5.000 dòng dữ liệu.",
  );
  const candidates = values
    .map((row, i) => {
      const data: Record<string, string> = {};
      map.forEach((k, j) => {
        if (k && row[j]?.trim()) data[k] = row[j].trim();
      });
      const { id = "", name = "", ...props } = data;
      return {
        id: id.toUpperCase(),
        name,
        props,
        line: i + 2,
        extra: row.slice(map.length).some((v) => v.trim()),
      };
    })
    .filter((r) => r.id || r.name || Object.keys(r.props).length || r.extra);
  guard(candidates.length, "Chưa có dòng dữ liệu.");
  const counts = new Map<string, number>();
  const tokens = (r: (typeof candidates)[number]) =>
    [
      r.id && "m:" + r.id,
      r.name && "n:" + normal(r.name),
      r.props.tax && "t:" + keyTax(r.props.tax),
    ].filter(Boolean);
  for (const r of candidates)
    for (const k of tokens(r)) counts.set(k, (counts.get(k) ?? 0) + 1);
  let next = reg,
    valid = 0;
  const rows: Verdict[] = [];
  const existing = new Map(reg.rows.map((r) => [r.id, r]));
  for (const row of candidates) {
    if (tick && rows.length % 50 === 0) await tick(rows.length);
    const { id, name, props, line } = row;
    const result = (state: Verdict["state"], message: string) =>
      rows.push({ id, name, line, state, message });
    if (!id || !name || row.extra) {
      result("Lỗi", "Kiểm tra mã, tên và các ô ngoài tiêu đề.");
      continue;
    }
    if (tokens(row).some((k) => (counts.get(k) ?? 0) > 1)) {
      result("Trùng", "Trùng mã, tên hoặc mã số thuế trong tệp.");
      continue;
    }
    const old = existing.get(id);
    if (old && (!update || old.removed || old.kind !== kind)) {
      result("Trùng", "Mã đã dùng hoặc đang lưu trữ.");
      continue;
    }
    try {
      guard(
        !props.issued || z.iso.date().safeParse(props.issued).success,
        "Ngày cấp dùng định dạng năm-tháng-ngày.",
      );
      guard(
        !props.sort || /^\d+$/.test(props.sort),
        "Thứ tự là số nguyên không âm.",
      );
      guard(
        !props.type || ["Doanh nghiệp", "Cá nhân"].includes(props.type),
        "Kiểm tra loại hình nhà cung cấp.",
      );
      guard(
        !props.level ||
          ["Bộ phận", "Phòng ban", "Đội", "Showroom"].includes(props.level),
        "Kiểm tra cấp tổ chức.",
      );
      guard(
        !props.site || ["Hà Nội", "Đà Nẵng", "TP.HCM"].includes(props.site),
        "Chọn một trong ba khu vực mẫu.",
      );
      guard(
        !props.area ||
          ["Kinh doanh", "Sản xuất", "Hỗ trợ", "Văn phòng"].includes(
            props.area,
          ),
        "Kiểm tra lĩnh vực.",
      );
      const item = {
        ...(old ?? blank(kind, id, name)),
        name,
        data: { ...old?.data, ...props },
      };
      const changes = map
        .filter((k) => k && k !== "id")
        .map((k) => {
          const a = k === "name" ? old?.name : old?.data[k],
            b = k === "name" ? name : item.data[k];
          return (a || "") === (b || "")
            ? ""
            : headings[k] + " · " + (a || "—") + " → " + (b || "—");
        })
        .filter(Boolean);
      if (!changes.length) {
        result("Bỏ qua", "Không thay đổi");
        continue;
      }
      guard(old || next.rows.length < 10000, "Vượt dung lượng danh mục mẫu.");
      next = submit(next, actor, item, !!old, at);
      valid++;
      result(old ? "Sửa" : "Thêm", changes.join(" | "));
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Lỗi dòng";
      result(/đã dùng|đã tồn tại/i.test(msg) ? "Trùng" : "Lỗi", msg);
    }
  }
  return { rows, next, valid };
}
export function tree(rows: Item[], kind: Family) {
  const list = active(rows, kind);
  const children = new Map<string, Item[]>(),
    seen = new Set<string>(),
    out: { item: Item; depth: number }[] = [];
  for (const r of list) {
    const k = r.data.parent || "";
    const a = children.get(k) ?? [];
    a.push(r);
    children.set(k, a);
  }
  function walk(seed: Item[]) {
    const stack = seed.map((item) => ({ item, depth: 0 })).reverse();
    while (stack.length) {
      const v = stack.pop()!;
      if (seen.has(v.item.id)) continue;
      seen.add(v.item.id);
      out.push(v);
      const a = children.get(v.item.id) ?? [];
      for (let i = a.length - 1; i >= 0; i--)
        stack.push({ item: a[i], depth: v.depth + 1 });
    }
  }
  walk(children.get("") ?? []);
  walk(list);
  return out;
}
export const usage = (n: number) => (n ? "Có phát sinh" : "Chưa phát sinh");
export function relations(rows: Row[]) {
  const index = new Map<string, Set<string>>();
  function link(id: string | undefined, doc: string) {
    if (!id) return;
    const v = index.get(id) ?? new Set<string>();
    v.add(doc);
    index.set(id, v);
  }
  for (const r of rows) {
    if (r.deleted) continue;
    link(r.customer, r.id);
    link(r.sku, r.id);
    for (const l of r.lines ?? []) link(l.sku, r.id);
    if (r.kind === "movement" || r.kind === "stockout") {
      link(r.warehouse, r.id);
      if (r.kind === "movement") link(r.to, r.id);
    }
  }
  return index;
}
const numeric = z
  .string()
  .trim()
  .max(16)
  .refine(
    (s) => s === "" || (/^\d+(\.\d{1,3})?$/.test(s) && Number(s) <= 1000000000),
  );
const bounds = z
  .object({ min: numeric, max: numeric })
  .refine((o) => !o.min || !o.max || +o.min <= +o.max);
export const specSchema = z.object({
  sku: z.string().min(1).max(100),
  system: z.string().trim().max(100),
  thickness: numeric,
  hn: bounds,
  hcm: bounds,
});
export type Spec = z.infer<typeof specSchema>;
export const specs = z
  .array(
    z.object({
      at: z.iso.datetime(),
      by: z.literal("director"),
      value: specSchema,
    }),
  )
  .max(10000);
export const emptySpec = (sku: string): Spec => ({
  sku,
  system: "",
  thickness: "",
  hn: { min: "", max: "" },
  hcm: { min: "", max: "" },
});
export function saveSpec(
  history: z.infer<typeof specs>,
  actor: Actor,
  r: Row,
  s: Spec,
  at: string,
) {
  guard(actor === "director", "Chỉ Giám đốc được lưu cấu hình mẫu.");
  guard(
    r.kind === "product" &&
      !r.deleted &&
      r.nature === "Hàng hóa" &&
      r.id === s.sku,
    "Cần đúng mã hàng hóa tại CRM.",
  );
  const parsed = specSchema.safeParse(s);
  guard(
    parsed.success && (!s.thickness || +s.thickness > 0),
    "Kiểm tra độ dày, số không âm và mức tối thiểu không vượt tối đa.",
  );
  const old =
    history.find((x) => x.value.sku === s.sku)?.value ?? emptySpec(s.sku);
  guard(
    JSON.stringify(old) !== JSON.stringify(parsed.data),
    "Chưa có thay đổi.",
  );
  return specs.parse([{ at, by: actor, value: parsed.data }, ...history]);
}
export function alertStock(n: number, v: Spec["hn"]) {
  return v.min && n < +v.min
    ? "Dưới tối thiểu"
    : v.max && n > +v.max
      ? "Trên tối đa"
      : v.min || v.max
        ? "Trong ngưỡng"
        : "Chưa cấu hình";
}
