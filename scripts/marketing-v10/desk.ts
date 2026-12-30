import { z } from "zod";
import {
  packet,
  reconcile,
  type Ledger,
} from "../../modules/marketing/logic/reconciliation";
import type { Review, Seat, Ticket } from "./operations";
import type { Channel, Marketing } from "./suite";
import { channels } from "./spec";
import { areas } from "./ui/kit";
import { norm, products } from "./ui/logic";

const text = z.string().trim().min(1).max(240),
  body = text.max(3000);
const operator = z.enum(["Marketing", "Giám đốc"]);
const when = z.int().positive().max(253402275599000);
const step = z.strictObject({
  channel: z.enum(channels),
  wait: z.int().min(0).max(43200),
  body,
});
const plan = z.strictObject({
  kind: z.literal("plan"),
  campaign: text,
  name: text,
  trigger: z.enum(["Chọn hồ sơ", "Nhận Form", "Đã giao hàng"]),
  steps: z.array(step).min(2).max(6),
});
const task = z.strictObject({
  kind: z.literal("work"),
  page: text,
  title: text,
  owner: operator,
  due: when,
  lead: text.optional(),
  campaign: text,
});
const article = z.strictObject({
  kind: z.literal("article"),
  brand: text,
  question: text,
  answer: body,
  source: text,
  public: z.boolean(),
  expires: when,
});
export const deskCommand = z.discriminatedUnion("kind", [
  plan,
  task,
  article,
  z.strictObject({
    kind: z.literal("move"),
    id: text,
    action: z.enum(["Nhận việc", "Hoàn tất", "Trả lại"]),
    note: text.optional(),
  }),
  z.strictObject({
    kind: z.literal("review"),
    id: text,
    action: z.enum(["Duyệt", "Thu hồi"]),
  }),
  z.strictObject({ kind: z.literal("start"), id: text, lead: text }),
  z.strictObject({
    kind: z.literal("toggle"),
    id: text,
    mode: z.enum(["Tạm dừng", "Tiếp tục", "Dừng"]),
  }),
  z.strictObject({ kind: z.literal("reply"), lead: text, note: text }),
  z.strictObject({ kind: z.literal("match"), order: text, lead: text }),
  z.strictObject({ kind: z.literal("import"), packet }),
  z.strictObject({ kind: z.literal("amend"), id: text }),
  z.strictObject({ kind: z.literal("attach"), id: text, lead: text }),
  z.strictObject({ kind: z.literal("restore"), index: z.int().nonnegative() }),
]);
export type Action = z.infer<typeof deskCommand>;
type Plan = z.infer<typeof plan> & {
  id: string;
  version: number;
  state: "Chạy thử" | "Tạm dừng" | "Dừng";
};
type Run = {
  id: string;
  plan: string;
  lead: string;
  at: number;
  index: number;
  state: string;
  log: string[];
};
type Work = z.infer<typeof task> & {
  id: string;
  by: string;
  state: string;
  log: string[];
};
type Article = z.infer<typeof article> & {
  id: string;
  by: string;
  status: string;
  version: number;
};
export type Desk = {
  plans: Plan[];
  runs: Run[];
  work: Work[];
  library: Article[];
  ledger: Ledger;
  revisions: { post: string; title: string; body: string; at: number }[];
};
export const emptyDesk = (): Desk => ({
  plans: [],
  runs: [],
  work: [],
  library: [],
  ledger: [],
  revisions: [],
});
export function answer(d: Desk, brand: string, question: string, now: number) {
  return d.library.find(
    (a) =>
      a.brand === brand &&
      a.public &&
      a.expires > now &&
      a.status === "Đã duyệt" &&
      norm(a.question) === norm(question),
  );
}
function stamp(at: number) {
  return new Date(at + 7 * 3600000)
    .toISOString()
    .slice(0, 16)
    .replace("T", " ");
}
function enqueue(d: Desk, p: Plan, lead: string, now: number) {
  if (p.state !== "Chạy thử") throw Error("STALE");
  const id = p.id + "/" + lead;
  if (d.runs.some((r) => r.id === id)) throw Error("DUPLICATE");
  d.runs.unshift({
    id,
    plan: p.id,
    lead,
    at: now + p.steps[0].wait * 60000,
    index: 0,
    state: "Chờ",
    log: [stamp(now) + " · " + p.trigger],
  });
}
export function trigger(
  m: Marketing,
  lead: string,
  kind: Plan["trigger"],
  now: number,
) {
  const d = m.desk;
  if (!d) return;
  for (const p of d.plans)
    if (
      p.trigger === kind &&
      p.state === "Chạy thử" &&
      p.campaign === m.attribution[lead] &&
      !d.runs.some((r) => r.plan === p.id && r.lead === lead)
    )
      enqueue(d, p, lead, now);
}
export function stopFor(m: Marketing, lead: string, why: string, now: number) {
  for (const r of m.desk?.runs ?? [])
    if (r.lead === lead && r.state === "Chờ") {
      r.state = why;
      r.log.push(stamp(now) + " · " + why);
    }
}
export function advanceDesk(
  db: Review,
  now: number,
  allowed: (m: Marketing, t: Ticket, c: Channel) => boolean,
) {
  const m = db.marketing,
    d = m.desk;
  if (!d) return false;
  let changed = false;
  const leads = new Map(db.leads.map((t) => [t.id, t]));
  const plans = new Map(d.plans.map((p) => [p.id, p]));
  for (const r of d.runs) {
    if (r.state !== "Chờ") continue;
    const t = leads.get(r.lead),
      p = plans.get(r.plan);
    const end = (reason: string) => {
      r.state = reason;
      r.log.push(stamp(now) + " · " + reason);
      changed = true;
    };
    if (!t || !p || p.state === "Dừng") {
      end("Đã dừng");
      continue;
    }
    if (m.stopped.includes(t.contactId)) {
      end("Khách yêu cầu dừng");
      continue;
    }
    if (
      p.trigger !== "Đã giao hàng" &&
      d.ledger.some((o) => o.ticket === t.id && o.state !== "Đã hủy")
    ) {
      end("Đã có đơn");
      continue;
    }
    if (
      p.trigger === "Đã giao hàng" &&
      !d.ledger.some((o) => o.ticket === t.id && o.state === "Đã giao")
    ) {
      end("Đơn thay đổi");
      continue;
    }
    if (p.state === "Tạm dừng" || r.at > now) continue;
    const step = p.steps[r.index];
    changed = true;
    if (!allowed(m, t, step.channel)) {
      end("Chặn · " + step.channel + " thiếu quyền nhận hoặc địa chỉ");
      continue;
    }
    // Một bước mỗi lần đánh giá. Không dồn tin sau thời gian ngoại tuyến.
    const label =
      "Chạy thử " + step.channel + " · " + p.name + " · bước " + (r.index + 1);
    m.events.unshift({ lead: t.id, event: label, at: now, delta: 0 });
    t.history.push(stamp(now) + " · " + label);
    r.log.push(stamp(now) + " · " + label);
    r.index++;
    if (r.index === p.steps.length) end("Hoàn tất");
    else r.at = now + p.steps[r.index].wait * 60000;
  }
  return changed;
}
export function manage(db: Review, u: Seat, c: Action, now: number) {
  if (u !== "Marketing" && u !== "Giám đốc") throw Error("FORBIDDEN");
  const m = db.marketing,
    d = (m.desk ??= emptyDesk());
  const log = stamp(now) + " · " + u + " · ";
  const director = () => {
    if (u !== "Giám đốc") throw Error("FORBIDDEN");
  };
  const next = () => "X" + ++m.seq;
  const lead = (id: string) => {
    const t = db.leads.find((l) => l.id === id);
    if (!t) throw Error("FORBIDDEN");
    return t;
  };
  if ("campaign" in c && !m.campaigns.some((x) => x.id === c.campaign))
    throw Error("INVALID");
  switch (c.kind) {
    case "work": {
      if (
        !areas.some(([, pages]) => pages.some((p) => p === c.page)) ||
        c.due <= now
      )
        throw Error("INVALID");
      if (c.lead) lead(c.lead);
      if (
        d.work.some(
          (w) =>
            w.state !== "Hoàn tất" &&
            w.page === c.page &&
            w.lead === c.lead &&
            w.campaign === c.campaign &&
            norm(w.title) === norm(c.title),
        )
      )
        throw Error("DUPLICATE");
      d.work.unshift({
        ...c,
        id: next(),
        by: u,
        state: "Chờ nhận",
        log: [log + "Giao " + c.owner],
      });
      break;
    }
    case "move": {
      const w = d.work.find((x) => x.id === c.id);
      if (!w || u !== w.owner) throw Error("FORBIDDEN");
      if (
        w.state === "Hoàn tất" ||
        (c.action === "Nhận việc") === (w.state === "Đang làm")
      )
        throw Error("STALE");
      if (c.action !== "Nhận việc" && !c.note) throw Error("MISSING");
      if (c.action === "Trả lại")
        w.owner = w.by === "Marketing" ? "Marketing" : "Giám đốc";
      w.state = c.action === "Nhận việc" ? "Đang làm" : c.action;
      w.log.push(log + c.action + " · " + (c.note ?? w.title));
      break;
    }
    case "plan": {
      if (new Set(c.steps.map((s) => s.channel)).size < 2)
        throw Error("INVALID");
      const older = d.plans.filter(
        (p) => p.campaign === c.campaign && norm(p.name) === norm(c.name),
      );
      if (
        older.some((p) => p.state !== "Dừng") ||
        (c.trigger !== "Chọn hồ sơ" &&
          d.plans.some(
            (p) =>
              p.campaign === c.campaign &&
              p.trigger === c.trigger &&
              p.state !== "Dừng",
          ))
      )
        throw Error("DUPLICATE");
      d.plans.unshift({
        ...c,
        id: next(),
        version: older.length + 1,
        state: "Chạy thử",
      });
      break;
    }
    case "start": {
      const p = d.plans.find((p) => p.id === c.id);
      const t = lead(c.lead);
      if (
        !p ||
        p.trigger !== "Chọn hồ sơ" ||
        m.attribution[t.id] !== p.campaign
      )
        throw Error("INVALID");
      enqueue(d, p, t.id, now);
      break;
    }
    case "toggle": {
      const p = d.plans.find((p) => p.id === c.id);
      if (
        !p ||
        p.state === "Dừng" ||
        (c.mode === "Tiếp tục" && p.state !== "Tạm dừng")
      )
        throw Error("STALE");
      p.state = c.mode === "Tiếp tục" ? "Chạy thử" : c.mode;
      break;
    }
    case "reply": {
      const t = lead(c.lead);
      stopFor(m, t.id, "Đã phản hồi", now);
      t.history.push(log + "Phản hồi · " + c.note);
      break;
    }
    case "article": {
      if (u !== "Marketing") throw Error("FORBIDDEN");
      if (!products.includes(c.brand) || c.expires <= now)
        throw Error("INVALID");
      const same = d.library.filter(
        (a) => a.brand === c.brand && norm(c.question) === norm(a.question),
      );
      if (same.some((a) => a.status === "Chờ duyệt")) throw Error("DUPLICATE");
      d.library.unshift({
        ...c,
        id: next(),
        version: same.length + 1,
        by: u,
        status: "Chờ duyệt",
      });
      break;
    }
    case "review": {
      director();
      const a = d.library.find((a) => a.id === c.id);
      if (!a || (a.by === u && c.action === "Duyệt")) throw Error("FORBIDDEN");
      if (c.action === "Duyệt") {
        if (a.status !== "Chờ duyệt" || a.expires <= now) throw Error("STALE");
        for (const prev of d.library)
          if (
            prev.brand === a.brand &&
            norm(prev.question) === norm(a.question) &&
            prev.status === "Đã duyệt"
          )
            prev.status = "Đã thay thế";
        a.status = "Đã duyệt";
      } else a.status = "Thu hồi";
      break;
    }
    case "import": {
      director();
      const prior = new Map(d.ledger.map((o) => [o.order, o.state]));
      d.ledger = reconcile(d.ledger, c.packet);
      for (const r of d.ledger)
        if (
          r.ticket &&
          r.state === "Đã giao" &&
          prior.get(r.order) !== "Đã giao"
        )
          trigger(m, r.ticket, "Đã giao hàng", now);
      break;
    }
    case "match": {
      director();
      const t = lead(c.lead),
        o = d.ledger.find((x) => x.order === c.order);
      if (
        !o ||
        o.ticket ||
        o.state === "Đã hủy" ||
        t.stage < 5 ||
        (!m.attribution[t.id]&&!t.life?.by)
      )
        throw Error("INVALID");
      if (
        d.ledger.some((x) => x.lead === o.lead && x.ticket && x.ticket !== t.id)
      )
        throw Error("CONFLICT");
      for (const row of d.ledger)
        if (row.lead === o.lead && !row.ticket) row.ticket = t.id;
      t.history.push(log + "Đối soát " + o.lead + " · " + o.order);
      if (d.ledger.some((r) => r.ticket === t.id && r.state === "Đã giao"))
        trigger(m, t.id, "Đã giao hàng", now);
      break;
    }
    case "amend": {
      const p = m.posts.find((x) => x.id === c.id);
      if (
        !p ||
        p.author !== u ||
        !["Đã duyệt", "Đã lên lịch", "Chờ duyệt"].includes(p.status)
      )
        throw Error("FORBIDDEN");
      d.revisions.unshift({
        post: p.id,
        title: p.title,
        body: p.body,
        at: now,
      });
      p.status = "Bản nháp";
      p.due = 0;
      p.reason = "Nội dung thay đổi · Cần duyệt lại";
      break;
    }
    case "attach": {
      const thread = m.threads.find((t) => t.id === c.id);
      const t = lead(c.lead);
      if (!thread || thread.lead) throw Error("STALE");
      if (thread.owner && thread.owner !== u) throw Error("FORBIDDEN");
      thread.lead = t.id;
      t.history.push(
        log + "Gắn hội thoại " + thread.source + " · " + thread.id,
      );
      stopFor(m, t.id, "Khách nhắn lại", now);
      break;
    }
    case "restore": {
      director();
      const item = m.settings[c.index];
      if (!item) throw Error("INVALID");
      m.settings.unshift({ ...item });
      break;
    }
  }
  m.trail.unshift(log + c.kind + ("id" in c ? " · " + c.id : ""));
}
