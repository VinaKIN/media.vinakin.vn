import { z } from "zod";
const id = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((x) => !["__proto__", "constructor", "prototype"].includes(x));
const short = z.string().trim().max(240);
const note = z.string().trim().max(1024);
const date = z.iso.date();
const place = z.strictObject({
  id,
  customer: id,
  day: date,
  time: z.iso.time({ precision: -1 }),
  site: short.min(1),
});
const fix = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().positive(),
});
export type Fix = z.infer<typeof fix>;
export type Config = {
  radius: number | null;
  accuracy: number | null;
  minimum: number | null;
  skew: number | null;
};
export const flags = {
  RANGE: "Ngoài phạm vi",
  GPS: "GPS yếu",
  MISSING: "Thiếu GPS",
  PHOTO: "Thiếu ảnh",
  DUP: "Ảnh trùng",
  TIME: "Lệch giờ",
  SHORT: "Ghé quá ngắn",
  NEW: "Chưa xác minh điểm",
  EXTRA: "Ngoài kế hoạch",
  OFFLINE: "Ghi khi mất mạng",
  CONFIG: "Chưa cấu hình",
};
const event = z.strictObject({
  id,
  kind: z.enum(["in", "out"]),
  at: z.iso.datetime({ offset: true }),
  received: z.iso.datetime({ offset: true }),
  photo: z.boolean(),
  accuracy: z.number().nullable(),
  distance: z.number().nullable(),
  issues: z.array(z.enum(Object.keys(flags) as [keyof typeof flags, ...(keyof typeof flags)[]])),
  reason: short,
  offline: z.boolean(),
});
const report = z.strictObject({
  person: short,
  stock: short,
  needs: short,
  brand: short,
  feedback: short,
  result: note.min(1),
  next: date.optional(),
});
const stop = place.extend({
  extra: z.boolean(),
  events: z.array(event).max(2),
  report: report.optional(),
  links: z.array(id),
  review: z.strictObject({ by: id, accept: z.boolean(), reason: short, at: z.string() }).optional(),
});
const cost = z.strictObject({
  id,
  category: z.enum(["Di chuyển", "Cầu đường, gửi xe", "Lưu trú", "Tiếp khách", "Khác"]),
  amount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  note: short,
  receipt: z.boolean(),
});
export const trip = z.strictObject({
  id,
  sheetCode: id.optional(),
  week: date,
  owner: id,
  creator: id,
  status: z.enum(["Nháp", "Chờ duyệt", "Đã duyệt", "Trả lại", "Đã kết thúc"]),
  title: short.min(1),
  version: z.number().int().positive(),
  stops: z.array(stop).max(80),
  costs: z.array(cost).max(100),
  summary: note,
  history: z.array(z.strictObject({ actor: id, action: id, at: z.string(), reason: short })),
});
export type Trip = z.infer<typeof trip>;
export type Stop = Trip["stops"][number];
export type Visit = Stop["events"][number];
export type Cost = Trip["costs"][number];
export type Actor = { id: string; leader: boolean };
const proof = {
  photo: z.string().min(1).max(1600000).optional(),
  position: fix.optional(),
  reason: short,
  deviceAt: z.iso.datetime({ offset: true }),
  offline: z.boolean(),
};
export const operation = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("plan"),
    title: short.min(1),
    week: date,
    points: z.array(place).min(1).max(80),
  }),
  z.strictObject({ action: z.literal("submit") }),
  z.strictObject({ action: z.literal("decide"), accept: z.boolean(), reason: short }),
  z.strictObject({ action: z.literal("extra"), point: place, reason: short.min(1) }),
  z.strictObject({ action: z.literal("in"), stop: id, ...proof }),
  z.strictObject({ action: z.literal("out"), stop: id, ...proof, report }),
  z.strictObject({
    action: z.literal("review"),
    stop: id,
    accept: z.boolean(),
    reason: short.min(1),
    verifySite: z.boolean().optional(),
  }),
  z.strictObject({ action: z.literal("link"), stop: id, record: id }),
  z.strictObject({
    action: z.literal("expense"),
    category: cost.shape.category,
    amount: cost.shape.amount,
    note: short,
    photo: proof.photo,
  }),
  z.strictObject({ action: z.literal("finish"), summary: note.min(1) }),
]);
export type Op = z.infer<typeof operation>;
export const command = z.strictObject({
  key: z.uuid(),
  route: z.uuid(),
  version: z.number().int().nonnegative(),
  op: operation,
});
export type Command = z.infer<typeof command>;
export type Evidence = { ref?: Fix; duplicate?: boolean; config: Config };
export const dayOf = (iso: string) => new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(0, 10);
export function monday(day: string) {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export function meters(a: Fix, b: Fix) {
  const k = Math.PI / 180;
  const h =
    Math.sin(((a.lat - b.lat) * k) / 2) ** 2 +
    Math.cos(a.lat * k) * Math.cos(b.lat * k) * Math.sin(((a.lng - b.lng) * k) / 2) ** 2;
  return Math.round(12742000 * Math.asin(Math.sqrt(Math.min(1, h))) * 1000) / 1000;
}
export const elapsed = (s: Stop) =>
  s.events.length === 2 ? Math.max(0, (Date.parse(s.events[1].at) - Date.parse(s.events[0].at)) / 60000) : 0;
export const issues = (s: Stop) => [...new Set(s.events.flatMap((e) => e.issues))];
export function state(s: Stop) {
  if (!s.events.length) return "Chưa ghé";
  if (s.events.length === 1) return "Đang gặp";
  if (s.review) return s.review.accept ? "Hoàn thành" : "Không đạt";
  return issues(s).length ? "Chờ xác minh" : "Hoàn thành";
}
export const totalCost = (r: Trip) => r.costs.reduce((n, c) => n + c.amount, 0);
export const hasOpen = (r: Trip) => r.stops.some((s) => s.events.length === 1);
export const lockMessage = {
  DENIED: "Bạn không có quyền thực hiện.",
  SELF: "Không được tự duyệt.",
  OPEN: "Hãy check-out lượt đang mở trước.",
  STATE: "Trạng thái đã thay đổi. Kiểm tra lại tuyến.",
  VERSION: "Tuyến vừa được cập nhật. Tải lại để đối chiếu.",
  WEEK: "Điểm đến phải nằm trong tuần đã chọn, không trùng mã hoặc giờ hẹn.",
  REASON: "Vui lòng ghi lý do để quản lý xem xét.",
  PENDING: "Còn lượt đang mở hoặc đang chờ quản lý xác minh.",
  AMOUNT: "Tổng chi phí không hợp lệ.",
};
export class VisitError extends Error {
  constructor(public code: keyof typeof lockMessage) {
    super(lockMessage[code]);
  }
}
function check(ok: unknown, code: keyof typeof lockMessage): asserts ok {
  if (!ok) throw new VisitError(code);
}
const point = (p: z.infer<typeof place>, extra = false): Stop => ({ ...p, extra, events: [], links: [] });
export function transition(
  old: Trip | undefined,
  c: Command,
  actor: Actor,
  now: string,
  open: boolean,
  verification?: Evidence,
): Trip {
  const op = c.op;
  check(c.version === (old?.version ?? 0) && (!old || old.id === c.route), "VERSION");
  check(old || op.action === "plan", "STATE");
  const r: Trip = old
    ? structuredClone(old)
    : {
        id: c.route,
        week: "",
        title: "",
        creator: actor.id,
        owner: actor.id,
        status: "Nháp",
        version: 0,
        stops: [],
        costs: [],
        history: [],
        summary: "",
      };
  const own = r.owner === actor.id;
  if (op.action === "decide" || op.action === "review") {
    check(actor.leader, "DENIED");
    check(!own && r.creator !== actor.id, "SELF");
  } else check(own, "DENIED");
  const draft = ["Nháp", "Trả lại"].includes(r.status);
  switch (op.action) {
    case "plan":
      check(draft, "STATE");
      r.week = op.week;
      r.title = op.title;
      r.stops = op.points.map((p) => point(p));
      r.status = "Nháp";
      break;
    case "submit":
      check(draft, "STATE");
      r.status = "Chờ duyệt";
      break;
    case "decide":
      check(r.status === "Chờ duyệt", "STATE");
      check(op.accept || op.reason, "REASON");
      r.status = op.accept ? "Đã duyệt" : "Trả lại";
      break;
    default: {
      check(r.status === "Đã duyệt" || (op.action === "link" && r.status === "Đã kết thúc"), "STATE");
      if (op.action === "extra") {
        r.stops.push(point(op.point, true));
        break;
      }
      if (op.action === "expense") {
        r.costs.push({ category: op.category, id: c.key, amount: op.amount, note: op.note, receipt: !!op.photo });
        check(Number.isSafeInteger(totalCost(r)), "AMOUNT");
        break;
      }
      if (op.action === "finish") {
        check(!hasOpen(r) && !r.stops.some((s) => state(s) === "Chờ xác minh"), "PENDING");
        check(
          r.stops.some((s) => s.events.length === 2),
          "STATE",
        );
        r.summary = op.summary;
        r.status = "Đã kết thúc";
        break;
      }
      const s = r.stops.find((v) => v.id === op.stop);
      check(s, "STATE");
      if (op.action === "review") {
        check(state(s) === "Chờ xác minh", "STATE");
        s.review = { accept: op.accept, reason: op.reason, by: actor.id, at: now };
        break;
      }
      if (op.action === "link") {
        check(s.events.length === 2 && !s.links.includes(op.record), "STATE");
        s.links.push(op.record);
        break;
      }
      check(verification, "STATE");
      if (op.action === "in") {
        check(!open && !hasOpen(r), "OPEN");
        check(!s.events.length, "STATE");
      } else {
        check(s.events.length === 1, "STATE");
        s.report = op.report;
      }
      const { ref, config, duplicate } = verification,
        p = op.position;
      const distance = p && ref ? meters(p, ref) : null;
      const warnings: Visit["issues"] = [];
      if (s.extra || dayOf(op.deviceAt) !== s.day) warnings.push("EXTRA");
      if (!ref) warnings.push("NEW");
      if (!p) warnings.push("MISSING");
      if (!op.photo) warnings.push("PHOTO");
      if (duplicate) warnings.push("DUP");
      if (config.radius === null || config.accuracy === null || config.skew === null || config.minimum === null)
        warnings.push("CONFIG");
      if (p && config.accuracy !== null && p.accuracy > config.accuracy) warnings.push("GPS");
      if (distance !== null && config.radius !== null && distance > config.radius) warnings.push("RANGE");
      if (op.offline) warnings.push("OFFLINE");
      if (config.skew !== null && Math.abs(Date.parse(now) - Date.parse(op.deviceAt)) > config.skew * 60000)
        warnings.push("TIME");
      if (op.action === "out") {
        const duration = (Date.parse(op.deviceAt) - Date.parse(s.events[0].at)) / 60000;
        if (duration < 0) warnings.push("TIME");
        if (
          config.minimum !== null &&
          (duration < config.minimum ||
            (!op.offline &&
              !s.events[0].offline &&
              Date.parse(now) - Date.parse(s.events[0].received) < config.minimum * 60000))
        )
          warnings.push("SHORT");
      }
      check(
        !warnings.some((k) => ["MISSING", "PHOTO", "EXTRA", "GPS", "RANGE"].includes(k)) || op.reason,
        "REASON",
      );
      s.events.push({
        id: c.key,
        at: op.deviceAt,
        received: now,
        kind: op.action,
        photo: !!op.photo,
        reason: op.reason,
        distance,
        accuracy: p?.accuracy ?? null,
        issues: [...new Set(warnings)],
        offline: op.offline,
      });
    }
  }
  check(
    r.stops.every((s) => monday(s.day) === r.week) &&
      new Set(r.stops.map((s) => s.id)).size === r.stops.length &&
      new Set(r.stops.map((s) => s.day + s.time)).size === r.stops.length,
    "WEEK",
  );
  r.history.push({ actor: actor.id, action: op.action, at: now, reason: "reason" in op ? op.reason : "" });
  r.version++;
  return trip.parse(r);
}
