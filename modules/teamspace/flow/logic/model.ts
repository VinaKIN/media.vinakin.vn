import { z } from "zod";
import { dayAt, type Book } from "../../logic/model";

export const stages = {
  intake: "Đơn đặt hàng",
  factory: "Đặt nhà máy",
  request: "Đề nghị xuất",
  debt: "Duyệt công nợ",
  warehouse: "Xuất kho",
  delivery: "Giao hàng",
  review: "Duyệt doanh số",
  done: "Hoàn thành",
  failed: "Thất bại",
};
export const roles = {
  sale: "Kinh doanh",
  plant: "Mua hàng",
  accounts: "Kế toán",
  store: "Kho",
  ship: "Giao nhận",
  manager: "Quản lý",
};
export const actors = {
  intake: "sale",
  factory: "plant",
  request: "sale",
  debt: "accounts",
  warehouse: "store",
  delivery: "ship",
  review: "manager",
  done: "manager",
  failed: "manager",
} as const;
export const advances = {
  intake: "Gửi đặt nhà máy",
  factory: "Xác nhận nhà máy",
  request: "Đề nghị xuất kho",
  debt: "Duyệt công nợ",
  warehouse: "Xác nhận đã xuất",
  delivery: "Ghi nhận giao",
  review: "Duyệt doanh số",
  done: "Đã ghi nhận",
  failed: "Đã dừng",
};
export const dimensions = {
  all: "Công ty",
  sale: "Nhân viên",
  showroom: "Showroom",
  brand: "Thương hiệu",
  dealer: "Đại lý",
  manual: "Cập nhật thủ công",
};
export const levels = [
  "Công ty",
  "Phòng ban",
  "Nhóm",
  "Cá nhân",
  "Kết quả then chốt",
] as const;
const key = z.string().trim().min(1).max(96),
  text = z.string().trim().min(1).max(240),
  day = z.iso.date(),
  month = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/),
  money = z.number().int().positive().max(1e12);
const stage = z.enum([
  "intake",
  "factory",
  "request",
  "debt",
  "warehouse",
  "delivery",
  "review",
  "done",
  "failed",
]);
const goal = z.object({
  fields: z.array(z.object({ label: key, content: key })).max(6).optional(),
  id: key,
  period: month,
  name: key,
  parent: z.string(),
  level: z.enum(levels),
  person: key,
  axis: z.enum(["all", "sale", "showroom", "brand", "dealer", "manual"]),
  group: z.string().trim().max(96),
  target: money,
  unit: key,
  value: z.number().nonnegative().max(1e12),
  confidence: key,
  updates: z.array(
    z.object({
      on: day,
      by: key,
      note: text,
      value: z.number(),
      confidence: key,
      review: z.boolean(),
    }),
  ),
});
const order = z.object({
  id: key,
  name: key,
  quote: key,
  doc: key,
  sale: key,
  showroom: key,
  brand: key,
  dealer: key,
  due: day,
  qty: money,
  delivered: z.number().int().nonnegative(),
  total: money,
  stage,
  created: day,
  posted: day.optional(),
  returns: z.array(z.object({ on: day, value: money, note: text })),
  trail: z.array(z.object({ on: day, by: key, note: text })),
  steps: z.array(z.object({ name: key, done: z.boolean() })),
});
export const effects = [
  "Giao việc",
  "Nhắc hạn",
  "Báo quản lý",
  "Ghi nhật ký",
] as const;
const rule = z.object({
  name: key,
  folder: key,
  event: stage,
  condition: z.enum(["Luôn chạy", "Quá hạn", "Giao thiếu", "Đạt ngưỡng"]),
  limit: z.number().int().nonnegative().max(1e12),
  actions: z.array(z.enum(effects)).min(1).max(4),
  message: text,
});
const version = rule.extend({ version: money, on: day });
const flow = z.object({
  id: key,
  enabled: z.boolean(),
  draft: rule.optional(),
  versions: z.array(version),
});
const run = z.object({
  id: key,
  on: day,
  source: key,
  flow: key,
  name: key,
  version: money,
  status: z.enum(["Thành công", "Thất bại", "Dừng theo điều kiện"]),
  results: z.array(
    z.object({
      label: key,
      recipient: key,
      body: z.string(),
      done: z.boolean(),
      error: z.boolean(),
    }),
  ),
  reason: z.string(),
  retry: z.boolean(),
});
export const schema = z.object({
  rev: z.number().int().nonnegative(),
  orders: z.array(order),
  goals: z.array(goal),
  flows: z.array(flow),
  runs: z.array(run),
  closed: z.array(month),
  audit: z.array(z.object({ on: day, by: key, note: z.string() })),
});
export type Lab = z.infer<typeof schema>;
export type Order = z.infer<typeof order>;
export type Goal = z.infer<typeof goal>;
export type Rule = z.infer<typeof rule>;
export type Flow = z.infer<typeof flow>;
export type Stage = keyof typeof stages;
export type Action =
  | {
      kind: "goal";
      data: Omit<Goal, "id" | "updates" | "confidence" | "value">;
    }
  | {
      kind: "check" | "evaluate";
      id: string;
      value: number;
      note: string;
      confidence: string;
    }
  | {
      kind: "order";
      data: Pick<
        Order,
        | "name"
        | "quote"
        | "doc"
        | "sale"
        | "showroom"
        | "brand"
        | "dealer"
        | "qty"
        | "total"
        | "due"
      >;
    }
  | {
      kind: "next" | "reject" | "fail";
      id: string;
      qty?: number;
      note?: string;
    }
  | { kind: "return"; id: string; value: number; note: string }
  | { kind: "sub"; id: string; name: string }
  | { kind: "lock"; period: string }
  | { kind: "draft" | "publish"; id: string; rule: Rule }
  | { kind: "toggle"; id: string }
  | { kind: "retry"; id: string }
  | { kind: "complete"; id: string; index: number };

function requireThat(
  ok: unknown,
  message = "Vai trò này không được xử lý bước hiện tại.",
): asserts ok {
  if (!ok) throw new Error(message);
}
export function matches(g: Goal, o: Order) {
  return g.axis === "all" || (g.axis !== "manual" && o[g.axis] === g.group);
}
export function net(o: Order, period: string) {
  return (
    (o.posted?.startsWith(period) ? o.total : 0) -
    o.returns
      .filter((r) => r.on.startsWith(period))
      .reduce((sum, r) => sum + r.value, 0)
  );
}
export const revenue = (s: Lab, period: string) =>
  s.orders.reduce((n, o) => n + net(o, period), 0);
export const amount = (s: Lab, g: Goal) =>
  g.axis === "manual"
    ? g.value
    : s.orders.reduce(
        (sum, o) => sum + (matches(g, o) ? net(o, g.period) : 0),
        0,
      );
export const percent = (s: Lab, g: Goal) =>
  Math.round((1000 * amount(s, g)) / g.target) / 10;
export const pending = (o: Order) => o.stage !== "done" && o.stage !== "failed";
export const late = (o: Order, today: string) => pending(o) && o.due < today;
// Lấy ít đơn nhất để bù khoảng thiếu. Với số đơn bằng nhau, ưu tiên đơn gần hoàn tất.
export function shortlist(orders: Order[], gap: number) {
  const ranked = [...orders].sort((a, b) => b.total - a.total);
  const result: Order[] = [];
  for (const o of ranked) {
    if (gap <= 0) break;
    result.push(o);
    gap -= o.total;
  }
  if (gap > 0) return result;
  const priority = (o: Order) => Object.keys(stages).indexOf(o.stage);
  for (let i = result.length - 1; i >= 0; i--) {
    const old = result[i];
    const better = ranked
      .filter(
        (o) =>
          !result.includes(o) &&
          o.total >= gap + old.total &&
          priority(o) > priority(old),
      )
      .sort(
        (a, b) => priority(b) - priority(a) || a.due.localeCompare(b.due),
      )[0];
    if (better) {
      gap += old.total - better.total;
      result[i] = better;
    }
  }
  return result;
}
export const live = (f: Flow) => f.versions.at(-1);
export function preview(r: Rule, o: Order, today: string) {
  const pass =
    r.event === o.stage &&
    (r.condition === "Luôn chạy" ||
      (r.condition === "Quá hạn" && late(o, today)) ||
      (r.condition === "Giao thiếu" && o.delivered < o.qty) ||
      (r.condition === "Đạt ngưỡng" && o.total >= r.limit));
  const body = r.message
    .replaceAll("{mã}", o.id)
    .replaceAll("{phiếu}", o.name)
    .replaceAll("{hạn}", o.due.split("-").reverse().join("/"))
    .replaceAll("{bước}", stages[o.stage]);
  return {
    pass,
    results: r.actions.map((label) => ({
      label,
      recipient: label === "Báo quản lý" ? "Quản lý" : roles[actors[o.stage]],
      body,
      done: label === "Ghi nhật ký",
      error: false,
    })),
  };
}
function trigger(s: Lab, o: Order, today: string) {
  for (const f of s.flows) {
    const r = live(f);
    if (!f.enabled || !r || r.event !== o.stage) continue;
    const { pass, results } = preview(r, o, today);
    s.runs.unshift({
      id: "L" + s.rev + "-" + f.id,
      on: today,
      source: o.id,
      flow: f.id,
      name: r.name,
      version: r.version,
      status: pass ? "Thành công" : "Dừng theo điều kiện",
      results: pass ? results : [],
      reason: pass ? "" : r.condition + " · chưa khớp",
      retry: false,
    });
  }
}
export function apply(
  prev: Lab,
  a: Action,
  who: string,
  today: string,
  revision: number,
): Lab {
  requireThat(prev.rev === revision, "Dữ liệu đã thay đổi. Hãy mở lại hồ sơ.");
  const s = structuredClone(prev),
    period = today.slice(0, 7),
    manager = who === "manager";
  s.rev++;
  const log = (note: string) => s.audit.unshift({ on: today, by: who, note });
  const open = (p: string) =>
    requireThat(!s.closed.includes(p), "Kỳ đã khóa. Không thể ghi thêm.");
  if (a.kind === "goal") {
    requireThat(manager);
    const d = a.data;
    open(d.period);
    const parent = s.goals.find(
      (g) => g.id === d.parent && g.period === d.period,
    );
    requireThat(
      !d.parent ||
        (parent && levels.indexOf(parent.level) < levels.indexOf(d.level)),
      "Chọn mục tiêu cha ở cấp cao hơn.",
    );
    requireThat(
      d.axis === "manual" || d.axis === "all" || d.group.trim(),
      "Chọn phạm vi lấy số.",
    );
    requireThat(
      !s.goals.some(
        (g) =>
          g.period === d.period &&
          g.person === d.person &&
          g.name === d.name.trim(),
      ),
      "Đã có mục tiêu cùng tên của người này.",
    );
    s.goals.push({
      ...d,
      id: "MT-" + s.rev,
      value: 0,
      updates: [],
      confidence: "Chưa báo cáo",
    });
    log("Tạo mục tiêu · " + d.name);
  } else if (a.kind === "check" || a.kind === "evaluate") {
    const g = s.goals.find((g) => g.id === a.id);
    requireThat(g && (manager || (a.kind === "check" && g.person === who)));
    open(g.period);
    requireThat(g.period <= period, "Chu kỳ chưa bắt đầu.");
    if (g.axis === "manual" && a.kind === "check") g.value = a.value;
    if (a.kind === "check") g.confidence = a.confidence;
    g.updates.unshift({
      on: today,
      by: who,
      note: a.note,
      confidence: g.confidence,
      value: amount(s, g),
      review: a.kind === "evaluate",
    });
    log((a.kind === "check" ? "Cập nhật" : "Đánh giá") + " · " + g.name);
  } else if (a.kind === "lock") {
    requireThat(manager);
    open(a.period);
    requireThat(a.period <= period, "Kỳ chưa bắt đầu.");
    s.closed.push(a.period);
    log("Khóa kỳ " + a.period);
  } else if (a.kind === "order") {
    requireThat(who === "sale");
    const data = a.data;
    requireThat(
      !s.orders.some(
        (o) => o.doc.toLowerCase() === data.doc.trim().toLowerCase(),
      ),
      "Đã có mã đơn này. Mở phiếu đã tạo để tiếp tục.",
    );
    requireThat(data.due >= today, "Hạn phải từ hôm nay.");
    const o = order.parse({
      ...data,
      id: "DH-" + (100 + s.rev),
      created: today,
      stage: "intake",
      delivered: 0,
      returns: [],
      trail: [{ on: today, by: who, note: "Lập phiếu từ " + data.quote }],
      steps: [],
    });
    s.orders.unshift(o);
    log(o.id + " · Lập phiếu");
    trigger(s, o, today);
  } else if (a.kind === "draft" || a.kind === "publish") {
    requireThat(manager);
    const r = rule.parse(a.rule);
    requireThat(
      new Set(r.actions).size === r.actions.length,
      "Không lặp thao tác.",
    );
    requireThat(
      r.condition !== "Đạt ngưỡng" || r.limit > 0,
      "Nhập ngưỡng lớn hơn 0.",
    );
    const f: Flow = a.id
      ? s.flows.find((x) => x.id === a.id)!
      : { id: "QT-" + s.rev, enabled: false, versions: [] };
    requireThat(f);
    if (!a.id) s.flows.unshift(f);
    if (a.kind === "draft") f.draft = r;
    else {
      f.versions.push({ ...r, on: today, version: f.versions.length + 1 });
      f.enabled = true;
      delete f.draft;
    }
    log(
      (a.kind === "draft" ? "Lưu nháp" : "Áp dụng bản " + f.versions.length) +
        " · " +
        r.name,
    );
  } else if (a.kind === "toggle") {
    const f = s.flows.find((t) => t.id === a.id);
    requireThat(manager && f && live(f));
    f.enabled = !f.enabled;
    log((f.enabled ? "Bật" : "Tạm dừng") + " · " + live(f)!.name);
  } else if (a.kind === "retry" || a.kind === "complete") {
    const r = s.runs.find((t) => t.id === a.id);
    requireThat(manager && r);
    if (a.kind === "retry") {
      requireThat(
        r.status === "Thất bại" && !r.retry && r.results.some((x) => x.error),
        "Không còn bước lỗi cần thử lại.",
      );
      for (const item of r.results) if (item.error) item.error = false;
      r.retry = true;
      r.reason = "Lỗi ban đầu · " + r.reason;
      r.status = "Thành công";
      log("Thử lại bước lỗi · " + r.source + " · bản " + r.version);
    } else {
      const x = r.results[a.index];
      requireThat(x && !x.done && !x.error);
      x.done = true;
      log("Xử lý " + x.label + " · " + r.source);
    }
  } else if ("id" in a) {
    const o = s.orders.find((t) => t.id === a.id);
    requireThat(o);
    let note = "";
    if (a.kind === "return") {
      requireThat(manager && o.posted && o.stage === "done");
      open(period);
      requireThat(
        a.value > 0 &&
          a.value + o.returns.reduce((v, x) => v + x.value, 0) <= o.total,
        "Giá trị trả vượt số còn lại.",
      );
      o.returns.push({ on: today, value: a.value, note: a.note });
      note = "Duyệt trả " + a.value.toLocaleString("vi-VN") + " đ · " + a.note;
    } else {
      requireThat(pending(o) && who === actors[o.stage]);
      if (a.kind === "sub") {
        const existing = o.steps.find((t) => t.name === a.name.trim());
        if (existing) existing.done = !existing.done;
        else o.steps.push({ name: a.name, done: false });
        note = "Việc con · " + a.name;
      } else if (a.kind === "reject" || a.kind === "fail") {
        requireThat(a.note?.trim(), "Cần ghi lý do.");
        requireThat(
          ["intake", "factory", "request", "debt", "warehouse"].includes(
            o.stage,
          ),
          "Đã xuất hàng, không thể hoàn tác ở đây.",
        );
        requireThat(a.kind !== "reject" || o.stage !== "intake");
        o.stage = a.kind === "reject" ? "intake" : "failed";
        note = (a.kind === "reject" ? "Trả lại" : "Thất bại") + " · " + a.note;
      } else {
        requireThat(
          o.steps.every((t) => t.done),
          "Còn việc con chưa xong.",
        );
        note = advances[o.stage];
        switch (o.stage) {
          case "intake":
            o.stage = "factory";
            break;
          case "factory":
            o.stage = "request";
            break;
          case "request":
            o.stage = "debt";
            break;
          case "debt":
            o.stage = "warehouse";
            break;
          case "warehouse":
            o.stage = "delivery";
            break;
          case "delivery": {
            const qty = a.kind === "next" ? (a.qty ?? 0) : 0;
            requireThat(
              Number.isInteger(qty) && qty > 0 && o.delivered + qty <= o.qty,
              "Số giao phải trong phần còn thiếu.",
            );
            o.delivered += qty;
            note += " " + qty + " · " + o.delivered + "/" + o.qty;
            if (o.delivered === o.qty) o.stage = "review";
            break;
          }
          case "review":
            open(period);
            requireThat(o.delivered === o.qty && !o.posted);
            o.posted = today;
            o.stage = "done";
            break;
        }
      }
    }
    o.trail.unshift({ on: today, by: who, note });
    log(o.id + " · " + note);
    if (a.kind === "next" || a.kind === "reject" || a.kind === "fail")
      trigger(s, o, today);
  }
  return schema.parse(s);
}

export const templates: Rule[] = [
  ["Nhận đơn mới", "intake", "Giao việc"],
  ["Xác nhận lịch nhà máy", "factory", "Giao việc"],
  ["Kiểm tra công nợ", "debt", "Giao việc"],
  ["Chuẩn bị xuất hàng", "warehouse", "Giao việc"],
  ["Nhắc giao phần còn thiếu", "delivery", "Nhắc hạn"],
  ["Đề nghị duyệt doanh số", "review", "Báo quản lý"],
  ["Lưu kết quả đơn", "done", "Ghi nhật ký"],
  ["Báo đơn thất bại", "failed", "Báo quản lý"],
  ["Nhắc đơn quá hạn", "intake", "Nhắc hạn"],
  ["Kiểm tra đơn giá trị cao", "factory", "Báo quản lý"],
  ["Rà soát giao trễ", "delivery", "Báo quản lý"],
  ["Đối chiếu sau xuất kho", "delivery", "Ghi nhật ký"],
].map(([name, event, label], i) => ({
  name,
  folder: i < 3 ? "Đặt hàng" : i < 8 ? "Giao hàng" : "Kiểm soát",
  event: event as Stage,
  condition:
    i === 4
      ? "Giao thiếu"
      : i === 8 || i === 10
        ? "Quá hạn"
        : i === 9
          ? "Đạt ngưỡng"
          : "Luôn chạy",
  limit: 0,
  actions: [label as Rule["actions"][number]],
  message: "{mã} · {phiếu} · {bước} · Hạn {hạn}",
}));

export function sample(book: Book, today: string): Lab {
  const period = today.slice(0, 7),
    shift = (n: number) => dayAt(Date.parse(today) + 86400000 * n);
  const people = book.staff.filter((p) => p.phase === 2),
    sales = ["VNK01", "NV000003"];
  const names = [
    "Cửa trượt sân vườn",
    "Vách ngăn phòng họp",
    "Lam che nắng",
    "Mái kính giếng trời",
    "Cửa sổ tầng hai",
    "Hệ cửa mặt tiền",
    "Lan can kính",
    "Cửa mở quay",
    "Khung nhôm sảnh",
    "Cửa lùa ban công",
  ];
  const orders: Order[] = (
    [
      "review",
      "debt",
      "delivery",
      "factory",
      "intake",
      "warehouse",
      "done",
      "done",
      "done",
      "done",
    ] as const
  ).map((stage, i) => {
    const created = period + "-01",
      total = [64, 48, 72, 32, 24, 56, 96, 72, 68, 80][i] * 1e6,
      doc = "DDH-" + (31 + i);
    const posted =
      stage === "done"
        ? period +
          "-" +
          String(
            Math.max(1, Math.floor((Number(today.slice(-2)) * (i - 5)) / 4)),
          ).padStart(2, "0")
        : undefined;
    return {
      id: "DH-0" + (51 + i),
      stage,
      name: names[i],
      created,
      total,
      posted,
      qty: 4,
      delivered: i === 2 ? 2 : stage === "done" || stage === "review" ? 4 : 0,
      due: posted ?? shift([1, -2, 0, -1, 3, 2][i]),
      quote: (book.tasks[i % 7]?.id ?? "BG-01") + " · v" + ((i % 2) + 1),
      doc,
      sale: sales[i % 2],
      showroom: i % 2 ? "Tây" : "Đông",
      brand: i % 3 ? "Dòng A" : "Dòng B",
      dealer: i % 2 ? "Đại lý B" : "Đại lý A",
      returns: [],
      trail: [
        {
          on: posted ?? today,
          by: posted ? "manager" : actors[stage],
          note: posted ? "Đã duyệt doanh số" : "Đang ở bước " + stages[stage],
        },
        { on: created, by: "sale", note: "Lập phiếu · " + doc },
      ],
      steps: [],
    };
  });
  const goals: Goal[] = [];
  function add(
    name: string,
    level: Goal["level"],
    axis: Goal["axis"],
    target: number,
    parent = "",
    group = "",
    person = "manager",
    value = 0,
    unit = "đ",
  ) {
    goals.push({
      id: "G" + goals.length,
      period,
      name,
      level,
      axis,
      target,
      parent,
      group,
      person,
      value,
      unit,
      updates: [],
      confidence: "Chưa báo cáo",
    });
  }
  add("Doanh số toàn công ty", "Công ty", "all", 500e6);
  add("Kinh doanh khu Đông", "Phòng ban", "showroom", 240e6, "G0", "Đông");
  add("Nhóm đại lý A", "Nhóm", "dealer", 240e6, "G1", "Đại lý A");
  add(
    "Doanh số phụ trách Đông",
    "Cá nhân",
    "sale",
    240e6,
    "G2",
    sales[0],
    sales[0],
  );
  add("Kinh doanh khu Tây", "Phòng ban", "showroom", 260e6, "G0", "Tây");
  add(
    "Doanh số phụ trách Tây",
    "Cá nhân",
    "sale",
    260e6,
    "G4",
    sales[1],
    sales[1],
  );
  add("Phát triển dòng A", "Nhóm", "brand", 280e6, "G0", "Dòng A");
  add(
    "Chất lượng bàn giao",
    "Công ty",
    "manual",
    100,
    "",
    "",
    "manager",
    88,
    "%",
  );
  add(
    "Hồ sơ nghiệm thu",
    "Kết quả then chốt",
    "manual",
    20,
    "G7",
    "",
    people[0]?.id ?? "manager",
    15,
    "hồ sơ",
  );
  for (const i of [3, 5, 7, 8]) {
    const g = goals[i];
    g.confidence = i === 3 ? "Cao" : "Trung bình";
    g.updates.push({
      on: today,
      by: g.person,
      note:
        i === 7 ? "Rà soát hồ sơ bàn giao." : "Đã cập nhật kết quả trong kỳ.",
      confidence: g.confidence,
      value: i === 3 ? 164e6 : i === 5 ? 152e6 : g.value,
      review: false,
    });
  }
  const s: Lab = {
    orders,
    goals,
    flows: [0, 2, 4, 5].map((i) => ({
      id: "R" + i,
      enabled: true,
      versions: [{ ...templates[i], on: period + "-01", version: 1 }],
    })),
    runs: [],
    closed: [],
    audit: [],
    rev: 0,
  };
  for (const o of orders.slice(0, 5)) trigger(s, o, today);
  const first = s.runs.find((r) => r.source === orders[1].id)!;
  first.status = "Thất bại";
  first.results[0].error = true;
  first.reason = "Mô phỏng lỗi chuyển việc. Thử lại trên bản gốc.";
  return schema.parse(s);
}
