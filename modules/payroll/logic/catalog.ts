import { z } from "zod";
import { rows, lines as slip } from "./public-sample";
import {
  calc,
  decimal,
  display,
  parseFormula,
  round,
  type Value,
} from "./formula";
export const units = [
  "VinaKIN",
  "Văn phòng",
  "Công trình",
  "Kho / Xưởng",
  "Đội đã giải thể",
] as const;
export const types = [
  "Thông tin nhân viên",
  "Chấm công",
  "Doanh số",
  "KPI",
  "Sản phẩm",
  "Lương",
  "Thuế TNCN",
  "Bảo hiểm - Công đoàn",
  "Khác",
] as const;
export const kinds = ["Số", "Tiền tệ", "Phần trăm", "Chữ", "Ngày"] as const;
export const natures = ["Thu nhập", "Khấu trừ", "Khác"] as const;
export const taxes = [
  "Chịu thuế",
  "Miễn thuế toàn phần",
  "Miễn thuế một phần",
] as const;
export const scopes = [
  "Trong cùng đơn vị công tác",
  "Dưới quyền",
  "Thuộc cơ cấu tổ chức",
] as const;
export const modes = ["Công thức", "Cộng tổng", "Mặc định"] as const;
export const visibility = ["Có", "Không", "Khi khác 0"] as const;
export const fold = (s: string) =>
  s
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
export const makeCode = (s: string) =>
  fold(s)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/^(\d)/, "_$1")
    .slice(0, 100);
const key = z.string().regex(/^[A-Z_Đ][A-Z_Đ0-9]{0,99}$/);
const fx = z.string().trim().max(600);
export const component = z.strictObject({
  code: key,
  name: z.string().trim().min(1).max(180),
  english: z.string().trim().max(180),
  origin: z.enum(["Mặc định", "Tự thêm"]),
  units: z.array(z.enum(units)).min(1).max(4),
  type: z.enum(types),
  nature: z.enum(natures),
  kind: z.enum(kinds),
  tax: z.enum(taxes),
  reduction: z.boolean(),
  cap: fx,
  exceed: z.boolean(),
  mode: z.enum(modes),
  formula: fx,
  scope: z.enum(scopes),
  target: z.string().max(100),
  taxable: fx,
  exempt: fx,
  note: z.string().trim().max(800),
  visible: z.enum(visibility),
  status: z.enum(["Đang theo dõi", "Ngừng theo dõi", "Đã xóa"]),
});
export type Item = z.infer<typeof component>;
export function blank(): Item {
  return {
    code: "",
    name: "",
    english: "",
    origin: "Tự thêm",
    units: ["VinaKIN"],
    type: "Lương",
    nature: "Thu nhập",
    kind: "Tiền tệ",
    tax: "Chịu thuế",
    reduction: false,
    cap: "",
    exceed: false,
    mode: "Công thức",
    formula: "",
    scope: scopes[0],
    target: "",
    taxable: "",
    exempt: "",
    note: "",
    visible: "Có",
    status: "Đang theo dõi",
  };
}
export function parseCatalogRows(data: string[][]) {
  return data.map(([code, name, origin, type, nature, kind, formula]) =>
    component.parse({
      ...blank(),
      code,
      name,
      origin: origin === "Tự thêm" ? origin : "Mặc định",
      type,
      nature,
      kind,
      formula,
      mode: formula === "=" + code ? "Mặc định" : "Công thức",
    }),
  );
}
const seed = parseCatalogRows(rows);
export const library = seed.filter((r) => r.origin === "Mặc định");
const defaults = new Map(library.map((r) => [r.code, r]));
// Một phiên thử chạy trong một tiến trình riêng. Không ghi danh mục riêng vào mã tĩnh.
export function setTrialLibrary(data: unknown) {
  const source = z.array(component).length(139).parse(data);
  if (
    source.some((r, i) => r.origin !== "Mặc định" || r.code !== library[i].code)
  )
    throw Error("Danh mục gốc không khớp.");
  library.splice(0, library.length, ...source);
  for (const row of source) defaults.set(row.code, row);
}
export const revisionSchema = z.strictObject({
  version: z.number().int().positive(),
  at: z.string().max(40),
  action: z.string().max(30),
  before: component.optional(),
  after: component,
});
export type Revision = z.infer<typeof revisionSchema>;
export const stateSchema = z.strictObject({
  revision: z.number().int().nonnegative(),
  items: z.array(component).max(3000),
  history: z.array(revisionSchema).max(500).optional(),
});
export type Catalog = z.infer<typeof stateSchema>;
export function initial(): Catalog {
  return { revision: 0, items: structuredClone(seed.slice(0, 202)) };
}
export const operation = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("batch"),
    codes: z.array(key).min(1).max(200),
    units: component.shape.units.optional(),
    visible: component.shape.visible.optional(),
  }),
  z.strictObject({
    action: z.literal("save"),
    previous: key.optional(),
    item: component,
  }),
  z.strictObject({
    action: z.enum(["add", "stop", "resume", "remove", "restore"]),
    codes: z.array(key).min(1).max(500),
  }),
]);
export type Op = z.infer<typeof operation>;
export const command = z.strictObject({
  version: z.number().int().nonnegative(),
  op: operation,
});
export type Command = z.infer<typeof command>;
export const resolveFormula = (r: Item) =>
  r.mode === "Mặc định" ? (defaults.get(r.code)?.formula ?? "") : r.formula;
export const builtin = (r: Item) =>
  r.origin === "Mặc định" &&
  r.mode === "Mặc định" &&
  resolveFormula(r) === "=" + r.code;
export const expression = (r: Item) =>
  r.mode === "Cộng tổng" ? r.scope + " · " + r.target : resolveFormula(r);
export function references(r: Item) {
  return [
    ...new Set(
      [
        !builtin(r) && r.mode !== "Cộng tổng" ? resolveFormula(r) : "",
        r.cap,
        r.taxable,
        r.exempt,
      ]
        .flatMap((f) => (f ? parseFormula(f).codes : []))
        .concat(r.mode === "Cộng tổng" ? [r.target] : []),
    ),
  ];
}
export const live = (r: Item) => r.status !== "Đã xóa";
export function usages(items: Item[], code: string) {
  const used = items
    .filter((x) => live(x) && x.code !== code && references(x).includes(code))
    .map((x) => x.code);
  if (slip.some(([, ref]) => ref.split(" + ").includes(code)))
    used.push("Phiếu minh họa 31 dòng");
  if (
    [
      "TONG_THU_NHAP",
      "TONG_KHAU_TRU",
      "LUONG_KY_NAY",
      "THUC_LINH",
      "TAM_UNG",
    ].includes(code)
  )
    used.push("Tổng hợp kỳ lương");
  if (
    ["TONG_THU_NHAP", "TONG_KHAU_TRU", "LUONG_KY_NAY", "THUC_LINH"].includes(
      code,
    )
  )
    used.push("Mẫu bảng lương chuẩn");
  return used;
}
function requireRule(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
export function validate(items: Item[]) {
  const all = new Map(items.filter(live).map((i) => [i.code, i]));
  requireRule(
    new Set(items.map((r) => r.code)).size === items.length,
    "Mã đã tồn tại, kiểm tra cả thùng rác.",
  );
  const done = new Set<string>();
  function visit(code: string, path: string[]) {
    if (done.has(code)) return;
    requireRule(
      !path.includes(code),
      "Tham chiếu vòng · " + [...path, code].join(" → "),
    );
    const row = all.get(code);
    requireRule(row, "Không tìm thấy mã " + code);
    requireRule(path.length < 80, "Chuỗi công thức quá dài.");
    for (const dep of references(row)) visit(dep, [...path, code]);
    done.add(code);
  }
  for (const r of all.values()) visit(r.code, []);
}
export function validateItem(r: Item, items: Item[], previous?: string) {
  requireRule(
    r.name.trim() && r.units.length,
    "Nhập tên và chọn đơn vị áp dụng.",
  );
  requireRule(
    new Set(r.units).size === r.units.length &&
      (r.units.length === 1 || !r.units.includes(units[0])),
    "Chọn toàn công ty hoặc từng đơn vị riêng, không chọn trùng.",
  );
  requireRule(
    key.safeParse(r.code).success && !["TRUE", "FALSE"].includes(r.code),
    "Mã bắt đầu bằng chữ hoặc _, chỉ dùng chữ hoa, số, Đ và _.",
  );
  const old = items.find((i) => i.code === previous);
  if (previous)
    requireRule(old && live(old), "Thành phần không tồn tại hoặc đã bị xóa.");
  requireRule(
    !items.some((i) => i.code !== previous && i.code === r.code),
    "Mã đã tồn tại, kiểm tra cả thùng rác.",
  );
  requireRule(
    r.origin === (old?.origin ?? "Tự thêm") &&
      r.status === (old?.status ?? "Đang theo dõi"),
    "Không thể thay đổi nguồn hoặc trạng thái bằng biểu mẫu.",
  );
  if (old?.origin === "Mặc định")
    requireRule(
      r.code === old.code &&
        r.type === old.type &&
        r.nature === old.nature &&
        r.reduction === old.reduction,
      "Không thể sửa thuộc tính cố định của hệ thống.",
    );
  if (!old || old.code !== r.code) {
    requireRule(!defaults.has(r.code), "Mã dành cho thư viện hệ thống.");
    if (old) {
      const refs = usages(items, old.code);
      requireRule(
        !refs.length,
        "Không thể đổi mã đang dùng tại " + refs.join(", "),
      );
    }
  }
  requireRule(
    r.nature === "Khác" ? !r.cap && !r.exceed : r.kind === "Tiền tệ",
    "Kiểm tra định mức và kiểu giá trị.",
  );
  if (r.mode === "Mặc định")
    requireRule(
      r.origin === "Mặc định" && r.formula === defaults.get(r.code)?.formula,
      "Công thức hệ thống chưa hợp lệ.",
    );
  if (r.mode === "Cộng tổng") {
    requireRule(
      !["Chữ", "Ngày"].includes(r.kind) &&
        !!r.target &&
        items.some(
          (x) =>
            x.code === r.target && live(x) && !["Chữ", "Ngày"].includes(x.kind),
        ),
      "Chọn một thành phần số để cộng.",
    );
  }
  if (r.nature === "Thu nhập" && r.tax === taxes[2])
    requireRule(
      !!r.taxable !== !!r.exempt,
      "Chỉ nhập một phần chịu thuế hoặc miễn thuế.",
    );
  else requireRule(!r.taxable && !r.exempt, "Kiểm tra lại lựa chọn thuế.");
  const next = [...items.filter((i) => i.code !== previous), r];
  validate(next);
  // Kiểm tra biểu thức độc lập mà không gán số giả cho dữ liệu theo kỳ.
  const fixed = (s: string) => !!s && !parseFormula(s).codes.length;
  if (fixed(r.cap)) checkCap(parseFormula(r.cap).run(missingInput));
  const part = r.taxable || r.exempt;
  if (fixed(part)) {
    const amount = parseFormula(part).run(missingInput);
    requireRule(
      typeof amount === "object" && amount.n >= 0n,
      "Phần khai báo phải là số không âm.",
    );
  }
  if (r.mode !== "Cộng tổng" && fixed(resolveFormula(r))) {
    if (!references(r).length) trial(r, next, {});
    else checkResult(r.kind, parseFormula(resolveFormula(r)).run(missingInput));
  }
}
function missingInput(code: string): never {
  throw Error("Thiếu dữ liệu cho " + code);
}
function validDate(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const date = new Date(s + "T00:00:00Z");
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === s
  );
}
function checkResult(kind: Item["kind"], value: Value) {
  if (kind === "Chữ" || kind === "Ngày") {
    requireRule(
      typeof value === "string" && (kind !== "Ngày" || validDate(value)),
      "Kiểm tra giá trị chữ hoặc ngày YYYY-MM-DD.",
    );
  } else
    requireRule(typeof value === "object", "Công thức phải trả kết quả số.");
}
function checkCap(cap: Value) {
  requireRule(typeof cap === "object", "Định mức phải là số.");
  requireRule(cap.n >= 0n, "Định mức không được âm.");
}
export function change(state: Catalog, raw: Command, at?: string): Catalog {
  const { version, op } = command.parse(raw);
  requireRule(
    version === state.revision,
    "Dữ liệu đã thay đổi. Tải lại trước khi lưu.",
  );
  let items = state.items.slice();
  if (op.action === "batch") {
    requireRule(op.visible || op.units, "Chọn nội dung cần đổi.");
    const ids = new Set(op.codes);
    requireRule(
      ids.size === op.codes.length &&
        items.filter((r) => live(r) && ids.has(r.code)).length === ids.size,
      "Danh sách có mã trùng, đã xóa hoặc không tồn tại.",
    );
    if (op.units)
      requireRule(
        new Set(op.units).size === op.units.length &&
          (op.units.length === 1 || !op.units.includes(units[0])),
        "Chọn công ty hoặc từng đơn vị, không chọn trùng.",
      );
    items = items.map((r) =>
      ids.has(r.code)
        ? { ...r, visible: op.visible ?? r.visible, units: op.units ?? r.units }
        : r,
    );
    validate(items);
  } else if (op.action === "save") {
    validateItem(op.item, items, op.previous);
    if (op.previous)
      items = items.map((i) => (i.code === op.previous ? op.item : i));
    else items.unshift(op.item);
  } else {
    for (const code of new Set(op.codes)) {
      const i = items.findIndex((x) => x.code === code),
        r = items[i];
      if (op.action === "add") {
        const source = defaults.get(code);
        requireRule(
          source && i === -1,
          "Mã đã được thêm hoặc đang ở thùng rác.",
        );
        items.unshift({ ...source });
        continue;
      }
      requireRule(
        r && (op.action === "restore" ? !live(r) : live(r)),
        "Kiểm tra lại các mục đã chọn.",
      );
      if (op.action === "remove") {
        // Mọi mã trong một lệnh được kiểm tra trên cùng danh mục trước khi sửa.
        const used = usages(state.items, code);
        requireRule(
          !used.length,
          code + " đang dùng tại " + used.join(", ") + ". Hãy ngừng theo dõi.",
        );
      }
      items[i] = {
        ...r,
        status:
          op.action === "remove"
            ? "Đã xóa"
            : op.action === "stop"
              ? "Ngừng theo dõi"
              : "Đang theo dõi",
      };
    }
    validate(items);
  }
  requireRule(items.length <= 3000, "Danh mục thử đã đầy.");
  const next: Catalog = { revision: version + 1, items };
  if (at) {
    const old = new Map(state.items.map((x) => [x.code, x]));
    const entries: Revision[] = items
      .filter((x) => x !== old.get(x.code))
      .map((after) => ({
        version: next.revision,
        at,
        action:
          op.action === "save" ? (op.previous ? "edit" : "create") : op.action,
        before: old.get(
          op.action === "save" && op.previous ? op.previous : after.code,
        ),
        after,
      }));
    next.history = entries.concat(state.history ?? []).slice(0, 500);
  }
  return next;
}
export const examples: Record<string, string> = {
  LUONG_CO_BAN: "10000000",
  SO_CONG_CHUAN: "26",
  SO_NGAY_NGHI_KHONG_LUONG: "2",
  TY_LE_HUONG_LUONG: "1",
  DOANH_SO_THUC_TE: "85000000",
  DOANH_SO_MUC_TIEU: "100000000",
  TAM_UNG: "500000",
  TONG_THU_NHAP: "10000000",
  TONG_KHAU_TRU: "600000",
};
export function trial(row: Item, items: Item[], input: Record<string, string>) {
  if (row.nature === "Thu nhập" && row.tax === taxes[2]) {
    requireRule(
      !!row.taxable.trim() !== !!row.exempt.trim(),
      "Chỉ nhập một phần chịu thuế hoặc miễn thuế.",
    );
  }
  const get = (code: string): Value => {
    const ref = items.find((x) => x.code === code && live(x));
    if (!ref) throw Error("Không tìm thấy mã " + code);
    const s = input[code]?.trim();
    if (!s) throw Error("Nhập dữ liệu thử cho " + code);
    if (ref.kind === "Ngày" && !validDate(s))
      throw Error("Kiểm tra ngày của " + code + " (YYYY-MM-DD).");
    return ["Chữ", "Ngày"].includes(ref.kind) ? s : decimal(s);
  };
  const run = (s: string) => parseFormula(s).run(get);
  let value: Value;
  if (row.mode === "Cộng tổng") {
    const list = (input[row.target] ?? "").split(";");
    value = list.reduce<Value>(
      (a, v) => calc("+", a, decimal(v)),
      decimal("0"),
    );
  } else if (builtin(row) || !resolveFormula(row)) {
    const s = input[row.code]?.trim();
    if (!s) throw Error("Chưa có dữ liệu thử.");
    value = ["Chữ", "Ngày"].includes(row.kind) ? s : decimal(s);
  } else value = run(resolveFormula(row));
  checkResult(row.kind, value);
  let capped = false;
  if (row.cap && !row.exceed) {
    const cap = run(row.cap);
    checkCap(cap);
    if (calc(">", value, cap)) {
      value = cap;
      capped = true;
    }
  }
  if (row.kind === "Tiền tệ") value = round(value);
  const result = [display(value, row.kind)];
  if (capped) result.push("Đã áp định mức");
  if (row.exempt || row.taxable) {
    const amount = run(row.exempt || row.taxable);
    requireRule(
      typeof amount === "object" && amount.n >= 0n,
      "Phần khai báo phải là số không âm.",
    );
    const part = round(amount);
    if (calc("<", part, decimal("0")) || calc(">", part, value))
      throw Error("Phần khai báo phải nằm trong giá trị tính được.");
    const rest = calc("-", value, part);
    result.push(
      "Chịu thuế " + display(row.taxable ? part : rest, "Tiền tệ"),
      "Miễn thuế " + display(row.exempt ? part : rest, "Tiền tệ"),
    );
  }
  return result.join(" · ");
}
