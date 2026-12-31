import { z } from "zod";
import { reps } from "../../../lib/crm/presentation";
import { list, type DB, type Row } from "../../../lib/crm/sales-model";
import {
  findArea,
  regions,
  sellers,
  type Area,
} from "../../settings/logic/territories";
import { creditStatus } from "../../../lib/crm/sales-links";
import { components, inventory, quantity } from "../../../lib/crm/sales-calc";

export const titles = {
  director: "Giám đốc",
  deputy: "Phó Giám đốc",
  sale: "Sale",
  manager: "QLKD",
  finance: "Kế toán",
  warehouse: "Kho",
  admin: "Quản trị",
  marketing: "Marketing",
} as const;
export type Role = keyof typeof titles;
export const brands = [
  "GERTIO",
  "ROMADIO",
  "CMECH",
  "PONZIO",
  "VinaKIN DOOR",
  "CIVRO",
  "WINBOSS",
] as const;
export const channels = {
  facebook: ["Facebook", "Fanpage, Messenger, bình luận và Lead Ads"],
  zalo: ["Zalo OA", "Hội thoại, biểu mẫu và chăm sóc khách hàng"],
  tiktok: ["TikTok", "Chờ xác minh mẫu sự kiện quảng cáo"],
  web: ["Website", "Biểu mẫu tư vấn, đại lý và báo giá"],
  gertio: ["GERTIO", "Công trình và đăng ký đại lý"],
  romadio: ["ROMADIO", "Đăng ký đại lý và nhu cầu sản phẩm"],
  personal: ["Zalo cá nhân", "Mở hội thoại và ghi nhận kết quả thủ công"],
  ads: ["Google Ads", "Đo nguồn và chiến dịch"],
  mail: ["Email", "Hộp thư và chiến dịch"],
  misa: ["MISA Kế toán", "Đối chiếu chứng từ"],
  api: ["API & WebForms", "Biểu mẫu và nguồn tự quản"],
} as const;
export type Channel = keyof typeof channels;
export const channelKeys = Object.keys(channels).filter((k): k is Channel =>
  Object.hasOwn(channels, k),
);
const zone = z.enum(regions),
  brand = z.enum(brands),
  code = z
    .string()
    .trim()
    .regex(/^[\w.-]{1,48}$/);
const resource = z.enum([
  "clients",
  "orders",
  "debt",
  "stock",
  "alerts",
  "history",
]);
export const rights: Record<z.infer<typeof resource>, string> = {
  clients: "Khách hàng và cơ hội",
  orders: "Báo giá và đơn hàng",
  debt: "Công nợ",
  stock: "Tồn khả dụng",
  alerts: "Cảnh báo",
  history: "Nhật ký",
};
export const pairs = z
  .strictObject({
    zone,
    brand,
    city: z.string().max(80),
    ward: z.string().max(90),
    start: z.iso.date(),
    end: z.iso.date(),
    subject: z.enum(["S1", "S2", "S3", "S4", "PGD"]),
    rights: z.array(resource).min(1),
  })
  .refine(
    (x) =>
      x.start < x.end &&
      (!x.ward || !!x.city) &&
      new Set(x.rights).size === x.rights.length &&
      (x.subject === "PGD" || !x.rights.includes("history")),
  );
export type Grant = z.infer<typeof pairs>;
export const account = z.strictObject({
  key: code,
  channel: z.enum(channelKeys),
  brand,
  zone,
  enabled: z.boolean(),
});
export type Account = z.infer<typeof account>;
const task = z.strictObject({
  account: code,
  channel: z.enum(channelKeys),
  event: code,
  brand,
  zone,
  city: z.string().max(80),
  ward: z.string().max(90),
  customer: code.optional(),
  lead: code.optional(),
  rep: z.string(),
  stage: z.enum([
    "Chờ bổ sung",
    "Chờ phân bổ",
    "Chờ tiếp nhận",
    "Đã tiếp nhận",
    "Đã liên hệ",
  ]),
  at: z.iso.datetime(),
});
export type Task = z.infer<typeof task>;
export const role = z.enum(
  Object.keys(titles).filter((key): key is Role => Object.hasOwn(titles, key)),
);
export const bookSchema = z.strictObject({
  revision: z.int().nonnegative(),
  accounts: z.array(account),
  grants: z.array(pairs),
  requests: z.array(
    z.strictObject({
      id: z.int(),
      grant: pairs,
      by: role,
      remove: z.boolean(),
    }),
  ),
  tasks: z.array(task),
  checks: z.array(
    z.strictObject({
      id: z.int(),
      sku: code,
      warehouse: z.string(),
      reason: z.string().trim().min(1).max(240),
      closed: z.boolean(),
    }),
  ),
  journal: z.array(
    z.strictObject({
      by: role,
      at: z.iso.datetime(),
      action: z.string(),
      target: z.string(),
    }),
  ),
});
export type Book = z.infer<typeof bookSchema>;
export function initial(): Book {
  return {
    revision: 0,
    accounts: [],
    requests: [],
    tasks: [],
    checks: [],
    journal: [],
    grants: sellers.map((s, i) =>
      pairs.parse({
        subject: "S" + (i + 1),
        zone: s.zone,
        brand: brands[i],
        city: "",
        ward: "",
        start: "2026-01-01",
        end: "2027-01-01",
        rights: ["clients", "orders", "debt", "stock", "alerts"],
      }),
    ),
  };
}
export type Scope = {
  zone: Grant["zone"];
  brand: Grant["brand"];
  city: string;
  ward: string;
};
export const matches = (
  p: Grant,
  s: Scope,
  date: string,
  subject: string,
  right: keyof typeof rights,
) =>
  p.subject === subject &&
  p.start <= date &&
  date < p.end &&
  p.zone === s.zone &&
  p.brand === s.brand &&
  (!p.city || p.city === s.city) &&
  (!p.ward || p.ward === s.ward) &&
  p.rights.includes(right);
export const subjectOf = (name: string) => "S" + (reps.indexOf(name) + 1);
export function canSee(
  grants: Grant[],
  user: { role: Role; rep: string; team: string },
  record: Scope & { rep: string },
  day: string,
  right: keyof typeof rights,
) {
  if (user.role === "director") return true;
  if (user.role === "finance")
    return ["clients", "orders", "stock", "debt", "alerts"].includes(right);
  if (user.role === "manager")
    return (
      !!user.team &&
      sellers.some((s) => s.team === user.team && s.name === record.rep) &&
      right !== "history"
    );
  if (user.role === "deputy")
    return grants.some((g) => matches(g, record, day, "PGD", right));
  return (
    user.role === "sale" &&
    !!user.rep &&
    record.rep === user.rep &&
    reps.includes(user.rep) &&
    grants.some((g) => matches(g, record, day, subjectOf(user.rep), right))
  );
}
export const accountId = (a: Pick<Account, "channel" | "key">) =>
  a.channel + "." + a.key;
export function eligible(
  tasks: Task[],
  grants: Grant[],
  scope: Scope,
  day: string,
  owner: string,
  db: DB,
) {
  const load = (rep: string) =>
    tasks.filter((t) => t.rep === rep && t.stage !== "Đã liên hệ").length +
    list(db, "lead").filter(
      (r) => r.rep === rep && r.active && r.status === "Mới",
    ).length;
  const allowed = reps.filter((rep) =>
    grants.some((g) => matches(g, scope, day, subjectOf(rep), "clients")),
  );
  if (owner) return allowed.includes(owner) ? owner : "";
  return allowed.sort((a, b) => load(a) - load(b))[0] ?? "";
}
export const isAutomatic = (k: Channel) =>
  ["web", "facebook", "zalo", "romadio", "gertio", "api"].includes(k);
export const input = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("configure"), item: account }),
  z.strictObject({
    op: z.literal("receive"),
    account: code,
    channel: z.enum(channelKeys),
    event: code,
    city: z.string().max(80),
    ward: z.string().trim().max(90),
    customer: code.optional(),
    contact: z.boolean(),
    need: z.boolean(),
    consent: z.boolean(),
  }),
  z.strictObject({ op: z.literal("advance"), index: z.int().nonnegative() }),
  z.strictObject({
    op: z.literal("review"),
    index: z.int().nonnegative(),
    city: z.string().min(1).max(80),
    ward: z.string().trim().max(90),
    contact: z.literal(true),
    need: z.literal(true),
    consent: z.literal(true),
  }),
  z.strictObject({
    op: z.literal("propose"),
    grant: pairs,
    remove: z.boolean(),
  }),
  z.strictObject({ op: z.literal("decide"), id: z.int(), accept: z.boolean() }),
  z.strictObject({
    op: z.literal("check"),
    sku: code,
    warehouse: z.string(),
    reason: z.string().trim().min(1).max(240),
  }),
  z.strictObject({ op: z.literal("resolve"), id: z.int() }),
  z.strictObject({ op: z.literal("inspect"), id: code }),
]);
export type Op = z.infer<typeof input>;
export type Env = {
  role: Role;
  rep: string;
  team: string;
  db: DB;
  areas: Area[];
  day: string;
  at: string;
};
const deny = () => {
  throw Error("Không có quyền hoặc hồ sơ đã thay đổi.");
};
export function apply(book: Book, data: unknown, env: Env, expected: number) {
  const { role, db, areas, day, at } = env;
  if (expected !== book.revision)
    throw Error("Dữ liệu đã thay đổi. Vui lòng mở lại.");
  const cmd = input.parse(data),
    next = structuredClone(book);
  let target = "",
    action = "";
  switch (cmd.op) {
    case "configure": {
      if (role !== "admin") return deny();
      const a = cmd.item;
      if (a.enabled && !isAutomatic(a.channel))
        throw Error("Kênh này chưa hỗ trợ nhận biểu mẫu.");
      if (
        (a.channel === "gertio" && a.brand !== "GERTIO") ||
        (a.channel === "romadio" && a.brand !== "ROMADIO")
      )
        return deny();
      const id = accountId(a),
        old = next.accounts.find((r) => accountId(r) === id);
      if (old) {
        if (
          old.brand === a.brand &&
          old.zone === a.zone &&
          old.enabled === a.enabled
        )
          return book;
        Object.assign(old, a);
      } else next.accounts.push(a);
      target = a.channel;
      action = "Cấu hình kênh";
      break;
    }
    case "receive": {
      if (role !== "admin" && role !== "marketing") return deny();
      const a = next.accounts.find(
        (x) => x.channel === cmd.channel && x.key === cmd.account,
      );
      if (!a?.enabled || !isAutomatic(a.channel)) return deny();
      if (
        next.tasks.some(
          (x) =>
            x.account === cmd.account &&
            x.channel === cmd.channel &&
            x.event === cmd.event,
        )
      )
        return book;
      const loc = findArea(areas, cmd.city, cmd.ward),
        customer = cmd.customer ? db[cmd.customer] : undefined;
      if (cmd.customer && (!customer?.active || customer.kind !== "customer"))
        return deny();
      const scope = {
        zone: a.zone,
        brand: a.brand,
        city: cmd.city,
        ward: cmd.ward,
      };
      const ready = cmd.contact && cmd.need && cmd.consent;
      const rep =
        ready &&
        loc?.zone === a.zone &&
        (!customer || customer.city === cmd.city)
          ? eligible(
              book.tasks,
              book.grants,
              scope,
              day,
              customer?.rep ?? "",
              db,
            )
          : "";
      next.tasks.unshift({
        account: a.key,
        channel: a.channel,
        event: cmd.event,
        ...scope,
        customer: cmd.customer,
        rep,
        stage: !ready ? "Chờ bổ sung" : rep ? "Chờ tiếp nhận" : "Chờ phân bổ",
        at,
      });
      action = "Nhận yêu cầu";
      target = a.channel;
      break;
    }
    case "review": {
      const t = next.tasks[cmd.index];
      if (
        !t ||
        !["marketing", "admin"].includes(role) ||
        !["Chờ bổ sung", "Chờ phân bổ"].includes(t.stage)
      )
        return deny();
      const owner = t.customer ? db[t.customer] : undefined;
      const location = findArea(areas, cmd.city, cmd.ward);
      if (
        location?.zone !== t.zone ||
        (t.customer && (!owner?.active || owner.city !== cmd.city))
      )
        throw Error(
          "Kiểm tra địa bàn đang được giao. Giữ phiếu để xử lý liên miền.",
        );
      t.city = cmd.city;
      t.ward = cmd.ward;
      t.rep = eligible(next.tasks, next.grants, t, day, owner?.rep ?? "", db);
      if (!t.rep)
        throw Error(
          "Chưa có Sale đủ quyền. Kiểm tra lại địa bàn, thương hiệu và người phụ trách.",
        );
      t.stage = "Chờ tiếp nhận";
      action = "Bổ sung và phân bổ";
      target = t.channel;
      break;
    }
    case "advance": {
      const t = next.tasks[cmd.index];
      if (
        !t ||
        !canSee(book.grants, env, t, day, "clients") ||
        role !== "sale" ||
        !["Chờ tiếp nhận", "Đã tiếp nhận"].includes(t.stage)
      )
        return deny();
      t.stage = t.stage === "Chờ tiếp nhận" ? "Đã tiếp nhận" : "Đã liên hệ";
      target = t.channel;
      action = t.stage;
      break;
    }
    case "propose": {
      const g = cmd.grant;
      if (
        role !== "admin" &&
        !(
          role === "manager" &&
          sellers.some(
            (s) => s.team === env.team && subjectOf(s.name) === g.subject,
          )
        )
      )
        return deny();
      if (
        g.end <= day ||
        (g.city && findArea(areas, g.city, g.ward)?.zone !== g.zone)
      )
        return deny();
      if (
        next.requests.some((x) => JSON.stringify(x.grant) === JSON.stringify(g))
      )
        return book;
      if (
        cmd.remove !==
        book.grants.some((x) => JSON.stringify(x) === JSON.stringify(g))
      )
        return deny();
      next.requests.push({
        id: book.revision + 1,
        by: role,
        grant: g,
        remove: cmd.remove,
      });
      target = g.subject;
      action = cmd.remove ? "Đề nghị thu hồi" : "Đề nghị phân quyền";
      break;
    }
    case "decide": {
      const req = next.requests.find((r) => r.id === cmd.id);
      if (!req || role !== "director" || req.by === role) return deny();
      const g = req.grant;
      if (cmd.accept) {
        const same = (item: Grant) =>
          JSON.stringify(g) === JSON.stringify(item);
        if (
          req.remove !== next.grants.some(same) ||
          (!req.remove &&
            (g.end <= day ||
              (g.city && findArea(areas, g.city, g.ward)?.zone !== g.zone)))
        )
          return deny();
        if (req.remove && g.subject !== "PGD") {
          const seller = sellers.find((x) => subjectOf(x.name) === g.subject);
          if (!seller) return deny();
          const actor = {
            ...env,
            role: "sale" as const,
            rep: seller.name,
            team: seller.team,
          };
          const remain = {
            ...next,
            grants: next.grants.filter((item) => !same(item)),
          };
          const still = new Set(clients(remain, actor).map((c) => c.id));
          if (clients(next, actor).some((c) => !still.has(c.id)))
            throw Error(
              "Cần bàn giao khách bị ảnh hưởng trước khi thu hồi quyền.",
            );
        }
        if (req.remove) next.grants = next.grants.filter((item) => !same(item));
        else next.grants.push(g);
        for (const t of next.tasks)
          if (
            t.rep &&
            t.stage !== "Đã liên hệ" &&
            !next.grants.some((x) =>
              matches(x, t, day, subjectOf(t.rep), "clients"),
            )
          ) {
            t.rep = "";
            t.stage = "Chờ phân bổ";
          }
      }
      next.requests = next.requests.filter((r) => r.id !== req.id);
      target = g.subject;
      action = cmd.accept
        ? req.remove
          ? "Thu hồi quyền"
          : "Duyệt quyền"
        : "Từ chối";
      break;
    }
    case "check": {
      if (
        role !== "finance" ||
        db[cmd.sku]?.kind !== "product" ||
        !["Hà Nội", "TP.HCM"].includes(cmd.warehouse)
      )
        return deny();
      if (
        next.checks.some(
          (c) =>
            !c.closed && c.sku === cmd.sku && c.warehouse === cmd.warehouse,
        )
      )
        return book;
      next.checks.unshift({
        id: book.revision + 1,
        sku: cmd.sku,
        warehouse: cmd.warehouse,
        reason: cmd.reason,
        closed: false,
      });
      target = cmd.sku;
      action = "Yêu cầu kiểm tra tồn";
      break;
    }
    case "resolve": {
      const c = next.checks.find((x) => x.id === cmd.id);
      if (!c || c.closed || role !== "warehouse") return deny();
      c.closed = true;
      target = c.sku;
      action = "Kho đã kiểm tra";
      break;
    }
    case "inspect": {
      if (!clients(book, env).some((c) => c.id === cmd.id)) return deny();
      action = "Xem hồ sơ";
      target = cmd.id;
      break;
    }
  }
  next.journal.unshift({ by: role, action, target, at });
  next.revision++;
  return bookSchema.parse(next);
}

export function clients(book: Book, env: Env) {
  const { role, db, areas, day } = env;
  if (!["director", "deputy", "sale", "manager", "finance"].includes(role))
    return [];
  return list(db, "customer").flatMap((c) => {
    const location = findArea(areas, c.city ?? "", c.ward ?? "");
    const linked = Object.values(db).filter(
      (r) => r.customer === c.id && !r.deleted,
    );
    const assigned = book.tasks.filter((t) => t.customer === c.id);
    const brandList = (r: Row) => [
      ...new Set(
        [
          r.brand,
          ...(r.brands ?? []),
          ...(r.lines ?? []).map((l) => db[l.sku]?.brand),
        ].filter((b): b is string => !!b),
      ),
    ];
    const visible = (b: string, rep: string, right: keyof typeof rights) => {
      if (["finance", "director"].includes(role)) return true;
      if (!location || !brands.some((x) => x === b)) return false;
      const selected = brands.find((x) => x === b);
      return (
        !!selected &&
        canSee(
          book.grants,
          env,
          {
            zone: location.zone,
            brand: selected,
            city: c.city ?? "",
            ward: c.ward ?? "",
            rep,
          },
          day,
          right,
        )
      );
    };
    const attached = [
      ...new Set([
        ...brandList(c),
        ...linked.flatMap(brandList),
        ...assigned.filter((x) => x.rep === c.rep).map((t) => t.brand),
      ]),
    ];
    const allowed = attached.filter((b) => visible(b, c.rep, "clients"));
    const ownTasks = assigned.filter(
      (t) => t.rep && canSee(book.grants, env, t, day, "clients"),
    );
    const full =
      role === "director" ||
      role === "finance" ||
      (role === "manager" &&
        sellers.some((s) => s.name === c.rep && s.team === env.team));
    if (!full && !allowed.length && !ownTasks.length) return [];
    const rows = linked.filter((r) => {
      const needed =
        r.kind === "order" || r.kind === "quote" ? "orders" : "clients";
      if (full) return true;
      const bs = brandList(r);
      return (
        bs.length > 0 &&
        bs.every(
          (b) => visible(b, c.rep, needed) && visible(b, c.rep, "clients"),
        )
      );
    });
    return [
      {
        id: c.id,
        name: c.name,
        city: c.city,
        rep: c.rep,
        source: c.source,
        brands: full ? attached : allowed,
        rows,
        tasks: ownTasks,
        debts: rows.filter(
          (r) =>
            r.kind === "order" &&
            (full || brandList(r).every((b) => visible(b, c.rep, "debt"))),
        ),
      },
    ];
  });
}

// Bản công khai đối chiếu với ngưỡng mẫu của bộ dữ liệu trình diễn.
export const sampleTier = { over: 10, late: 30 } as const;

export function releaseCheck(db: DB, row: Row, day: string) {
  const state = creditStatus(db, row, day);
  const stock = inventory(db);
  const needs = new Map<string, number>();
  for (const l of row.lines ?? [])
    for (const part of components(l))
      if (db[part.sku]?.nature === "Hàng hóa")
        needs.set(
          part.sku,
          (needs.get(part.sku) ?? 0) + (quantity(l) - l.delivered) * part.qty,
        );
  const shortage = [...needs].some(
    ([sku, n]) => n > (stock(sku, row.warehouse).orders[row.id] ?? 0),
  );
  const level =
    (state.limit !== undefined &&
      state.projected * 100 > state.limit * (100 + sampleTier.over)) ||
    state.oldest > sampleTier.late ||
    row.creator === "manager"
      ? "director"
      : "manager";
  const reviewer =
    level === "director" || state.level === "director" ? "director" : "manager";
  const pending =
    state.required &&
    (!state.approved ||
      (reviewer === "director" && row.creditApproval?.by !== "director"));
  return {
    ...state,
    shortage,
    pending,
    reviewer,
    blocked: shortage || pending || state.missingLimit || row.cancelRequest?.state === "Chờ duyệt",
  };
}
