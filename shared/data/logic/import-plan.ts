import {
  type Changes,
  type DB,
  type Line,
  type Role,
  type Row,
  buyers,
  idFor,
  legalForms,
  list,
  stockRooms,
} from "../../../lib/crm/sales-model";
import {
  ensure,
  inventory,
  makeLine,
  plus,
  reprice,
  tariff,
} from "../../../lib/crm/sales-calc";
import { type Command, nextCode, startImportCheck } from "../../../lib/crm/sales-store";
import { parseCustomer } from "../../../lib/crm/customer-demo";
import { reps } from "../../../lib/crm/presentation";
import {
  type FormKind,
  type ListKey,
  type Lists,
  docsOf,
  extraKey,
  extraText,
  extrasOf,
  formGroups,
  listNames,
  listOf,
  readExtra,
  sameWord,
  viewOf,
  wordKey,
} from "../../../modules/settings/public";

import { phoneKey } from "./twins";
export { phoneKey };

export const importKinds = {
  customer: "Khách hàng",
  lead: "Tiềm năng",
  contact: "Liên hệ",
  product: "Hàng hóa",
  deal: "Cơ hội",
  quote: "Báo giá",
  order: "Đơn hàng",
  stock: "Tồn kho",
} as const;
export type ImportKind = keyof typeof importKinds;
export const leaderOnly: ImportKind[] = [
  "product",
  "stock",
  "deal",
  "quote",
  "order",
];
export const maxRows = 2000;
type Column = {
  key: string;
  label: string;
  need?: boolean;
  // Other headings people use for the same column.
  also?: string;
  type?: "number" | "date" | "check";
  max?: number;
  // Settings asks for it on new records; an update may leave it out.
  asked?: boolean;
  // Belongs to the whole paper, so only its first row counts.
  paper?: boolean;
  pick?: ListKey;
  of?: readonly string[];
  full?: boolean;
  sample?: string;
};
const phone: Column = {
  key: "phone",
  label: "Điện thoại",
  also: "SĐT|Số điện thoại|Phone|Di động|Mobile|ĐT",
  sample: "0900 000 950",
};
const email: Column = {
  key: "email",
  label: "Email",
  also: "E-mail|Thư điện tử",
  sample: "lienhe@example.test",
};
const note: Column = { key: "note", label: "Ghi chú", also: "Mô tả|Note" };
const rep: Column = {
  key: "rep",
  label: "Phụ trách",
  also: "Nhân viên phụ trách|Nhân viên|Sale|Người thực hiện",
  of: reps,
};
const city: Column = {
  key: "city",
  label: "Tỉnh/thành",
  also: "Tỉnh|Thành phố|Tỉnh thành|Khu vực",
  pick: "city",
  sample: "Hà Nội",
};
const source: Column = {
  key: "source",
  label: "Nguồn",
  also: "Nguồn gốc|Nguồn khách",
  pick: "source",
  sample: "Website",
};
const client: Column = {
  key: "customer",
  label: "Khách hàng",
  also: "Mã khách|Mã khách hàng|Tên khách hàng|Tên khách",
  need: true,
  sample: "KH-101",
};
const lines: Column[] = [
  {
    key: "doc",
    label: "Số phiếu",
    also: "Số báo giá|Số đơn hàng|Mã phiếu|STT phiếu",
    need: true,
    sample: "1",
  },
  client,
  {
    key: "sku",
    label: "Mã hàng",
    also: "Mã hàng hóa|SKU|Mã SP",
    need: true,
    sample: "SP-04",
  },
  {
    key: "qty",
    label: "Số lượng",
    also: "SL|Qty",
    type: "number",
    need: true,
    sample: "10",
  },
  { key: "width", label: "Rộng (mm)", type: "number", full: true },
  { key: "height", label: "Cao (mm)", type: "number", full: true },
  {
    key: "discount",
    label: "Giảm dòng (%)",
    also: "Chiết khấu|Tỷ lệ chiết khấu|CK",
    type: "number",
  },
  note,
];
export const columns: Record<ImportKind, Column[]> = {
  customer: [
    {
      key: "id",
      label: "Mã khách",
      also: "Mã khách hàng|Mã KH",
    },
    {
      key: "name",
      label: "Tên khách hàng",
      also: "Tên|Tên khách|Tên công ty|Khách hàng|Doanh nghiệp",
      need: true,
      sample: "Công ty Mẫu An Bình",
    },
    phone,
    email,
    {
      key: "taxId",
      label: "Mã số thuế",
      also: "MST|Tax code",
      sample: "0100000001",
    },
    {
      key: "group",
      label: "Nhóm khách",
      also: "Loại khách hàng|Phân nhóm|Nhóm",
      of: buyers,
      sample: "Đại lý",
    },
    city,
    {
      key: "address",
      label: "Địa chỉ",
      also: "Địa chỉ hóa đơn|Địa chỉ (Hóa đơn)",
    },
    source,
    rep,
    {
      key: "contact",
      label: "Người liên hệ",
      also: "Liên hệ|Tên liên hệ|Người đại diện",
    },
    { key: "shipping", label: "Địa chỉ giao hàng", full: true },
    { key: "phone2", label: "Điện thoại khác", full: true },
    { key: "zalo", label: "Zalo", full: true },
    { key: "website", label: "Website", full: true },
    { key: "shortName", label: "Tên viết tắt", full: true },
    { key: "legal", label: "Loại hình", of: legalForms, full: true },
    {
      key: "industry",
      label: "Ngành nghề",
      also: "Lĩnh vực",
      pick: "industry",
      full: true,
    },
    { key: "scale", label: "Quy mô doanh thu", pick: "scale", full: true },
    {
      key: "terms",
      label: "Điều khoản thanh toán",
      pick: "terms",
      full: true,
    },
    { key: "credit", label: "Hạn mức nợ (đ)", type: "number", full: true },
    { key: "days", label: "Số ngày nợ", type: "number", full: true },
    {
      key: "external",
      label: "Mã hệ thống cũ",
      also: "Mã cũ|Mã AMIS|Mã MISA",
      full: true,
    },
    note,
  ],
  lead: [
    {
      key: "name",
      label: "Tên",
      also: "Họ và tên|Họ tên|Tên khách|Khách hàng",
      need: true,
      sample: "Khách Mẫu",
    },
    phone,
    email,
    { key: "zalo", label: "Zalo" },
    { key: "org", label: "Tổ chức", also: "Công ty" },
    { key: "position", label: "Chức danh", pick: "title", full: true },
    source,
    city,
    rep,
    { key: "external", label: "Mã bên ngoài", full: true },
    { ...note, label: "Nhu cầu", also: "Ghi chú|Mô tả|Nội dung" },
  ],
  contact: [
    client,
    {
      key: "name",
      label: "Người liên hệ",
      also: "Họ và tên|Họ tên|Tên|Tên liên hệ",
      need: true,
      sample: "Nguyễn Mẫu",
    },
    phone,
    email,
    { key: "zalo", label: "Zalo" },
    {
      key: "job",
      label: "Vai trò",
      also: "Vai trò quyết định|Chức danh",
      pick: "job",
    },
    { key: "org", label: "Bộ phận", also: "Phòng ban", full: true },
    { key: "phone2", label: "Điện thoại khác", full: true },
    { key: "channel", label: "Kênh ưu tiên", pick: "channel", full: true },
    {
      key: "birthday",
      label: "Sinh nhật (ngày/tháng)",
      also: "Sinh nhật",
      full: true,
    },
    note,
  ],
  product: [
    {
      key: "id",
      label: "Mã hàng",
      also: "Mã hàng hóa|SKU|Mã",
      need: true,
      sample: "PK-0001",
    },
    {
      key: "name",
      label: "Tên hàng",
      also: "Tên hàng hóa|Tên sản phẩm|Tên",
      need: true,
      sample: "Tay nắm mẫu",
    },
    {
      key: "parent",
      label: "Loại hàng",
      also: "Loại hàng hóa|Nhóm hàng|Loại",
      need: true,
      sample: "Phụ kiện",
    },
    {
      key: "unit",
      label: "Đơn vị tính",
      also: "ĐVT|Đơn vị|Đơn vị tính chính",
      need: true,
      pick: "unit",
      sample: "bộ",
    },
    {
      key: "price",
      label: "Giá bán",
      also: "Đơn giá|Đơn giá bán|Giá|Niêm yết",
      type: "number",
      need: true,
      sample: "1200000",
    },
    {
      key: "tax",
      label: "Thuế (%)",
      also: "VAT|Thuế GTGT|Thuế suất",
      type: "number",
      sample: "8",
    },
    { key: "brand", label: "Thương hiệu", also: "Hãng", pick: "brand" },
    { key: "color", label: "Màu", also: "Màu nhôm|Màu sắc", pick: "color" },
    { key: "spec", label: "Quy cách" },
    { key: "origin", label: "Xuất xứ", also: "Nguồn gốc", pick: "origin" },
    { key: "dealer", label: "Giá đại lý", type: "number", full: true },
    { key: "builder", label: "Giá nhà thầu", type: "number", full: true },
    { key: "project", label: "Giá dự án", type: "number", full: true },
    {
      key: "minStock",
      label: "Tồn tối thiểu",
      also: "Số lượng tồn tối thiểu",
      type: "number",
      full: true,
    },
    {
      key: "warranty",
      label: "Bảo hành (tháng)",
      also: "Bảo hành",
      type: "number",
      full: true,
    },
    { key: "keywords", label: "Từ khóa", full: true },
    { key: "description", label: "Mô tả", also: "Diễn giải", full: true },
  ],
  deal: [
    client,
    {
      key: "name",
      label: "Tên cơ hội",
      also: "Cơ hội|Tên",
      need: true,
      sample: "Cửa trượt tầng 2",
    },
    {
      key: "amount",
      label: "Giá trị dự kiến",
      also: "Số tiền|Giá trị|Doanh số kỳ vọng",
      type: "number",
    },
    {
      key: "due",
      label: "Ngày dự kiến chốt",
      also: "Ngày kỳ vọng/kết thúc",
      type: "date",
      sample: "31/01/2027",
    },
    source,
    { key: "rival", label: "Đối thủ", full: true },
    rep,
    { ...note, label: "Nhu cầu", also: "Ghi chú|Mô tả" },
  ],
  quote: lines,
  order: [
    ...lines,
    { key: "warehouse", label: "Kho", of: stockRooms, sample: "Hà Nội" },
    { key: "address", label: "Địa chỉ giao", full: true },
    { key: "receiver", label: "Người nhận", full: true },
  ],
  stock: [
    {
      key: "sku",
      label: "Mã hàng",
      also: "SKU|Mã",
      need: true,
      sample: "SP-04",
    },
    {
      key: "warehouse",
      label: "Kho",
      need: true,
      of: stockRooms,
      sample: "Hà Nội",
    },
    {
      key: "qty",
      label: "Tồn thực đếm được",
      also: "Tồn|Số lượng|SL|Tồn kho",
      type: "number",
      need: true,
      sample: "500",
    },
    note,
  ],
};
type Settings = Row | undefined;
// Consent is what a customer said, never something a file can claim.
const typedOnly = ["agreed", "main", "lines"];
// The columns above, then whatever else the form asks for and the fields added
// in Settings. A hidden field leaves the file too; a required one is marked.
export function columnsOf(kind: ImportKind, settings: Settings): Column[] {
  if (kind === "stock") return columns.stock;
  const form: FormKind = kind,
    view = viewOf(settings, form),
    paper = kind === "quote" || kind === "order",
    own = columns[kind].filter((c) => c.need || !view.hide.includes(c.key)),
    known = new Set(columns[kind].map((c) => c.key)),
    labels = new Set(columns[kind].map((c) => wordKey(c.label)));
  const more = formGroups[form]
    .flatMap((g) => g.fields)
    .filter(
      (f) =>
        !f.slot &&
        !known.has(f.key) &&
        !labels.has(wordKey(f.label)) &&
        !typedOnly.includes(f.key) &&
        !view.hide.includes(f.key),
    )
    .map((f): Column => ({
      key: f.key,
      label: f.label,
      type:
        f.type === "number" || f.type === "money"
          ? "number"
          : f.type === "date" || f.type === "check"
            ? f.type
            : undefined,
      max: f.max,
      pick: f.list,
      of: f.of,
      full: true,
      paper,
    }));
  const extras = extrasOf(settings, form).map((x): Column => ({
    key: extraKey(x.key),
    label: x.name,
    type:
      x.type === "text" || x.type === "choice"
        ? undefined
        : (x.type as "number"),
    of: x.type === "choice" ? x.options : undefined,
    asked: !!x.need && x.type !== "check",
    paper,
  }));
  return [
    ...[...own, ...more].map((c) =>
      view.need.includes(c.key) && !c.need
        ? { ...c, asked: true, full: false }
        : c,
    ),
    ...extras,
  ];
}
export function template(kind: ImportKind, full: boolean, all = columns[kind]) {
  const cols = all.filter((c) => full || !c.full);
  return [
    {
      name: importKinds[kind],
      rows: [
        cols.map((c) => c.label + (c.need || c.asked ? " *" : "")),
        cols.map((c) => c.sample ?? ""),
      ],
    },
    {
      name: "Hướng dẫn",
      rows: [
        ["Cột", "Bắt buộc", "Cách ghi"],
        ...cols.map((c) => [
          c.label,
          c.need ? "Có" : c.asked ? "Có, khi thêm mới" : "",
          c.of
            ? "Một trong: " + c.of.join(", ")
            : c.pick
              ? "Theo danh mục " + listNames[c.pick]
              : c.type === "number"
                ? "Chỉ ghi số"
                : c.type === "date"
                  ? "Ngày dạng 24/12/2026"
                  : c.type === "check"
                    ? "Ghi Có hoặc Không"
                    : c.paper
                      ? "Chỉ cần ở dòng đầu của phiếu"
                      : "",
        ]),
        ["Xóa dòng ví dụ trước khi nhập", "", ""],
      ],
    },
  ];
}
const heading = (v: string) =>
  wordKey(v)
    .replace(/[^a-z0-9%]+/g, " ")
    .trim();
export function guess(kind: ImportKind, head: string[], cols = columns[kind]) {
  const left = head.map(heading),
    map: Record<string, number> = {};
  // Exact names first, so "Tên" never takes the column "Tên hàng" belongs to.
  for (const round of [0, 1])
    for (const c of cols) {
      if (map[c.key] !== undefined) continue;
      const wanted = round ? (c.also?.split("|") ?? []) : [c.label];
      const at = left.findIndex(
        (h) => h && wanted.some((w) => heading(w) === h),
      );
      if (at >= 0) {
        map[c.key] = at;
        left[at] = "";
      }
    }
  return map;
}
export function numberOf(v: string) {
  const s = v.replace(/[\s₫đ%]|vnd/gi, "");
  if (!s) return undefined;
  // 1.200.000 and 1,200,000 are thousands; 2,5 and 2.5 are decimals.
  const n = /^-?\d{1,3}([.,]\d{3})+$/.test(s)
    ? s.replace(/[.,]/g, "")
    : /^-?\d{1,3}(\.\d{3})+,\d+$/.test(s)
      ? s.replaceAll(".", "").replace(",", ".")
      : /^-?\d{1,3}(,\d{3})+\.\d+$/.test(s)
        ? s.replaceAll(",", "")
        : s.replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(n) ? Number(n) : NaN;
}
export function dateOf(v: string) {
  const a = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v),
    b = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v),
    [y, m, d] = a ? [a[1], a[2], a[3]] : b ? [b[3], b[2], b[1]] : ["", "", ""];
  if (!y) return undefined;
  const t = new Date(Date.UTC(+y, +m - 1, +d));
  return t.getUTCMonth() === +m - 1 && t.getUTCDate() === +d
    ? t.toISOString().slice(0, 10)
    : undefined;
}

export type ImportOptions = {
  mode: "add" | "update" | "both";
  match: "id" | "taxId" | "phone";
  clear: boolean;
  loose: boolean;
  rep: string;
  // Given to every new record whose own cell is empty.
  source?: string;
  tags?: string[];
  // Why the stock is being adjusted, for rows without a note of their own.
  reason?: string;
};
export type PlanItem = {
  // Position of each source row this item came from.
  at: number[];
  status: "new" | "update" | "same" | "dup" | "error";
  reason: string;
  title: string;
  changes: string[];
  command?: Command;
};
type Entry = Record<string, string>;
// Rows as a spreadsheet numbers them: the heading is row 1.
export const fileRow = (i: number) => i + 2;
const matching: Partial<Record<ImportKind, true>> = {
  customer: true,
  lead: true,
  contact: true,
  product: true,
};
export const canUpdate = (kind: ImportKind) => !!matching[kind];

export function plan({
  db,
  role,
  kind,
  rows,
  map,
  options: o,
  today,
}: {
  db: DB;
  role: Role;
  kind: ImportKind;
  rows: string[][];
  map: Record<string, number>;
  options: ImportOptions;
  today: string;
}): PlanItem[] {
  const cols = columnsOf(kind, db.settings),
    lists = db.settings?.lists,
    label = Object.fromEntries(cols.map((c) => [c.key, c.label]));
  const missing = cols.filter((c) => c.need && map[c.key] === undefined);
  ensure(
    !missing.length,
    "Chưa ghép cột bắt buộc: " + missing.map((c) => c.label).join(", ") + ".",
  );
  ensure(
    role !== "dealer" && (role !== "sale" || !leaderOnly.includes(kind)),
    "Bạn chưa có quyền nhập loại dữ liệu này.",
  );
  const clients = list(db, "customer").filter((c) => c.active),
    byId = new Map(clients.map((c) => [c.id.toUpperCase(), c])),
    byName = new Map<string, Row | null>();
  // A name shared by two customers cannot say which one is meant.
  for (const c of clients)
    byName.set(wordKey(c.name), byName.has(wordKey(c.name)) ? null : c);
  const categories = list(db, "category").filter((c) => c.active);
  const pool =
    kind === "stock" || kind === "quote" || kind === "order"
      ? []
      : list(db, kind === "lead" ? "lead" : kind);
  const phones = new Map(
      [...pool].reverse().map((r) => [phoneKey(r.phone), r]),
    ),
    taxes = new Map([...pool].reverse().map((r) => [r.taxId ?? "", r])),
    names = new Map([...pool].reverse().map((r) => [wordKey(r.name), r])),
    ids = new Map(pool.map((r) => [r.id.toUpperCase(), r]));
  const seen = new Map<string, number>();
  let next = 0;
  const stock = inventory(kind === "stock" ? db : {});
  const serial = (k: Row["kind"]) => {
    const code = nextCode(db, k),
      cut = code.lastIndexOf("-") + 1;
    return idFor(
      code.slice(0, cut),
      Number(code.slice(cut)) + next++,
      code.length - cut,
    );
  };
  function parse(row: string[]) {
    const e: Entry = {},
      wrong: string[] = [];
    for (const c of cols) {
      const at = map[c.key];
      if (at === undefined) continue;
      let v = (row[at] ?? "").trim();
      if (!v) {
        if (c.need) wrong.push("Thiếu " + c.label.toLowerCase());
        e[c.key] = "";
        continue;
      }
      const allowed =
        c.of ?? (c.pick ? listOf(lists, c.pick).map((x) => x.name) : undefined);
      if (allowed) {
        const known = allowed.find((x) => sameWord(x, v));
        if (known) v = known;
        else if (c.of || !o.loose)
          wrong.push(c.label + ' "' + v + '" không có trong danh mục');
      }
      if (c.type === "number") {
        const n = numberOf(v);
        if (n === undefined || !Number.isFinite(n) || n < 0)
          wrong.push(c.label + ' "' + v + '" không phải số');
        else if (c.max !== undefined && n > c.max)
          wrong.push(c.label + " tối đa " + c.max.toLocaleString("vi-VN"));
        else v = String(n);
      }
      if (c.type === "date") {
        const d = dateOf(v);
        if (d) v = d;
        else wrong.push(c.label + ' "' + v + '" không phải ngày');
      }
      if (c.type === "check") {
        const word = wordKey(v);
        if (["1", "x", "co", "true", "yes"].includes(word)) v = "1";
        else if (["0", "khong", "false", "no"].includes(word)) v = "0";
        else wrong.push(c.label + ' "' + v + '" cần ghi Có hoặc Không');
      }
      e[c.key] = v;
    }
    return { e, wrong };
  }
  const own = extrasOf(db.settings, kind);
  // Values as the record keeps them, own fields gathered under one roof.
  const typed = (e: Entry, only = cols) => {
    const data: Record<string, unknown> = {},
      extra: NonNullable<Row["extra"]> = {};
    for (const c of only) {
      const v = e[c.key];
      if (v === undefined || (!v && !o.clear)) continue;
      const x = own.find((y) => extraKey(y.key) === c.key);
      if (x) extra[x.key] = readExtra({ ...x, need: false }, v).value ?? "";
      else
        data[c.key] =
          c.type === "number"
            ? v
              ? Number(v)
              : undefined
            : c.type === "check"
              ? v === "1"
              : c.type === "date"
                ? v || undefined
                : v;
    }
    if (Object.keys(extra).length) data.extra = extra;
    return data as Partial<Row>;
  };
  const lacking = (e: Entry) =>
    cols
      .filter((c) => c.asked && !e[c.key])
      .map((c) => "Thiếu " + c.label.toLowerCase())
      .join(", ");
  const items: PlanItem[] = [];
  const add = (
    at: number[],
    status: PlanItem["status"],
    title: string,
    reason = "",
    command?: Command,
    changes: string[] = [],
  ) => items.push({ at, status, title, reason, command, changes });
  const findClient = (v: string) => {
    const c = byId.get(v.toUpperCase()) ?? byName.get(wordKey(v));
    ensure(
      c !== null,
      'Có nhiều khách tên "' + v + '", hãy ghi mã khách trong cột này',
    );
    ensure(c, 'Không thấy khách "' + v + '"');
    return c;
  };

  if (kind === "quote" || kind === "order") {
    const groups = new Map<
      string,
      { at: number[]; rows: Entry[]; bad: string[] }
    >();
    rows.forEach((row, i) => {
      const { e, wrong } = parse(row),
        key = e.doc || "?" + i,
        g = groups.get(key) ?? { at: [], rows: [], bad: [] };
      g.at.push(i);
      g.rows.push(e);
      if (wrong.length)
        g.bad.push("Dòng " + fileRow(i) + ": " + wrong.join(", "));
      groups.set(key, g);
    });
    for (const [doc, g] of groups) {
      const title = "Phiếu " + doc;
      try {
        ensure(!g.bad.length, g.bad.join(". "));
        const head = g.rows[0],
          c = findClient(head.customer);
        ensure(!lacking(head), lacking(head));
        ensure(
          g.rows.every((e) => findClient(e.customer).id === c.id),
          "Một phiếu chỉ có một khách",
        );
        const drawn: Line[] = g.rows.map((e) => {
          const p = db[e.sku.toUpperCase()];
          ensure(
            p?.kind === "product" && p.active && tariff(p, today),
            "Mã " + e.sku + " không có, đã ngừng bán hoặc chưa có giá",
          );
          const w = p.unit === "m²" ? Number(e.width || 0) : 0,
            h = p.unit === "m²" ? Number(e.height || 0) : 0;
          ensure(
            p.unit !== "m²" || (w > 0 && h > 0),
            "Mã " + p.id + " cần rộng và cao (mm)",
          );
          return {
            ...makeLine(p, Number(e.qty), today, w, h),
            discount: Number(e.discount || 0),
          };
        });
        add(
          g.at,
          "new",
          title + " · " + c.name,
          "",
          {
            action: "save",
            id: serial(kind),
            data: {
              kind,
              name: c.name,
              customer: c.id,
              // Prices always come from the policy, never from the file.
              lines: reprice(db, drawn, c.id, today),
              discount: 0,
              note: head.note ?? "",
              ...(kind === "quote"
                ? { until: plus(today, docsOf(db.settings).quoteDays) }
                : {
                    warehouse: head.warehouse || stockRooms[0],
                    address: head.address || c.shipping || c.address || "",
                    receiver: head.receiver || c.contact || "",
                    due: plus(today, 14),
                  }),
              ...typed(
                head,
                cols.filter((x) => x.paper && head[x.key]),
              ),
            },
          },
          [g.rows.length + " dòng hàng"],
        );
      } catch (err) {
        add(g.at, "error", title, (err as Error).message);
      }
    }
  } else
    rows.forEach((row, i) => {
      const { e, wrong } = parse(row);
      const title = e.name || e.sku || e.customer || "Dòng " + fileRow(i);
      try {
        ensure(!wrong.length, wrong.join(", "));
        if (kind === "stock") {
          const p = db[e.sku.toUpperCase()];
          ensure(
            p?.kind === "product" && p.nature === "Hàng hóa",
            "Không thấy mã hàng " + e.sku,
          );
          const key = p.id + "|" + e.warehouse;
          if (seen.has(key)) {
            add([i], "dup", title, "Trùng dòng " + fileRow(seen.get(key)!));
            return;
          }
          seen.set(key, i);
          const actual = stock(p.id, e.warehouse).actual,
            delta = Number(e.qty) - actual,
            line = [e.warehouse + ": " + actual + " → " + e.qty];
          if (!delta)
            add([i], "same", p.id + " · " + p.name, "", undefined, line);
          else
            add(
              [i],
              "update",
              p.id + " · " + p.name,
              "",
              {
                action: "save",
                id: serial("movement"),
                data: {
                  kind: "movement",
                  name: "Điều chỉnh",
                  sku: p.id,
                  warehouse: e.warehouse,
                  qty: delta,
                  note: e.note || o.reason || "Nhập tồn đếm từ tệp",
                },
              },
              line,
            );
          return;
        }
        const data: Partial<Row> = {
          kind,
          ...typed(
            e,
            cols.filter(
              (c) =>
                ![
                  "id",
                  "customer",
                  "parent",
                  "price",
                  "dealer",
                  "builder",
                  "project",
                ].includes(c.key),
            ),
          ),
        };
        if (kind === "customer" || kind === "lead" || kind === "contact") {
          const ok = parseCustomer({
            name: e.name,
            phone: e.phone,
            email: e.email,
          });
          ensure(
            ok.success,
            ok.error?.issues[0]?.message ?? "Kiểm tra dòng này",
          );
        }
        // What makes two rows of the file the same person or product.
        const owner =
          kind === "contact" || kind === "deal"
            ? findClient(e.customer)
            : undefined;
        // A row that names its record is only ever that record.
        const marks = e.id
          ? ["id:" + e.id.toUpperCase()]
          : [
              phoneKey(e.phone) &&
                (owner?.id ?? "") + "phone:" + phoneKey(e.phone),
              e.taxId && "tax:" + e.taxId,
              (kind === "customer" || kind === "deal") &&
                (owner?.id ?? "") + "name:" + wordKey(e.name),
            ].filter((k): k is string => !!k);
        const twin = marks.find((k) => seen.has(k));
        if (twin) {
          add([i], "dup", title, "Trùng dòng " + fileRow(seen.get(twin)!));
          return;
        }
        marks.forEach((k) => seen.set(k, i));
        let old: Row | undefined;
        if (kind === "product") {
          ensure(/^[\p{L}\d_-]{1,60}$/u.test(e.id), "Mã hàng không hợp lệ");
          old = ids.get(e.id.toUpperCase());
        } else if (kind === "contact")
          old = pool.find(
            (r) =>
              r.customer === owner!.id &&
              ((phoneKey(e.phone) && phoneKey(r.phone) === phoneKey(e.phone)) ||
                sameWord(r.name, e.name)),
          );
        else if (kind === "deal")
          old = pool.find(
            (r) => r.customer === owner!.id && sameWord(r.name, e.name),
          );
        else {
          const found = {
            id: e.id ? ids.get(e.id.toUpperCase()) : undefined,
            taxId: e.taxId ? taxes.get(e.taxId) : undefined,
            phone: phoneKey(e.phone)
              ? phones.get(phoneKey(e.phone))
              : undefined,
          };
          if (e.id)
            ensure(
              found.id,
              "Không thấy mã " + e.id + ". Để trống mã khi thêm mới",
            );
          old = found.id ?? found[o.match] ?? undefined;
          // A likely match under another key stops the row instead of doubling it.
          if (!old) {
            const other =
              found.taxId ??
              found.phone ??
              (kind === "customer" ? names.get(wordKey(e.name)) : undefined);
            if (other) {
              add(
                [i],
                "error",
                title,
                "Có thể trùng " + other.id + " · " + other.name,
              );
              return;
            }
          }
        }
        if (old && (o.mode === "add" || !matching[kind])) {
          add([i], "same", title, "Đã có " + old.id + ", bỏ qua");
          return;
        }
        if (!old && o.mode === "update") {
          add([i], "error", title, "Chưa có hồ sơ để cập nhật");
          return;
        }
        if (old) ensure(old.active, old.id + " đã ngừng theo dõi");
        else {
          ensure(!lacking(e), lacking(e));
          if (o.source && cols.some((c) => c.key === "source"))
            data.source ||= o.source;
          if (o.tags?.length && kind === "customer") data.tags = o.tags;
        }
        if (kind === "product") {
          const parent = categories.find(
            (c) => c.id === e.parent || sameWord(c.name, e.parent),
          );
          ensure(parent, 'Không thấy loại hàng "' + e.parent + '"');
          const price = Number(e.price);
          ensure(
            Number.isSafeInteger(price) && price > 0,
            "Giá bán phải lớn hơn 0",
          );
          const now = old && tariff(old, today);
          const other = Object.fromEntries(
            ["dealer", "builder", "project"].flatMap((k) =>
              e[k]
                ? [[k, Number(e[k])]]
                : now?.[k as "dealer"] !== undefined
                  ? [[k, now[k as "dealer"]]]
                  : [],
            ),
          );
          Object.assign(data, {
            parent: parent.id,
            nature: old?.nature ?? "Hàng hóa",
            tax: e.tax ? Number(e.tax) : (old?.tax ?? 8),
          });
          if (
            !now ||
            now.price !== price ||
            ["dealer", "builder", "project"].some((k) => e[k])
          )
            data.prices = [
              ...(old?.prices ?? []).filter((x) => x.from !== today),
              { from: today, price, ...other },
            ];
        }
        if (owner) data.customer = owner.id;
        if (kind === "deal" && !old) data.lines = [];
        if (!old && kind !== "product" && kind !== "contact")
          data.rep =
            role === "sale"
              ? reps[0]
              : e.rep ||
                o.rep ||
                // Left empty, the sharing rule from Settings picks someone.
                (kind === "lead" && db.settings?.intake?.manual ? "" : reps[0]);
        else if (role === "sale") delete data.rep;
        if (old) {
          // The same number written another way is not a change.
          for (const k of ["phone", "phone2", "zalo"] as const)
            if (data[k] && phoneKey(data[k]) === phoneKey(old[k]))
              data[k] = old[k];
          const changes = Object.entries(data).flatMap(([k, v]) => {
            const was = Reflect.get(old, k) as unknown;
            if (k === "extra")
              return own.flatMap((x) => {
                const now = (v as NonNullable<Row["extra"]>)[x.key],
                  had = old.extra?.[x.key];
                return now !== undefined && (had ?? "") !== now
                  ? [
                      x.name +
                        ": " +
                        (extraText(x, old.extra) || "trống") +
                        " → " +
                        (extraText(x, { [x.key]: now }) || "trống"),
                    ]
                  : [];
              });
            return k !== "kind" &&
              JSON.stringify(was ?? "") !== JSON.stringify(v ?? "")
              ? [
                  k === "prices"
                    ? "Giá: " +
                      (tariff(old, today)?.price ?? 0).toLocaleString("vi-VN") +
                      " → " +
                      Number(e.price).toLocaleString("vi-VN")
                    : (label[k] ?? k) +
                      ": " +
                      (k === "parent"
                        ? db[String(was)]?.name
                        : was || "trống") +
                      " → " +
                      (k === "parent" ? db[String(v)]?.name : v || "trống"),
                ]
              : [];
          });
          if (!changes.length) add([i], "same", title, "Không có gì mới");
          else
            add(
              [i],
              "update",
              old.id + " · " + old.name,
              "",
              { action: "save", id: old.id, data: { ...data, kind: old.kind } },
              changes,
            );
          return;
        }
        add([i], "new", title, "", {
          action: "save",
          id:
            kind === "product"
              ? e.id.toUpperCase()
              : serial(kind === "lead" ? "lead" : kind),
          data,
        });
      } catch (err) {
        add([i], "error", title, (err as Error).message);
      }
    });
  return items;
}

// Runs every command the way saving would, so a row the rules refuse is named
// before anything is written. A few at a time, so the screen can breathe.
export function* rehearsing(
  base: DB,
  delta: Changes,
  role: Role,
  items: PlanItem[],
  now: string,
  size = 100,
): Generator<number, { items: PlanItem[]; next: Changes }> {
  const batch = startImportCheck(base, delta, role, now);
  const checked: PlanItem[] = [];
  for (const item of items) {
    if (checked.length && checked.length % size === 0) yield checked.length;
    if (!item.command) {
      checked.push(item);
      continue;
    }
    try {
      batch.apply(item.command);
      checked.push(item);
    } catch (e) {
      checked.push({
        ...item,
        status: "error",
        command: undefined,
        reason:
          e instanceof Error && e.name !== "ZodError"
            ? e.message
            : "Dữ liệu dòng này không hợp lệ",
      });
    }
  }
  return { items: checked, next: batch.finish() };
}
export function rehearse(...args: Parameters<typeof rehearsing>) {
  const work = rehearsing(...args);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value.items;
  }
}
// Words the rows bring that no list has yet, as the lists would read with them.
export function newWords(
  kind: ImportKind,
  items: PlanItem[],
  settings: Settings,
): Lists | undefined {
  const found: Lists = {};
  for (const c of columnsOf(kind, settings)) {
    if (!c.pick) continue;
    for (const { command } of items) {
      const v: unknown = Reflect.get(command?.data ?? {}, c.key);
      if (typeof v !== "string" || !v) continue;
      const now = found[c.pick] ?? listOf(settings?.lists, c.pick);
      if (!now.some((x) => sameWord(x.name, v)))
        found[c.pick] = [...now, { name: v }];
    }
  }
  return Object.keys(found).length
    ? { ...settings?.lists, ...found }
    : undefined;
}
export const tally = (items: PlanItem[]) =>
  Object.fromEntries(
    (["new", "update", "same", "dup", "error"] as const).map((s) => [
      s,
      items.filter((x) => x.status === s).reduce((n, x) => n + x.at.length, 0),
    ]),
  ) as Record<PlanItem["status"], number>;
export function recordRun(
  id: string,
  kind: ImportKind,
  file: string,
  items: PlanItem[],
  role: Exclude<Role, "dealer">,
  now: string,
): Command {
  const ids = (s: PlanItem["status"]) =>
    items.filter((x) => x.status === s && x.command).map((x) => x.command!.id);
  return {
    action: "import",
    id: "settings",
    // The log entry carries this id; taking the run back looks for it.
    reason: id,
    data: {
      imports: [
        {
          id,
          at: now,
          by: role,
          what: kind,
          file: file.slice(0, 160),
          created: ids(kind === "stock" ? "update" : "new"),
          updated: kind === "stock" ? [] : ids("update"),
          failed: tally(items).error + tally(items).dup,
        },
      ],
    },
  };
}
