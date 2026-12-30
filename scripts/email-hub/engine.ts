import { z } from "zod";
import { responseDeadline } from "../../lib/web/rules";
import { goodEmail, goodPhone } from "../marketing-v10/ui/imports/logic";
import { readTemplate, maxBytes } from "../marketing-v10/ui/creative/templates";

export const kinds = [
  "Email",
  "Chờ",
  "Rẽ nhánh",
  "Zalo OA",
  "SMS",
  "Chatbot",
  "Gắn thẻ",
  "Tạo việc",
  "Thông báo",
  "Dừng",
] as const;
export const signals = [
  "Hỏi báo giá",
  "Thư vắng mặt",
  "Máy quét",
  "Nhấp xác nhận",
  "Hủy nhận",
  "Thư trả lại",
  "Khiếu nại",
  "Chưa rõ kết quả",
  "Đã đối soát",
  "Đơn xác nhận",
  "Hủy đơn",
] as const;
export const places = ["Showroom", "Gọi video", "Khảo sát"] as const;
export const templates = [
  "Catalogue và tư vấn",
  "Bản vẽ công trình",
  "Đăng ký hai bước",
  "Hẹn showroom",
  "Theo dõi báo giá",
  "Đại lý và kiến trúc sư",
  "Sau bàn giao",
  "Gửi một lần",
];
export const minute = 60000,
  day = 1440 * minute;
const text = z.string().max(180),
  id = text.trim().min(1),
  stamp = z.int().nonnegative().max(4102444800000);
const step = z.strictObject({
  key: id,
  kind: z.enum(kinds),
  subject: text,
  body: z.string().max(5000),
  minutes: z.int().min(1).max(525600),
  workday: z.boolean(),
  footer: z.boolean(),
  source: text,
  note: text,
  art: z.string().max(maxBytes),
  condition: z.enum(["Đã nhấp", "Có thẻ", "Có lịch hẹn"]),
  yes: text,
  no: text,
  review: z.boolean(),
});
export type Step = z.infer<typeof step>;
const leads = z.array(id).max(12000);
const plan = z.strictObject({
  id: text,
  series: text,
  campaign: id,
  brand: id,
  name: id,
  rev: z.int(),
  version: z.int(),
  author: text,
  status: z.enum([
    "Nháp",
    "Chờ duyệt",
    "Đã duyệt",
    "Đang chạy",
    "Tạm dừng",
    "Ngừng nhận mới",
    "Đã dừng",
    "Lưu trữ",
  ]),
  start: stamp,
  submitted: stamp,
  reason: text,
  by: text,
  tag: text,
  stopTag: text,
  targets: leads,
  steps: z.array(step).max(100),
});
export type Plan = z.infer<typeof plan>;
export const emailAction = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("save"), draft: plan }),
  z.strictObject({
    kind: z.literal("tag"),
    leads,
    name: id,
    remove: z.boolean().optional(),
  }),
  z.strictObject({ kind: z.literal("delegate"), from: stamp, until: stamp }),
  z.strictObject({ kind: z.literal("return"), id, reason: id }),
  z.strictObject({
    kind: z.enum([
      "fork",
      "copy",
      "submit",
      "approve",
      "activate",
      "pause",
      "resume",
      "close",
      "stop",
      "archive",
      "tick",
    ]),
    id,
  }),
  z.strictObject({ kind: z.enum(["enroll", "move"]), leads: leads.min(1), id }),
  z.strictObject({
    kind: z.literal("signal"),
    id,
    lead: id,
    event: z.enum(signals),
    ref: id,
  }),
  z.strictObject({
    kind: z.literal("book"),
    id,
    lead: id,
    at: stamp,
    place: z.enum(places),
  }),
  z.strictObject({ kind: z.literal("cancel"), id, lead: id }),
  z.strictObject({
    kind: z.literal("preferences"),
    lead: id,
    topic: id,
    frequency: z.enum(["Tuần", "Tháng"]),
  }),
  z.strictObject({ kind: z.literal("handle"), lead: id, result: id }),
  z.strictObject({ kind: z.literal("claim"), id, reason: id }),
]);
export type Action = z.infer<typeof emailAction>;
export type Ticket = {
  id: string;
  name: string;
  stage: number;
  owner: string;
  region: string;
  brand: string;
  source: string;
  interest: string;
  contactId: string;
  history: string[];
  place: {
    project: string;
    region: string;
    ward: string;
    kind: "Công trình" | "Điểm kinh doanh";
  };
  due: number;
  assignedAt?: number;
  nearby: string;
  basis: string;
  intake?: {
    email: string;
    phone: string;
    consent: boolean;
    proof: string;
    segments?: string[];
  };
};
export type Env = {
  leads: Ticket[];
  email?: Hub;
  marketing: {
    campaigns: { id: string; brand: string }[];
    stopped: string[];
    grants: Record<string, { Email?: boolean; "SMS Brandname"?: boolean }>;
  };
};
type Run = {
  plan: string;
  lead: string;
  done: string[];
  due: number;
  stop: string;
  next: string;
};
type Booking = {
  plan: string;
  lead: string;
  at: number;
  active: boolean;
  place: string;
  reminders: number[];
};
export type Entry = {
  plan: string;
  lead: string;
  event: string;
  ref: string;
  at: number;
  actor: string;
  detail: string;
};
export type Task = {
  lead: string;
  at: number;
  result: string;
  due: number;
  note: string;
};
export type Hub = {
  plans: Plan[];
  examples: string[];
  runs: Run[];
  tags: Record<string, string[]>;
  events: Entry[];
  tasks: Task[];
  bookings: Booking[];
  optOut: string[];
  preferences: Record<string, { topic: string; frequency: string }>;
  delegation?: { from: number; until: number };
};
export const iso = (at: number) =>
  new Date(at + 7 * 3600000).toISOString().slice(0, 16);
export const when = (input: string) => Date.parse(input + ":00+07:00");
export const date = (at: number) => {
  const [d, t] = iso(at).split("T");
  return d.split("-").reverse().join("/") + " · " + t;
};
export const holidays = ["2027-01-01"];
export function deadline(start: number, hours: number, skip = holidays) {
  let at = start,
    left = hours * 60;
  while (left > 0) {
    const local = new Date(at + 7 * 3600000),
      d = local.getUTCDay(),
      h = local.getUTCHours();
    if (
      d !== 0 &&
      !(d === 6 && h >= 12) &&
      !(d === 1 && h < 8) &&
      !skip.includes(iso(at).slice(0, 10))
    )
      left--;
    at += minute;
  }
  return at;
}
export function approver(p: Plan, at: number, d?: Hub["delegation"]) {
  if (p.author === "Huy") return "Giám đốc";
  if (
    (d && d.from <= at && at < d.until) ||
    (p.submitted && at >= deadline(p.submitted, 24))
  )
    return p.author === "Giám đốc" ? "" : "Giám đốc";
  return "Huy";
}
export function node(kind: Step["kind"], key: string): Step {
  return {
    kind,
    key,
    subject: kind === "Email" ? "Gợi ý cho công trình của anh chị" : kind,
    body:
      kind === "Email"
        ? "Mời anh chị xem mẫu cửa và đăng ký tư vấn tại showroom."
        : kind === "Gắn thẻ"
          ? "Quan tâm"
          : "",
    footer: true,
    minutes: 1440,
    workday: false,
    source: "",
    note: "",
    art: "",
    yes: "",
    no: "",
    condition: "Đã nhấp",
    review: false,
  };
}
export function createJourney(
  i: number,
  campaign: string,
  brand: string,
): Plan {
  const steps = [node("Email", "s1")],
    name = templates[i] ?? templates[0];
  steps[0].subject = brand + " · " + name;
  steps[0].body =
    [
      "Mời xem catalogue hệ cửa và chọn khung giờ tư vấn vật liệu.",
      "Vui lòng xác nhận công trình trước khi yêu cầu bản vẽ.",
      "Hãy xác nhận đăng ký để nhận tài liệu tiếp theo.",
      "Chọn lịch tham quan không gian trưng bày.",
      "Anh chị có cần tư vấn thêm về phương án báo giá?",
      "Đăng ký buổi hướng dẫn kỹ thuật cho đối tác.",
      "Chia sẻ trải nghiệm sử dụng sau khi nhận bàn giao.",
      "",
    ][i] ?? "";
  if (i !== 7) {
    steps.push({ ...node("Chờ", "s2"), minutes: i === 3 ? 60 : 2880 });
    if ([1, 2, 4, 5].includes(i))
      steps.push({ ...node("Rẽ nhánh", "s3"), yes: "s4", no: "end" });
    if (i === 5)
      steps.push({
        ...node("Zalo OA", "s4"),
        body: "Mời tham dự buổi hướng dẫn kỹ thuật.",
      });
    else if (i === 1 || i === 4)
      steps.push({ ...node("Tạo việc", "s4"), body: name });
    else
      steps.push({
        ...node("Email", "s4"),
        subject:
          brand +
          " · " +
          (i === 2 ? "Xác nhận thành công" : "Đặt lịch cùng chuyên viên"),
      });
  }
  return {
    id: "",
    series: "",
    campaign,
    brand,
    name,
    rev: 0,
    version: 1,
    author: "",
    status: "Nháp",
    start: 0,
    submitted: 0,
    by: "",
    reason: "",
    tag: "",
    stopTag: "",
    targets: [],
    steps,
  };
}
export function initialEmail(s: Env): Hub {
  const examples = ["TN-107", "TN-116", "TN-122", "TN-125", "TN-131"].filter(
    (id) =>
      s.leads.some(
        (t) =>
          t.id === id &&
          t.brand === "GERTIO" &&
          t.intake?.email.endsWith("@example.test"),
      ),
  );
  const p = createJourney(0, "C1", "GERTIO");
  p.id = p.series = "E1";
  p.author = "Marketing";
  p.by = "Huy";
  p.status = "Đang chạy";
  p.targets = examples.slice();
  p.tag = "Quan tâm GERTIO";
  return {
    plans: [p],
    examples,
    events: [],
    tasks: [],
    tags: Object.fromEntries(
      s.leads.map((t) => [
        t.id,
        [
          ...new Set([
            ...(t.intake?.segments ?? []),
            ...(examples.includes(t.id) ? [p.tag] : []),
          ]),
        ],
      ]),
    ),
    runs: [],
    bookings: [],
    optOut: [],
    preferences: {},
  };
}
export function issues(p: Plan, now: number) {
  const errors: string[] = [],
    titles = new Set<string>();
  if (!p.name.trim()) errors.push("Cần tên chiến dịch");
  if (p.start && p.start <= now)
    errors.push("Chọn giờ bắt đầu trong tương lai");
  if (
    !p.steps.length ||
    p.steps.length > 100 ||
    !p.steps.some((n) => n.kind === "Email")
  )
    errors.push("Cần có Email và tối đa 100 khối");
  if (new Set(p.steps.map((n) => n.key)).size !== p.steps.length)
    errors.push("Trùng mã khối");
  if (p.tag && p.tag === p.stopTag)
    errors.push("Thẻ vào và dừng phải khác nhau");
  p.steps.forEach((n, i) => {
    const fail = (s: string) => errors.push(i + 1 + " · " + s);
    if (n.note.trim()) fail("Còn góp ý chưa giải quyết");
    if (n.kind === "Rẽ nhánh") {
      if (!n.yes || !n.no || n.yes === n.no)
        fail("Chọn hai đích khác nhau cho nhánh đúng và Còn lại");
      for (const key of [n.yes, n.no])
        if (key !== "end" && !p.steps.slice(i + 1).some((t) => t.key === key))
          fail("Chỉ nối tới khối phía sau");
      if (n.condition === "Có thẻ" && !n.body.trim()) fail("Cần thẻ kiểm tra");
    }
    if (n.kind === "Gắn thẻ" && !n.body.trim()) fail("Thiếu thẻ");
    if (n.kind === "Email") {
      const title = n.subject.trim().toLowerCase();
      if (!title || titles.has(title)) fail("Thiếu hoặc trùng tiêu đề");
      titles.add(title);
      if (!n.footer) fail("Thiếu liên kết hủy nhận");
      if (n.review) fail("Cần rà lại liên kết sau khi nhân bản");
      let content = n.body;
      if (n.art) {
        try {
          const a = readTemplate(n.art, "Email");
          if (a.brand.toUpperCase() !== p.brand.toUpperCase())
            fail("Sai thương hiệu thiết kế");
          if (a.blocks.some((b) => b.kind === "picture" && !b.text.trim()))
            fail("Thiếu mô tả ảnh");
          content = a.blocks.map((b) => b.text).join(" ");
        } catch {
          fail("Kiểm tra thiết kế và liên kết");
        }
      }
      if (!content.trim()) fail("Thiếu nội dung");
      if (
        /(\d[\d.,]*\s*%|chứng nhận|tốt nhất|bảo hành\s+\d)/iu.test(
          content + " " + title,
        ) &&
        !n.source.trim()
      )
        fail("Cần nguồn cho số liệu hoặc chứng nhận");
      if (/(?:javascript|data|http):/i.test(content))
        fail("Chỉ dùng liên kết HTTPS");
    }
  });
  return errors;
}
export function eligible(
  h: Hub,
  s: Pick<Env, "marketing">,
  t: Ticket,
  kind: string,
) {
  if("life" in t && t.life && typeof t.life==="object" && "by" in t.life && t.life.by) return "Dùng chương trình Sale yêu cầu";
  const m = s.marketing,
    grant = m.grants[t.contactId],
    contact = t.intake;
  if (
    h.optOut.includes(t.contactId) ||
    m.stopped.includes(t.contactId) ||
    grant?.Email === false
  )
    return "Đã ngừng nhận";
  if (kind === "Email") {
    if (!contact || !goodEmail(contact.email)) return "Thiếu địa chỉ Email";
    if (
      !h.examples.includes(t.id) &&
      !(contact.consent && contact.proof.trim()) &&
      !grant?.Email
    )
      return "Thiếu đồng ý";
  } else if (kind === "SMS") {
    if (!grant?.["SMS Brandname"] || !goodPhone(contact?.phone ?? ""))
      return "Thiếu đồng ý SMS hoặc số điện thoại";
  } else if (kind === "Zalo OA" || kind === "Chatbot")
    return "Chưa có quyền trên " + kind;
  return "";
}
export const migrateTime = (due: number, now: number) =>
  due > now ? due : now + 60 * minute;
function after(n: Step, at: number) {
  let next = at + n.minutes * minute;
  if (n.workday)
    while (
      [0, 6].includes(new Date(next + 7 * 3600000).getUTCDay()) ||
      holidays.includes(iso(next).slice(0, 10))
    )
      next += day;
  return next;
}
export function simulate(p: Plan, now: number, event: string) {
  const path: { at: number; key: string; label: string }[] = [];
  let at = p.start || now;
  for (let i = 0; i < p.steps.length; i++) {
    const n = p.steps[i];
    path.push({
      key: n.key,
      label:
        n.kind + " · " + (n.kind === "Chờ" ? n.minutes + " phút" : n.subject),
      at,
    });
    if (n.kind === "Chờ") at = after(n, at);
    if (
      n.kind === "Email" &&
      ["Trả lời", "Hủy nhận", "Đặt hẹn"].includes(event)
    ) {
      path.push({ key: n.key, label: "Dừng · " + event, at });
      break;
    }
    if (n.kind === "Dừng") break;
    if (n.kind === "Rẽ nhánh") {
      const hit = event === n.condition;
      path.at(-1)!.label += " → " + (hit ? "Đúng" : "Còn lại");
      const dest = p.steps.findIndex((v) => v.key === (hit ? n.yes : n.no));
      if (dest <= i) break;
      i = dest - 1;
    }
  }
  return path;
}
export function metrics(log: Entry[]) {
  const count = (event: string) =>
    new Set(log.filter((e) => e.event === event).map((e) => e.lead)).size;
  const orders = new Set<string>(),
    bookings = new Set<string>();
  for (const e of log) {
    if (e.event === "Đơn xác nhận") orders.add(e.ref);
    if (e.event === "Hủy đơn") orders.delete(e.ref);
    if (e.event === "Đặt hẹn") bookings.add(e.lead);
    if (e.event === "Hủy hẹn") bookings.delete(e.lead);
  }
  return {
    delivered: log.filter((e) => e.event === "Email").length,
    replies: count("Hỏi báo giá"),
    bookings: bookings.size,
    orders: orders.size,
    clicks: count("Nhấp xác nhận"),
    robots: count("Máy quét"),
  };
}

type Route = (
  place: Ticket["place"],
  existing: string,
) => { owner: string; nearby: string; basis: string };
export function handleEmail(
  s: Env,
  user: string,
  a: Action,
  now: number,
  route: Route,
) {
  const h = s.email ?? initialEmail(s);
  const lead = (id: string) => {
    const t = s.leads.find((x) => x.id === id);
    if (!t) throw Error("FORBIDDEN");
    return t;
  };
  const record = (event: string, plan = "", lead = "", detail = "", ref = "") =>
    h.events.push({ actor: user, at: now, plan, lead, event, detail, ref });
  const task = (t: Ticket, note: string) => {
    const existing =
      s.leads.find(
        (v) => v.contactId === t.contactId && v.stage >= 4 && v.owner,
      )?.owner ?? "";
    if (t.stage < 4) {
      const dest = route(t.place, existing);
      Object.assign(t, dest);
      t.stage =
        dest.owner && t.interest.trim() && goodPhone(t.intake?.phone ?? "")
          ? 4
          : 3;
      if (t.stage === 4) t.assignedAt = now;
      else t.owner = "Chờ phân công";
    }
    const due = responseDeadline(new Date(now)).getTime();
    const prior = h.tasks.find((v) => v.lead === t.id);
    if (!prior) h.tasks.push({ lead: t.id, at: now, result: "", note, due });
    else if (prior.note !== note)
      Object.assign(prior, { note, at: now, result: "", due });
    t.history.unshift(date(now) + " · Email · " + note);
  };
  function advance(p: Plan, r: Run) {
    const t = lead(r.lead);
    if (
      r.stop ||
      r.due > now ||
      !["Đang chạy", "Ngừng nhận mới"].includes(p.status)
    )
      return;
    while (r.next) {
      const i = p.steps.findIndex((x) => x.key === r.next),
        n = p.steps[i];
      if (!n || r.done.includes(n.key)) {
        r.stop = "Cần đối soát phiên bản";
        return;
      }
      const preference = h.preferences[t.contactId];
      const last = h.events.findLast(
        (e) => e.event === "Email" && e.lead === t.id,
      );
      if (n.kind === "Email" && preference && last) {
        const minDate =
          last.at + (preference.frequency === "Tuần" ? 7 : 30) * day;
        if (now < minDate) {
          r.due = minDate;
          record("Dời theo tần suất", p.id, t.id, date(minDate));
          return;
        }
      }
      const why =
        t.brand.toUpperCase() !== p.brand.toUpperCase()
          ? "Sai thương hiệu"
          : eligible(h, s, t, n.kind);
      if (why || (p.stopTag && h.tags[t.id]?.includes(p.stopTag))) {
        r.stop = why || "Có thẻ dừng";
        record("Loại", p.id, t.id, r.stop);
        return;
      }
      r.done.push(n.key);
      r.next = p.steps[i + 1]?.key ?? "";
      if (n.kind === "Chờ") {
        r.due = after(n, now);
        if (r.next) return;
      }
      if (n.kind === "Rẽ nhánh") {
        const hit =
          n.condition === "Có thẻ"
            ? h.tags[t.id]?.includes(n.body)
            : n.condition === "Có lịch hẹn"
              ? h.bookings.some((b) => b.lead === t.id && b.active)
              : h.events.some(
                  (e) =>
                    e.lead === t.id &&
                    e.plan === p.id &&
                    e.event === "Nhấp xác nhận",
                );
        const key = hit ? n.yes : n.no;
        r.next = key === "end" ? "" : key;
      }
      if (n.kind === "Gắn thẻ")
        h.tags[t.id] = Array.from(new Set([...(h.tags[t.id] ?? []), n.body]));
      if (n.kind === "Tạo việc") task(t, n.body || p.name);
      if (n.kind === "Dừng") r.next = "";
      record(
        n.kind,
        p.id,
        t.id,
        n.subject,
        r.lead + "-" + p.series + "-" + n.key,
      );
    }
    r.stop = "Hoàn thành";
  }
  function apply() {
    if (a.kind === "handle") {
      const t = lead(a.lead),
        job = h.tasks.find((x) => x.lead === t.id);
      if (
        !job ||
        t.stage < 4 ||
        t.owner !== (user === "Sale" ? "Minh Khang" : user)
      )
        throw Error("FORBIDDEN");
      if (!job.result && a.result !== "Đã nhận") throw Error("INVALID");
      job.result = a.result;
      t.history.unshift(date(now) + " · " + t.owner + " · " + a.result);
      record("Sale", h.runs.find((r) => r.lead === t.id)?.plan, t.id, a.result);
      return;
    }
    if (
      !(a.kind === "tick" && user === "Lịch thử") &&
      !["Marketing", "Huy", "Giám đốc"].includes(user)
    )
      throw Error("FORBIDDEN");
    if (a.kind === "delegate") {
      if (user !== "Huy" || a.until <= now || a.until <= a.from)
        throw Error("FORBIDDEN");
      h.delegation = { from: a.from, until: a.until };
      record(
        "Ủy quyền duyệt Email",
        "",
        "",
        date(a.from) + " – " + date(a.until),
      );
      return;
    }
    if (a.kind === "tag") {
      for (const id of new Set(a.leads)) {
        const t = lead(id),
          prior = h.tags[id] ?? [];
        h.tags[id] = a.remove
          ? prior.filter((x) => x !== a.name)
          : Array.from(new Set([...prior, a.name]));
        record(a.remove ? "Gỡ thẻ" : "Gắn thẻ", "", t.id, a.name);
      }
      return;
    }
    if (a.kind === "preferences") {
      const t = lead(a.lead);
      h.preferences[t.contactId] = { topic: a.topic, frequency: a.frequency };
      record("Tùy chọn nhận", "", "" + t.id, a.topic + " · " + a.frequency);
      return;
    }
    const nextId = "E" + (h.plans.length + 1);
    if (a.kind === "save") {
      const d = structuredClone(a.draft),
        prev = h.plans.find((v) => v.id === d.id);
      if (d.id && (!prev || prev.status !== "Nháp" || prev.rev !== d.rev))
        throw Error("STALE");
      if (prev && prev.author !== user) throw Error("FORBIDDEN");
      if (
        !s.marketing.campaigns.some(
          (c) => c.id === d.campaign && c.brand === d.brand,
        ) ||
        (prev && (prev.brand !== d.brand || prev.campaign !== d.campaign))
      )
        throw Error("INVALID");
      if (d.start && d.start <= now) throw Error("INVALID");
      for (const k of d.targets)
        if (lead(k).brand.toUpperCase() !== d.brand.toUpperCase())
          throw Error("INVALID");
      Object.assign(d, {
        id: prev?.id ?? nextId,
        series: prev?.series ?? nextId,
        rev: (prev?.rev ?? 0) + 1,
        author: user,
        version: prev?.version ?? 1,
        status: "Nháp",
        by: "",
        submitted: 0,
        reason: prev?.reason ?? "",
      });
      d.targets = [...new Set(d.targets)];
      if (prev) Object.assign(prev, d);
      else h.plans.push(d);
      record("Lưu nháp", d.id, "", d.name);
      return;
    }
    const p = h.plans.find((v) => v.id === a.id);
    if (!p) throw Error("INVALID");
    const running = h.runs.filter((r) => r.plan === p.id && !r.stop);
    const check = (...states: Plan["status"][]) => {
      if (!states.includes(p.status)) throw Error("STALE");
    };
    if (a.kind === "submit" || a.kind === "approve" || a.kind === "activate") {
      const selected = new Set(p.targets);
      const permitted = s.leads.some(
        (t) =>
          t.brand.toUpperCase() === p.brand.toUpperCase() &&
          (selected.has(t.id) || (p.tag && h.tags[t.id]?.includes(p.tag))) &&
          !(p.stopTag && h.tags[t.id]?.includes(p.stopTag)) &&
          !eligible(h, s, t, "Email"),
      );
      if (!permitted) throw Error("NO_CONSENT");
    }
    if (a.kind === "copy" || a.kind === "fork") {
      const fork = a.kind === "fork";
      if (fork) check("Đang chạy", "Ngừng nhận mới", "Tạm dừng", "Đã dừng");
      const version = fork
        ? Math.max(
            ...h.plans
              .filter((v) => v.series === p.series)
              .map((v) => v.version),
          ) + 1
        : 1;
      h.plans.push({
        ...structuredClone(p),
        id: nextId,
        series: fork ? p.series : nextId,
        version,
        name: p.name + (fork ? "" : " · Bản sao"),
        status: "Nháp",
        rev: 1,
        author: user,
        start: 0,
        by: "",
        reason: "",
        submitted: 0,
        targets: fork ? p.targets.slice() : [],
      });
      record(fork ? "Tạo phiên bản" : "Nhân bản", nextId, "", p.id);
      return;
    }
    if (a.kind === "submit") {
      check("Nháp");
      if (user !== p.author) throw Error("FORBIDDEN");
      if (issues(p, now).length) throw Error("INVALID");
      p.status = "Chờ duyệt";
      p.submitted = now;
    } else if (a.kind === "approve" || a.kind === "return") {
      check("Chờ duyệt");
      if (user === p.author || approver(p, now, h.delegation) !== user)
        throw Error("FORBIDDEN");
      if (a.kind === "return") {
        if (!a.reason.trim()) throw Error("INVALID");
        p.status = "Nháp";
        p.reason = a.reason.trim();
        p.submitted = 0;
      } else {
        if (issues(p, now).length) throw Error("INVALID");
        p.status = "Đã duyệt";
        p.by = user;
      }
    } else if (a.kind === "activate" || a.kind === "resume") {
      check(a.kind === "activate" ? "Đã duyệt" : "Tạm dừng");
      if (a.kind === "activate" && issues(p, now).length)
        throw Error("INVALID");
      for (const x of h.plans.filter(
        (v) => v.series === p.series && v.id !== p.id,
      )) {
        if (
          x.version > p.version &&
          ["Đang chạy", "Ngừng nhận mới"].includes(x.status)
        )
          throw Error("STALE");
        if (x.status === "Đang chạy") x.status = "Ngừng nhận mới";
      }
      p.status = "Đang chạy";
      for (const r of running) r.due = migrateTime(r.due, now);
    } else if (a.kind === "pause") {
      check("Đang chạy");
      p.status = "Tạm dừng";
    } else if (a.kind === "close") {
      check("Đang chạy");
      p.status = "Ngừng nhận mới";
    } else if (a.kind === "stop") {
      check("Đang chạy", "Tạm dừng", "Ngừng nhận mới");
      p.status = "Đã dừng";
      for (const r of running) r.stop = "Đã dừng";
    } else if (a.kind === "archive") {
      check("Nháp", "Đã dừng", "Đã duyệt");
      if (p.author !== user) throw Error("FORBIDDEN");
      p.status = "Lưu trữ";
    } else if (a.kind === "tick") {
      for (const r of running) advance(p, r);
      return;
    } else if (a.kind === "claim") {
      record("Nhận xử lý", p.id, "", a.reason);
      return;
    } else if (a.kind === "enroll" || a.kind === "move") {
      check("Đang chạy");
      for (const k of new Set(a.leads)) {
        const t = lead(k);
        if (t.brand.toUpperCase() !== p.brand.toUpperCase())
          throw Error("FORBIDDEN");
        const old = h.runs.find(
          (r) =>
            r.lead === k &&
            h.plans.some((x) => x.id === r.plan && x.series === p.series),
        );
        if (a.kind === "move") {
          if (
            !old ||
            old.stop ||
            old.plan === p.id ||
            !h.plans.some((x) => x.id === old.plan && x.version < p.version) ||
            !p.steps.some((n) => n.key === old.next)
          )
            throw Error("STALE");
          const dest = p.steps.findIndex((n) => n.key === old.next);
          if (p.steps.slice(dest).some((n) => old.done.includes(n.key)))
            throw Error("CONFLICT");
          old.plan = p.id;
          old.due = migrateTime(Math.max(old.due, p.start), now);
          record("Chuyển phiên bản", p.id, k, date(old.due));
          continue;
        }
        if (old) continue;
        if (!p.targets.includes(k) && (!p.tag || !h.tags[k]?.includes(p.tag)))
          throw Error("FORBIDDEN");
        const why = eligible(h, s, t, "Email");
        if (why) {
          record("Loại", p.id, k, why);
          continue;
        }
        const r: Run = {
          plan: p.id,
          lead: k,
          done: [],
          next: p.steps[0].key,
          due: p.start || now,
          stop: "",
        };
        h.runs.push(r);
        record("Vào chuỗi", p.id, k);
        advance(p, r);
      }
      return;
    } else if (
      a.kind === "book" ||
      a.kind === "cancel" ||
      a.kind === "signal"
    ) {
      const t = lead(a.lead),
        r = h.runs.find((v) => v.lead === t.id && v.plan === p.id);
      if (!r || t.brand.toUpperCase() !== p.brand.toUpperCase())
        throw Error("FORBIDDEN");
      if (a.kind === "book" || a.kind === "cancel") {
        const existing = h.bookings.find(
          (b) => b.active && b.lead === t.id && b.plan === p.id,
        );
        if (a.kind === "cancel" && !existing) throw Error("STALE");
        if (
          a.kind === "book" &&
          (a.at <= now ||
            h.bookings.some(
              (b) =>
                b !== existing &&
                b.active &&
                b.at === a.at &&
                b.place === a.place,
            ))
        )
          throw Error("TIME_CLASH");
        if (existing) {
          existing.active = false;
          existing.reminders = [];
        }
        if (a.kind === "cancel") {
          record("Hủy hẹn", p.id, t.id);
          task(t, "Khách đã hủy hẹn · liên hệ xác nhận lại");
          return;
        }
        h.bookings.push({
          plan: p.id,
          lead: t.id,
          place: a.place,
          active: true,
          at: a.at,
          reminders: [1440, 60, 30]
            .map((m) => a.at - m * minute)
            .filter((at) => at > now),
        });
        record("Đặt hẹn", p.id, t.id, a.place + " · " + date(a.at));
        r.stop = "Đặt hẹn";
        task(t, a.place + " · " + date(a.at));
        return;
      }
      const prev = h.events.find((e) => e.ref === a.ref && e.event === a.event);
      if (prev) {
        if (prev.lead !== t.id || prev.plan !== p.id) throw Error("CONFLICT");
        return;
      }
      if (
        a.event === "Hủy đơn" &&
        !h.events.some(
          (e) =>
            e.ref === a.ref &&
            e.lead === t.id &&
            e.plan === p.id &&
            e.event === "Đơn xác nhận",
        )
      )
        throw Error("INVALID");
      if (a.event === "Hỏi báo giá") {
        task(t, "Hỏi báo giá · " + t.interest);
        for (const other of h.runs)
          if (other.lead === t.id && !other.stop) other.stop = a.event;
      }
      if (["Hủy nhận", "Thư trả lại", "Khiếu nại"].includes(a.event)) {
        if (!h.optOut.includes(t.contactId)) h.optOut.push(t.contactId);
        s.marketing.grants[t.contactId] = {
          ...s.marketing.grants[t.contactId],
          Email: false,
        };
        for (const each of h.runs)
          if (!each.stop && lead(each.lead).contactId === t.contactId)
            each.stop = a.event;
      }
      if (a.event === "Chưa rõ kết quả" && !r.stop) r.stop = a.event;
      if (a.event === "Đã đối soát" && r.stop === "Chưa rõ kết quả") {
        r.stop = "";
        r.due = migrateTime(r.due, now);
      }
      record(a.event, p.id, t.id, "", a.ref);
      return;
    }
    record(p.status, p.id, "", p.reason);
  }
  apply();
  s.email = h;
}

// Hai cửa vào chỉ đọc một lịch. Bản tĩnh chỉ xử lý đến hạn khi đang mở.
export function advanceEmail(s: Env, now: number, route: Route) {
  const h = s.email;
  if (!h) return false;
  const due = new Set(
    h.runs.filter((r) => !r.stop && r.due <= now).map((r) => r.plan),
  );
  let changed = false;
  for (const p of h.plans) {
    if (!due.has(p.id) || !["Đang chạy", "Ngừng nhận mới"].includes(p.status))
      continue;
    handleEmail(s, "Lịch thử", { kind: "tick", id: p.id }, now, route);
    changed = true;
  }
  for (const b of h.bookings) {
    if (!b.active || !b.reminders.some((t) => t <= now)) continue;
    if (b.at > now)
      h.events.push({
        actor: "Lịch thử",
        at: now,
        plan: b.plan,
        lead: b.lead,
        event: "Nhắc hẹn",
        detail: date(b.at),
        ref: "",
      });
    b.reminders = b.reminders.filter((t) => t > now);
    changed = true;
  }
  return changed;
}
