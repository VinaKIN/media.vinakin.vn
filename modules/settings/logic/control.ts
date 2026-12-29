import { specs } from "./directory";
import { gridDensities } from "./grid-density";
import { territoryBook } from "./territories";
import { network } from "./network";
import { registry } from "./registry";
import { z } from "zod";

export const actors = {
  director: "Giám đốc",
  manager: "Quản lý kinh doanh",
  sale: "Sale",
  finance: "Kế toán",
  warehouse: "Kho",
  admin: "Quản trị hệ thống",
  hr: "Nhân sự",
  purchasing: "Mua hàng",
  technical: "Kỹ thuật",
  marketing: "Marketing",
} as const;
export type Actor = keyof typeof actors;
export const rules = {
  credit: {
    label: "Vượt hạn mức (%)",
    owner: "finance",
    min: 1,
    max: 100,
    initial: 15,
    scope: "Công nợ",
  },
  days: {
    label: "Quá hạn (ngày)",
    owner: "finance",
    min: 1,
    max: 365,
    initial: 45,
    scope: "Công nợ",
  },
  kerf: {
    label: "Hao hụt mỗi nhát (mm)",
    owner: "warehouse",
    min: 1,
    max: 12,
    initial: 4,
    scope: "Kho",
  },
  deal: {
    label: "Ưu đãi dòng A (%)",
    owner: "manager",
    min: 0,
    max: 30,
    initial: 6,
    scope: "Báo giá",
  },
  team: {
    label: "Quản lý xuất dữ liệu đội",
    owner: "admin",
    min: 0,
    max: 1,
    initial: 1,
    scope: "Quyền",
  },
  bank: {
    label: "Tài khoản nhận tiền",
    owner: "finance",
    min: 0,
    max: 3,
    initial: 0,
    scope: "Mẫu in",
  },
} as const;
export type Rule = keyof typeof rules;
export const keys = Object.keys(rules) as Rule[];
export const display = (k: Rule, n: number) =>
  k === "team"
    ? n
      ? "Cho phép"
      : "Chặn"
    : k === "bank"
      ? n
        ? "Tài khoản mẫu " + String.fromCharCode(64 + n)
        : "Chưa khai báo"
      : String(n);
const actor = z.enum(actorsToKeys());
function actorsToKeys() {
  return Object.keys(actors) as [Actor, ...Actor[]];
}
const policy = z
  .object({
    credit: z.number(),
    days: z.number(),
    kerf: z.number(),
    deal: z.number(),
    team: z.number(),
    bank: z.number(),
  })
  .refine((p) => keys.every((k) => valid(k, p[k])));
export type Policy = z.infer<typeof policy>;
export function valid(k: Rule, n: number) {
  return Number.isInteger(n) && n >= rules[k].min && n <= rules[k].max;
}
export const defaults = Object.fromEntries(
  keys.map((k) => [k, rules[k].initial]),
) as Policy;
const ticket = z.object({
  id: z.number().int().positive(),
  key: z.enum(keys as [Rule, ...Rule[]]),
  from: z.number(),
  to: z.number(),
  version: z.number(),
  actor,
  reason: z.string().trim().min(3).max(140),
  at: z.string(),
  status: z.enum(["Chờ duyệt", "Đã duyệt", "Từ chối", "Hết hiệu lực"]),
  decided: z.string().optional(),
  note: z.string().optional(),
  companyVersion: z.number(),
  // Lưu bộ so sánh lúc trình. Phiếu cũ vẫn đọc được và được đánh dấu khi dựng lại.
  comparison: z
    .array(
      z.strictObject({
        name: z.string().max(200),
        old: z.string().max(200),
        value: z.string().max(200),
      }),
    )
    .max(32)
    .optional(),
});
export type Ticket = z.infer<typeof ticket>;
const entry = z.object({
  code: z.string().max(40),
  name: z.string().max(120),
  unit: z.string().max(20),
});
export type Entry = z.infer<typeof entry>;
export const ledger = z.object({
  network: network.optional(),
  gridDensities:gridDensities.optional(),
  registry: registry.optional(),
  stockSpecs: specs.optional(),
  territories: territoryBook.optional(),
  format: z.literal(1),
  version: z.number().int().positive(),
  config: policy,
  requests: z.array(ticket),
  received: z.record(z.string(), z.number()),
  catalog: z.array(entry).max(5000),
  trash: z.array(entry).max(5000),
  journal: z.array(
    z.object({ by: actor, at: z.string(), text: z.string().max(300) }),
  ),
});
export type Book = z.infer<typeof ledger>;
export function initialBook(): Book {
  return {
    format: 1,
    version: 1,
    config: { ...defaults },
    requests: [],
    received: { "Báo giá": 1, Kho: 1, Quyền: 1, "Mẫu in": 1, "Công nợ": 1 },
    catalog: [
      { code: "AL-A", name: "Nhôm hệ A · Xám", unit: "Cây" },
      { code: "GL-B", name: "Kính hệ B", unit: "m²" },
    ],
    trash: [],
    journal: [],
  };
}
export function route(p: Policy, excess: number, overdue: number) {
  if (!Number.isFinite(excess) || !Number.isFinite(overdue) || overdue < 0)
    return "Thiếu dữ liệu";
  return excess > p.credit || overdue > p.days
    ? "Giám đốc"
    : excess > 0 || overdue > 0
      ? "Quản lý kinh doanh"
      : "Kiểm tra thường";
}
export function access(
  who: Actor,
  team: boolean,
  action: string,
  within: boolean,
  member: boolean,
) {
  if (who === "director") return "Cho phép · Phạm vi công ty";
  if (!member || !within) return "Chặn · Ngoài phạm vi";
  if (action === "Duyệt" || action === "Giá vốn")
    return "Chặn · Cần quyền riêng";
  if (who === "manager" && (action === "Xem" || team))
    return "Cho phép · Đội phụ trách";
  if (who === "sale" && action === "Xem") return "Cho phép · Hồ sơ cá nhân";
  return "Chặn · Vai trò đang dùng";
}
export function price(p: Policy, brand: string, base: number, tier: number) {
  const offer = brand === "A" ? p.deal : 0;
  const best = Math.max(tier, offer);
  return {
    offer,
    best,
    source: tier >= offer ? "Hạng khách" : "Chương trình",
    amount: Math.round((base * (100 - best)) / 100),
  };
}
export const bars = [
  { code: "HN-01", place: "Hà Nội", length: 3000, lot: "LO-A", days: 2 },
  { code: "HN-02", place: "Hà Nội", length: 3000, lot: "LO-A", days: 2 },
  { code: "SG-01", place: "TP.HCM", length: 6000, lot: "LO-B", days: 3 },
  { code: "SG-02", place: "TP.HCM", length: 4200, lot: "LO-B", days: 3 },
];
export function cutting(
  p: Policy,
  length: number,
  held: boolean,
  freight: boolean,
) {
  return bars.map((b) => {
    const loss = b.length === length ? 0 : p.kerf,
      left = b.length - length - loss;
    const status =
      !Number.isInteger(length) || length < 1
        ? "Chưa đủ dữ liệu"
        : held && b.code === "SG-01"
          ? "Đã giữ"
          : left < 0
            ? "Thiếu đoạn liền"
            : !freight
              ? "Chờ xác nhận vận chuyển"
              : "Đủ điều kiện";
    return { ...b, loss, left, status, ok: status === "Đủ điều kiện" };
  });
}
export function scenario(k: Rule, p: Policy) {
  if (k === "team")
    return [
      ["Sale · Xuất trong đội", access("sale", !!p.team, "Xuất", true, true)],
      [
        "Quản lý · Xuất trong đội",
        access("manager", !!p.team, "Xuất", true, true),
      ],
      [
        "Quản lý · Xem đội khác",
        access("manager", !!p.team, "Xem", false, true),
      ],
    ];
  if (k === "kerf")
    return [5800, 5996, 6000].map((n) => {
      const item = cutting(p, n, false, true)[2];
      return [
        n + " mm · SG-01",
        item.ok ? "Dư " + item.left + " mm" : item.status,
      ];
    });
  if (k === "deal")
    return ["A", "B"].map((b) => {
      const tier = b === "A" ? 5 : 3;
      return [
        "Dòng " + b + " · Hạng " + tier + "%",
        price(p, b, 100000, tier).amount.toLocaleString("vi-VN") + " đ",
      ];
    });
  if (k === "bank")
    return [
      ["Chứng từ đã phát hành", "Giữ bản cũ"],
      ["Đề nghị thanh toán mới", display(k, p.bank)],
      ["Bản nháp", "Yêu cầu xem lại"],
    ];
  return [
    [0, 0],
    [16, 0],
    [0, 46],
    [10, 12],
  ].map(([e, d]) => ["Vượt " + e + "% · " + d + " ngày", route(p, e, d)]);
}
export function simulate(book: Book, key: Rule, to: number) {
  if (!valid(key, to) || to === book.config[key] || (key === "bank" && !to))
    throw Error("Hãy nhập giá trị mới trong khoảng cho phép.");
  const before = scenario(key, book.config),
    next = { ...book.config, [key]: to };
  const after = scenario(key, next);
  if (key === "credit" || key === "days") {
    const edge = Math.min(book.config[key], to) + 1;
    const row = (p: Policy) =>
      key === "credit" ? route(p, edge, 0) : route(p, 0, edge);
    const label =
      key === "credit"
        ? "Vượt " + edge + "% · 0 ngày"
        : "Vượt 0% · " + edge + " ngày";
    if (!before.some(([name]) => name === label)) {
      before.push([label, row(book.config)]);
      after.push([label, row(next)]);
    }
  }
  return {
    key,
    to,
    version: book.version,
    rows: before.map(([name, old], i) => ({ name, old, value: after[i][1] })),
  };
}
export function propose(
  book: Book,
  by: Actor,
  trial: ReturnType<typeof simulate>,
  reason: string,
  companyVersion: number,
  at: string,
) {
  const { key, to, version } = trial;
  if (
    rules[key].owner !== by ||
    version !== book.version ||
    JSON.stringify(simulate(book, key, to)) !== JSON.stringify(trial)
  )
    throw Error("Sai người đề nghị hoặc cần chạy thử lại.");
  if (book.requests.some((r) => r.status === "Chờ duyệt" && r.key === key))
    throw Error("Đã có phiếu đang chờ cho quy định này.");
  const row = ticket.parse({
    comparison: trial.rows,
    id: book.requests.length + 1,
    key,
    from: book.config[key],
    to,
    actor: by,
    reason,
    version,
    companyVersion,
    at,
    status: "Chờ duyệt",
  });
  return { ...book, requests: [row, ...book.requests] };
}
export function decide(
  book: Book,
  id: number,
  by: Actor,
  approve: boolean,
  note: string,
  companyVersion: number,
  at: string,
): Book {
  const r = book.requests.find((x) => x.id === id);
  if (
    !r ||
    r.status !== "Chờ duyệt" ||
    by !== "director" ||
    by === r.actor ||
    r.actor !== rules[r.key].owner ||
    !note.trim()
  )
    throw Error("Cần người duyệt độc lập và lý do xử lý.");
  if (
    approve &&
    (r.version !== book.version ||
      r.from !== book.config[r.key] ||
      (r.key === "bank" && r.companyVersion !== companyVersion))
  )
    throw Error("Dữ liệu đã thay đổi. Trả lại phiếu và chạy thử lại.");
  if (approve) {
    const observed = simulate(book, r.key, r.to);
    if (
      r.comparison &&
      JSON.stringify(observed.rows) !== JSON.stringify(r.comparison)
    )
      throw Error("Kết quả đã thay đổi. Trả lại phiếu và chạy thử lại.");
  }
  const version = book.version + Number(approve);
  return ledger.parse({
    ...book,
    version,
    config: approve ? { ...book.config, [r.key]: r.to } : book.config,
    requests: book.requests.map((x) =>
      x.id === id
        ? { ...x, note, decided: at, status: approve ? "Đã duyệt" : "Từ chối" }
        : approve && x.status === "Chờ duyệt"
          ? { ...x, status: "Hết hiệu lực" }
          : x,
    ),
  });
}
export function reconcile(items: Entry[], existing: Entry[]) {
  const key = (s: string) => s.toUpperCase().trim().normalize("NFC");
  const known = new Map(existing.map((x) => [key(x.code), x])),
    counts = new Map<string, number>();
  const names = new Set(existing.map((x) => key(x.name))),
    duplicates = new Set<string>();
  for (const item of items) {
    const name = key(item.name);
    if (names.has(name)) duplicates.add(name);
    names.add(name);
  }
  items.forEach((x) =>
    counts.set(key(x.code), (counts.get(key(x.code)) ?? 0) + 1),
  );
  return items.map((item) => {
    const k = key(item.code),
      old = known.get(k);
    const status =
      !/^[A-Z0-9_-]{1,40}$/.test(k) ||
      !item.name.trim() ||
      !item.unit.trim() ||
      !entry.safeParse(item).success ||
      [item.name, item.unit].some((s) => /^[=+@-]/.test(s.trim()))
        ? "Lỗi dữ liệu"
        : counts.get(k)! > 1
          ? "Trùng trong tệp"
          : old
            ? "Đã có mã"
            : duplicates.has(key(item.name))
              ? "Nghi trùng tên"
              : "Hợp lệ";
    return { item: { ...item, code: k }, old, status };
  });
}
