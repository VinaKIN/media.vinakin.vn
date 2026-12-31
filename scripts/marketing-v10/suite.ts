import { duplicateCheck, type Origin, type Media, type SeoRow } from "./editorial";
import {advanceCare} from "./life";
import { type Desk, advanceDesk, trigger } from "./desk";
import { advanceEmail } from "../email-hub/engine";
import { z } from "zod";
import { changeSchedule, responses, schedule } from "./cadence";
import {
  command,
  routeLead,
  routingKey,
  dispatch,
  time,
  type Review,
  type Ticket,
  type Seat,
} from "./operations";
import { norm, products } from "./ui/logic";
import { goodEmail, phoneKey, goodPhone, categories } from "./ui/imports/logic";
import { design, type Art } from "./ui/creative/studio";
import { readTemplate } from "./ui/creative/templates";

import {
  surfaces,
  type Task,
  type channels,
  type rule,
  type spend,
} from "./spec";
export type { Task } from "./spec";
type TaskOf<K extends Task["kind"]> = Extract<Task, { kind: K }>;
export type Channel = (typeof channels)[number];
type Rule = z.infer<typeof rule>;
type Post = Omit<TaskOf<"post">, "kind"> & {
  sourceId?: string;
  previous?: Origin;
  id: string;
  author: Seat;
  status: string;
  reason: string;
  due: number;
  reach: number;
  clicks: number;
};
type Job = {
  id: string;
  lead: string;
  version: number;
  campaign: string;
  due: number;
  timeout: number;
  status: string;
  sent?: number;
  template: Art;
  clickOnly?: boolean;
};
type Thread = {
  owner?: Seat;
  transfer?: Seat;
  id: string;
  name: string;
  source: string;
  lead?: string;
  messages: { dir: string; body: string; at: number }[];
};
type Batch = TaskOf<"batch"> & {
  id: string;
  target: string[];
  due: number;
  status: string;
  sent: string[];
  blocked: number;
  series?: string;
  occurrence?: number;
  opened?: string[];
  clicked?: string[];
};
export const mediaChannels=["Facebook","Zalo OA","TikTok","Website","Nhóm Zalo","Email","SMS Brandname"];
export function composeVariants(title:string,answer:string){
 return mediaChannels.map((channel,i)=>({channel,body:[title+" — "+answer+"\nNhắn tin để nhận tư vấn.", "Kính gửi quý khách,\n"+title+"\n"+answer, "Mở đầu · "+title+"\nLời dẫn · "+answer+"\nKết · Đặt lịch xem mẫu.", title+"\n\n"+answer+"\nĐăng ký nhận thông tin", "Anh chị đại lý cùng tham khảo "+title+"\n"+answer,"Chào anh chị,\n"+title+"\n"+answer+"\nTrân trọng, VinaKIN","VinaKIN · "+title+" · "+answer][i]}));
}
export type Marketing = {
  bundles?:{id:string;campaign:string;article:string;title:string;day:number;ids:string[]}[];
  postedByHand?:{post:string;channel:string;at:number;actor:Seat}[];
  desk?: Desk;
  seq: number;
  campaigns: { id: string; name: string; brand: string; budget: number }[];
  posts: Post[];
  media?: Media[];
  seoRows?: SeoRow[];
  costs: (z.infer<typeof spend> & { campaign: string; key?: string })[];
  sales: {
    lead: string;
    campaign: string;
    day: number;
    amount: number;
    source: string;
  }[];
  attribution: Record<string, string>;
  groups: (TaskOf<"group"> & { id: string })[];
  assets: { art: Art; id: string; campaign: string }[];
  links: TaskOf<"link">[];
  workflow: TaskOf<"workflow"> & { version: number };
  jobs: Job[];
  batches: Batch[];
  grants: Record<string, Partial<Record<Channel, boolean>>>;
  stopped: string[];
  weights: TaskOf<"points">;
  events: { lead: string; event: string; at: number; delta: number }[];
  threads: Thread[];
  settings: TaskOf<"config">[];
  steps: string[];
  trail: string[];
};
export function fresh(leads: Ticket[], at: number): Marketing {
  const campaigns = products.map((brand, i) => ({
    id: "C" + (i + 1),
    brand,
    name: [
      "GERTIO · Cửa mở toàn cảnh",
      "ROMADIO · Hẹn tại showroom",
      "PONZIO · Mặt dựng",
      "CMECH · Phụ kiện",
      "VinaKIN DOOR · Nhà mới",
    ][i],
    budget: (i + 2) * 10000000,
  }));
  const attribution = Object.fromEntries(
    leads.map((l) => [
      l.id,
      campaigns.find((c) => c.brand === l.brand)?.id ?? "C1",
    ]),
  );
  return {
    seq: 100,
    campaigns,
    attribution,
    sales: leads
      .filter((l) => l.stage === 6)
      .slice(0, 8)
      .map((l, i) => ({
        lead: l.id,
        campaign: attribution[l.id],
        day: l.day,
        amount: (12 + i) * 1000000,
        source: l.source,
      })),
    costs: campaigns.flatMap((c, i) => [
      {
        campaign: c.id,
        source: "Facebook",
        from: 1,
        to: 28,
        title: "Phân phối · " + c.brand,
        amount: (i + 1) * 1000000,
      },
      {
        campaign: c.id,
        source: "Website",
        from: 10,
        to: 20,
        title: "Sản xuất · " + c.brand,
        amount: 2200000,
      },
    ]),
    posts: campaigns.map((c, i) => ({
      campaign: c.id,
      id: "P" + i,
      title: c.name,
      body: "Đăng ký nhận mẫu và đặt lịch tư vấn tại showroom.",
      author: "Marketing",
      format: "Bài viết",
      channel: i % 2 ? "Zalo OA" : "Facebook",
      due: at - 86400000 * (i + 1),
      reason: "",
      status: "Đã đăng thử",
      reach: 2100 + i * 523,
      clicks: 67 + i * 18,
    })),
    groups: [],
    links: [],
    assets: surfaces.map((surface, i) => ({
      id: "A" + i,
      art: design(surface),
      campaign: "C1",
    })),
    workflow: {
      kind: "workflow",
      state: "Đang chạy",
      wait: 1,
      timeout: 20,
      version: 1,
    },
    jobs: [],
    batches: [],
    grants: {},
    stopped: [],
    events: [],
    weights: { kind: "points", submit: 20, open: 1, click: 3 },
    threads: ["Facebook", "Zalo OA"].map((source, i) => ({
      id: "H" + i,
      name: i ? "Đại lý An Lộc" : "Minh Thư",
      source,
      messages: [
        {
          dir: "Khách",
          body: i
            ? "Tôi muốn nhận catalogue cửa mới."
            : "Nhờ tư vấn hệ cửa mở toàn cảnh ở Đà Nẵng.",
          at,
        },
      ],
    })),
    settings: [],
    steps: [],
    trail: [],
  };
}
export const metrics = (sales: number, cost: number, orders: number) => ({
  roi: cost ? ((sales - cost) * 100) / cost : null,
  roas: cost ? sales / cost : null,
  aov: orders ? sales / orders : null,
});
export function tracked(raw: string, fields: Record<string, string>) {
  const url = new URL(raw);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw Error("INVALID");
  for (const [k, v] of Object.entries(fields))
    if (v.trim()) url.searchParams.set("utm_" + k, v.trim());
  return url.toString();
}
export function smsParts(body: string) {
  const a = [...body];
  const latin = a.every((c) => /^[\x20-\x7e\n\r]$/.test(c) && c !== "`");
  const n = latin
    ? a.reduce((x, c) => x + 1 + Number("^{}\\[~]|".includes(c)), 0)
    : body.length;
  return n === 0
    ? 0
    : n <= (latin ? 160 : 70)
      ? 1
      : Math.ceil(n / (latin ? 153 : 67));
}
export const score = (value: number, at: number, now: number) =>
  Math.round(
    value * 0.9 ** Math.floor(Math.max(0, now - at) / (30 * 86400000)),
  );
export function segment(
  t: { brand: string; region: string; points: number },
  r: Rule,
) {
  const list = [
    ...(r.brand ? [norm(r.brand) === norm(t.brand)] : []),
    ...(r.region ? [r.region === t.region] : []),
    ...(r.min ? [t.points >= r.min] : []),
  ];
  return (
    !list.length ||
    (r.join === "AND" ? list.every(Boolean) : list.some(Boolean))
  );
}
export function members(list: Ticket[], g?: Marketing["groups"][number]) {
  const unique = new Map<string, Ticket>();
  for (const r of list)
    if (
      !unique.has(r.contactId) &&
      (!g || (g.manual ? g.ids.includes(r.contactId) : segment(r, g.rule)))
    )
      unique.set(r.contactId, r);
  return [...unique.values()];
}
export function stopEmails(db: Review, contactId: string) {
  const ids = new Set(db.leads.filter(t => t.contactId === contactId).map(t => t.id));
  for (const job of db.marketing.jobs) {
    if (ids.has(job.lead) && (job.status === "Chờ gửi" || job.status === "Chờ tương tác"))
      job.status = "Đã chặn";
  }
}
export function allowed(m: Marketing, t: Ticket, channel: Channel) {
  // Tiếp nhận từ Sale dùng duy nhất luồng chăm sóc có yêu cầu và kiểm tra tần suất.
  if (t.life?.by || t.ownerReview) return false;
  const opt =
    m.grants[t.contactId]?.[channel] ??
    (channel === "Email" && !!t.intake?.consent);
  return (
    opt &&
    !m.stopped.includes(t.contactId) &&
    (channel === "Email"
      ? goodEmail(t.intake?.email ?? "")
      : goodPhone(t.intake?.phone ?? ""))
  );
}
export function allocated(
  row: z.infer<typeof spend>,
  from: number,
  to: number,
) {
  const days = row.to - row.from + 1;
  const part = (d: number) =>
    Math.round(
      (row.amount * Math.max(0, Math.min(days, d - row.from + 1))) / days,
    );
  return part(to) - part(from - 1);
}
function record(db: Review, t: Ticket, event: string, now: number, delta = 0) {
  const m = db.marketing;
  if (delta && m.events.some((e) => e.lead === t.id && e.event === event))
    delta = 0;
  if (delta) t.lastScoreAt = now;
  t.points = Math.min(100, Math.max(0, t.points + delta));
  m.events.unshift({ lead: t.id, event, at: now, delta });
  t.history.push(time(now) + " · " + event);
}
function hand(db: Review, t: Ticket, now: number) {
  if (t.ownerReview || t.stage >= 4 || t.rework || t.life?.territory || !t.interest) return;
  dispatch(db, "Marketing", { op: "assign", id: t.id, place: t.place }, now);
}
export function validSource(m:Marketing,post:string,now:number) {
 const set=m.bundles?.find(b=>b.ids.includes(post));
 return !set||!!m.desk?.library.some(a=>a.id===set.article&&a.status==="Đã duyệt"&&a.public&&a.expires>now&&a.brand===m.campaigns.find(x=>x.id===set.campaign)?.brand);
}
export function advance(db: Review, now: number) {
  const m = db.marketing;
  let changed = advanceDesk(db, now, allowed);
  if(advanceCare(db,now))changed=true;
  for (const t of db.leads)
    if (
      t.lastScoreAt !== undefined &&
      now >= t.lastScoreAt + 30 * 86400000 &&
      t.points
    ) {
      const before = t.points;
      t.points = score(before, t.lastScoreAt, now);
      t.lastScoreAt +=
        Math.floor((now - t.lastScoreAt) / (30 * 86400000)) * 30 * 86400000;
      t.history.push(
        time(now) +
          " · Điều chỉnh điểm theo thời gian · " +
          before +
          " → " +
          t.points,
      );
      changed = true;
    }
  const map = new Map(db.leads.map((t) => [t.id, t]));
  for (const p of m.posts)
    if (p.status === "Đã lên lịch" && p.due <= now) {
      if(validSource(m,p.id,now)) p.status = "Đã đăng thử";
      else {p.status="Bản nháp";p.reason="Nguồn đã bị thu hồi hoặc hết hạn";p.due=0}
      changed = true;
    }
  // Sau khi ngoại tuyến chỉ chạy kỳ đến hạn gần nhất của từng lịch.
  const latest = new Map<string, number>();
  for (const b of m.batches)
    if (b.series && b.status === "Chờ gửi" && b.due <= now)
      latest.set(b.series, Math.max(latest.get(b.series) ?? 0, b.due));
  for (const b of m.batches)
    if (b.status === "Chờ gửi" && b.due <= now) {
      if (b.series && latest.get(b.series) !== b.due) {
        b.status = "Đã bỏ qua";
        changed = true;
        continue;
      }
      for (const id of b.target) {
        const r = map.get(id);
        if (r && allowed(m, r, b.channel)) b.sent.push(id);
        else b.blocked++;
      }
      b.status = "Đã chạy thử";
      changed = true;
    }
  if (advanceEmail(db, now, routeLead)) changed = true;
  if (m.workflow.state !== "Đang chạy") return changed;
  for (const j of m.jobs) {
    const t = map.get(j.lead);
    if (!t || !["Chờ gửi", "Chờ tương tác"].includes(j.status)) continue;
    if (!allowed(m, t, "Email") || t.stage >= 5 || t.rework) {
      j.status = "Đã chặn";
      changed = true;
      continue;
    }
    if (j.due > now) continue;
    changed = true;
    if (j.status === "Chờ gửi") {
      j.sent = now;
      j.due = now + j.timeout * 60000;
      j.status = "Chờ tương tác";
      record(db, t, "Gửi thử · " + j.template.name, now);
    } else {
      j.status = "Hết thời gian";
      record(db, t, "Chưa tương tác · cần gọi lại", now);
      hand(db, t, now);
    }
  }
  return changed;
}
export function applyTask(
  db: Review, seat: Seat, c: Task, now: number,
  resolveOwner?: import("../../lib/crm/marketing-owner").ResolveOwner,
  verified?: Ticket,
) {
  if (seat !== "Giám đốc" && seat !== "Marketing") throw Error("FORBIDDEN");
  const m = db.marketing;
  const next = () => String(++m.seq);
  if ("campaign" in c && !m.campaigns.some((x) => x.id === c.campaign))
    throw Error("INVALID");
  const requireLead = (id: string) => {
    const l = db.leads.find((t) => t.id === id);
    if (!l) throw Error("FORBIDDEN");
    return l;
  };
  const done = (name: string) => {
    if (!m.steps.includes(name)) m.steps.push(name);
  };
  switch (c.kind) {
    case "bundle":{
      if(seat!=="Marketing")throw Error("FORBIDDEN");
      const brand=m.campaigns.find(x=>x.id===c.campaign)?.brand;
      const src=m.desk?.library.find(a=>a.id===c.article&&a.status==="Đã duyệt"&&a.public&&a.brand===brand&&a.expires>now);
      if(!src)throw Error("INVALID");
      const all=m.bundles??=[];
      if(all.some(x=>x.campaign===c.campaign&&x.day===c.day&&norm(x.title)===norm(c.title)))throw Error("DUPLICATE");
      const ids=composeVariants(c.title,src.answer).map(({channel,body})=>{
        const id="P"+next();
        m.posts.unshift({id,title:c.title,campaign:c.campaign,author:seat,channel,body,format:"Bài viết",reason:"",status:"Chờ duyệt",due:0,reach:0,clicks:0});
        return id
      });
      all.unshift({id:"B"+next(),campaign:c.campaign,article:src.id,title:c.title,day:c.day,ids});
      break;
    }
    case "approveSet":{
      if(seat!=="Giám đốc")throw Error("FORBIDDEN");
      const bundle=m.bundles?.find(b=>b.campaign===c.campaign&&b.ids.join(",")===c.ids.join(","));
      if(!bundle||!validSource(m,bundle.ids[0],now+c.minutes*60000))throw Error("STALE");
      const due=now+c.minutes*60000;
      const group=c.ids.map(id=>{const p=m.posts.find(x=>x.id===id&&x.campaign===c.campaign);
       if(!p||p.author===seat||p.status!=="Chờ duyệt")throw Error("STALE");
       if(m.posts.some(x=>x.status==="Đã lên lịch"&&x.channel===p.channel&&Math.floor(x.due/60000)===Math.floor(due/60000)))throw Error("TIME_CLASH");
       return p});
      for(const p of group){p.status=["Facebook","Zalo OA","TikTok","Website"].includes(p.channel)?"Đã lên lịch":"Đã duyệt";p.due=due}
      break
    }
    case "manualPost":{
      const post=m.posts.find(p=>p.id===c.id&&p.campaign===c.campaign);
      if(!post||!["Đã duyệt","Đã lên lịch","Đã đăng thử"].includes(post.status))throw Error("INVALID");
      if(!validSource(m,post.id,now))throw Error("STALE");
      if(m.bundles?.some(b=>b.ids.includes(post.id))&&post.channel!=="Nhóm Zalo")throw Error("INVALID");
      const manual=m.postedByHand??=[];
      if(manual.some(x=>x.post===post.id&&x.channel===c.channel))throw Error("DUPLICATE");
      manual.unshift({post:post.id,channel:c.channel,at:now,actor:seat});break
    }
    case "campaign":
      if (m.campaigns.some((x) => norm(x.name) === norm(c.name)))
        throw Error("DUPLICATE");
      m.campaigns.unshift({ ...c, id: "C" + next() });
      break;
    case "cost":
      if (c.rows.some((r) => r.to < r.from)) throw Error("INVALID");
      const keys = new Set(
        m.costs
          .filter((r) => r.campaign === c.campaign)
          .map((r) =>
            JSON.stringify([r.title, r.source, r.from, r.to, r.amount]),
          ),
      );
      for (const r of c.rows) {
        const key = JSON.stringify([r.title, r.source, r.from, r.to, r.amount]);
        if (keys.has(key)) throw Error("DUPLICATE");
        keys.add(key);
      }
      m.costs.unshift(...c.rows.map((r) => ({ ...r, campaign: c.campaign })));
      break;
    case "ads": {
      const key = c.source + "-" + c.campaign + "-28";
      if (!m.costs.some((r) => r.key === key))
        m.costs.unshift({
          campaign: c.campaign,
          title: "Quảng cáo thử · " + key,
          key,
          source: c.source,
          from: 28,
          to: 28,
          amount: c.source === "Meta" ? 450000 : 320000,
        });
      break;
    }
    case "import-content": {
      const check = duplicateCheck(m);
      for (const item of c.items) {
        if (check(item)) throw Error("DUPLICATE");
      }
      for (const item of c.items) {
        if (item.type === "image") (m.media ??= []).push({ ...item, id: "IMG" + next() });
        else if (item.type === "seo") (m.seoRows ??= []).push(item);
        else {
          const { sourceId, title, body, topic, keyword, channel, previous } = item;
          m.posts.unshift({
            id: "P" + next(), campaign: c.campaign, sourceId, title, body, topic, keyword, channel, previous,
            format: "Bài viết", author: seat, status: "Bản nháp",
            due: 0, clicks: 0, reach: 0, reason: "",
          });
        }
      }
      break;
    }
    case "post":
      if (c.mediaId && !m.media?.some(a => a.id === c.mediaId)) throw Error("INVALID");
      if (c.id) {
        const p = m.posts.find(
          (x) => x.id === c.id && x.campaign === c.campaign,
        );
        if (!p || p.status !== "Bản nháp" || p.author !== seat)
          throw Error("FORBIDDEN");
        if(m.bundles?.some(b=>b.ids.includes(p.id))&&p.channel!==c.channel)throw Error("INVALID");
        Object.assign(p, c);
        break;
      }
      m.posts.unshift({
        ...c,
        id: "P" + next(),
        author: seat,
        status: "Bản nháp",
        reason: "",
        due: 0,
        reach: 0,
        clicks: 0,
      });
      break;
    case "publish": {
      const p = m.posts.find((x) => x.id === c.id);
      if (!p) throw Error("INVALID");
      if(!validSource(m,p.id,now)&&c.action!=="Trả lại")throw Error("STALE");
      if(m.bundles?.some(b=>b.ids.includes(p.id))&&["Nhóm Zalo","SMS Brandname","Email"].includes(p.channel)&&["Đăng thử","Lên lịch"].includes(c.action)) throw Error("INVALID");
      if (
        c.action === "Trình duyệt" &&
        p.status === "Bản nháp" &&
        p.author !== "Giám đốc" && p.body.trim() && p.channel !== "Chưa chọn kênh"
      )
        p.status = "Chờ duyệt";
      else if (
        ["Duyệt", "Trả lại"].includes(c.action) &&
        p.status === "Chờ duyệt"
      ) {
        if (seat !== "Giám đốc" || p.author === seat) throw Error("FORBIDDEN");
        if (c.action === "Trả lại" && !c.reason) throw Error("INVALID");
        p.status = c.action === "Duyệt" ? "Đã duyệt" : "Bản nháp";
        p.reason = c.reason;
      } else if (
        p.status === "Đã duyệt" &&
        ["Đăng thử", "Lên lịch"].includes(c.action)
      ) {
        const due = c.at ?? now + c.minutes * 60000;
        if (c.action === "Lên lịch" && (due <= now || due > now + 43200 * 60000)) throw Error("INVALID");
        if (!validSource(m, p.id, due)) throw Error("STALE");
        if (
          c.action === "Lên lịch" &&
          m.posts.some(
            (x) =>
              x.status === "Đã lên lịch" &&
              x.channel === p.channel &&
              Math.floor(x.due / 60000) === Math.floor(due / 60000),
          )
        )
          throw Error("TIME_CLASH");
        p.due = c.action === "Đăng thử" ? now : due;
        p.status = "Đã lên lịch";
      } else throw Error("STALE");
      break;
    }
    case "art": {
      let art: Art;
      try {
        art = readTemplate(c.source, c.surface);
      } catch {
        throw Error("INVALID");
      }
      if (art.name.length > 150) throw Error("INVALID");
      m.assets.unshift({ art, id: "A" + next(), campaign: c.campaign });
      done(c.surface);
      break;
    }
    case "link":
      if (
        tracked(c.url, {}) !== c.url ||
        new URL(c.url).searchParams.get("utm_source") !== c.source
      )
        throw Error("INVALID");
      if (m.links.some((l) => l.url === c.url)) throw Error("DUPLICATE");
      m.links.unshift(c);
      done("link");
      break;
    case "capture": {
      const art = m.assets.find(
        (a) => a.id === c.asset && a.campaign === c.campaign,
      )?.art;
      if (
        c.asset &&
        (!art ||
          !["Form", "Landing page"].includes(art.surface) ||
          (art.requirePhone && !c.phone) ||
          (art.requireMail && !c.email))
      )
        throw Error("INVALID");
      const thread = m.threads.find((t) => t.id === c.thread);
      if (thread?.owner && thread.owner !== seat) throw Error("FORBIDDEN");
      if (c.thread && (!thread || thread.lead)) throw Error("STALE");
      const link = m.links.find(
        (l) => l.url === c.url && l.campaign === c.campaign,
      );
      if (
        (c.url && !link) ||
        !categories.includes(c.interest) ||
        (c.opt && !goodEmail(c.email))
      )
        throw Error("INVALID");
      const medium =
        thread?.source === "Chatbot"
          ? "Website"
          : (thread?.source ?? link?.source ?? c.medium);
      const place = {
        region: c.region,
        ward: c.ward,
        kind: c.addressKind ?? ("Công trình" as const),
        project: c.project,
      };
      const entry = {
        name: c.name,
        phone: c.phone,
        email: c.email,
        interest: c.interest,
        brand: c.brand,
        source: medium,
        opt: c.opt ? "Có" : "Không",
        proof: c.opt ? "Biểu mẫu thử v1 · " + time(now) : "",
      };
      const add = command.parse({
        op: "add",
        entries: [entry],
        place,
        queue: true,
      });
      const found = db.leads.filter(
        (t) =>
          (c.phone && phoneKey(t.intake?.phone ?? "") === phoneKey(c.phone)) ||
          (c.email && t.intake?.email.toLowerCase() === c.email.toLowerCase()),
      );
      const known = verified ?? found[0];
      const email = c.email.trim().toLowerCase(), phone = phoneKey(c.phone);
      const old = known?.intake;
      const different = !!old && (
        (email && old.email.toLowerCase() !== email) ||
        (phone && phoneKey(old.phone) !== phone)
      );
      // Hai định danh trỏ hai khách hoặc thay giá trị đã có: không tự ghép.
      if (new Set(found.map(t => t.contactId)).size > 1 ||
          (verified && !found.includes(verified)) ||
          (different && old && ((email && old.email && old.email.toLowerCase() !== email) ||
            (phone && old.phone && phoneKey(old.phone) !== phone)))) throw Error("CONFLICT");
      if (different && !verified) {
        const pending = db.holds ??= [];
        if (!pending.some(h => !h.result && "kind" in h.input &&
            h.input.email.toLowerCase() === email && phoneKey(h.input.phone) === phone &&
            h.input.campaign === c.campaign && h.input.brand === c.brand &&
            h.input.interest === c.interest && norm(h.input.project) === norm(c.project) &&
            h.input.region === c.region && h.input.ward === c.ward &&
            h.input.addressKind === c.addressKind && h.input.thread === c.thread)) {
          pending.unshift({
            id: "XS-" + ++db.serial, at: now, by: seat, input: { ...c, source: medium },
            matches: found.map(t => t.id), reason: "Xác minh liên hệ bổ sung",
          });
        }
        return;
      }
      const same = verified && db.leads.find(t =>
        t.contactId === verified.contactId && routingKey(t, t.place) === routingKey(c, place)
      );
      if (same?.intake) {
        const details = same.intake;
        if ((email && details.email && details.email.toLowerCase() !== email) ||
            (phone && details.phone && phoneKey(details.phone) !== phone)) throw Error("CONFLICT");
        const owner = resolveOwner?.({ phone: phone || details.phone, email: email || details.email });
        if (owner === null || (owner && same.stage >= 4 && owner !== same.owner)) throw Error("CONFLICT");
        details.phone ||= phone;
        details.email ||= email;
        if (c.opt && !same.life?.by) {
          details.opt = entry.opt;
          details.proof = entry.proof;
          details.consent = !same.contactId.startsWith("TN-");
        }
        if (thread) thread.lead = same.id;
        same.history.push(time(now) + " · Bổ sung liên hệ · " + medium);
        return;
      }
      if (known)
        dispatch(
          db,
          seat,
          {
            op: "need",
            id: known.id,
            interest: c.interest,
            brand: c.brand,
            place,
          },
          now,
          resolveOwner && (contact => resolveOwner({
            email: email || contact.email, phone: phone || contact.phone,
          })),
        );
      else dispatch(db, seat, add, now, resolveOwner);
      const t = db.leads[0];
      if (t.intake) {
        t.intake.source = medium;
        if (verified) {
          t.intake.phone ||= phone;
          t.intake.email ||= email;
        }
        if (c.opt) {
          t.intake.opt = entry.opt;
          // Liên hệ TN của bộ mẫu chưa được xác minh, chỉ lưu căn cứ để đối chiếu.
          t.intake.consent = !known?.contactId.startsWith("TN-");
          t.intake.proof = entry.proof;
          t.history.push("Đồng ý Email · " + entry.proof);
        }
      }
      for (const x of c.extra ?? []) t.history.push(x.label + " · " + x.value);
      if (c.share && !thread && place.kind === "Công trình") {
        t.shareProof =
          "Biểu mẫu " +
          (c.asset || "web") +
          " · Đồng ý riêng cho đại lý · " +
          time(now);
        t.history.push(t.shareProof);
      }
      t.source = medium;
      t.firstSource = known?.firstSource ?? known?.source ?? medium;
      m.attribution[t.id] = c.campaign;
      if (thread) thread.lead = t.id;
      else if (!t.ownerReview) trigger(m, t.id, "Nhận Form", now);
      record(
        db,
        t,
        "Tiếp nhận · " + medium + (thread ? " · " + thread.source + " · " + thread.id : "") + (link ? " · " + link.url : ""),
        now,
        m.weights.submit,
      );
      const mail = m.assets.find(
        (a) => a.campaign === c.campaign && a.art.surface === "Email",
      );
      const group = m.groups.find((g) => g.id === m.workflow.audience);
      const matches =
        !m.workflow.audience || (group && members([t], group).length > 0);
      if (
        !known && !t.ownerReview &&
        !m.desk?.runs.some((r) => r.lead === t.id) &&
        matches &&
        m.workflow.state === "Đang chạy" &&
        mail &&
        allowed(m, t, "Email")
      ) {
        m.jobs.unshift({
          id: "W" + next(),
          lead: t.id,
          version: m.workflow.version,
          campaign: c.campaign,
          due: now + m.workflow.wait * 60000,
          timeout: m.workflow.timeout,
          status: "Chờ gửi",
          template: mail.art,
          clickOnly: m.workflow.trigger === "Nhấp liên kết",
        });
      }
      // Q92: phân công và đồng ý nhận email là hai quyết định độc lập.
      done("capture");
      if (link) done("tracking");
      break;
    }
    case "group":
      if (m.groups.some((g) => norm(g.name) === norm(c.name)))
        throw Error("DUPLICATE");
      if (
        c.manual &&
        (!c.ids.length ||
          c.ids.some((id) => !db.leads.some((t) => t.contactId === id)))
      )
        throw Error("INVALID");
      m.groups.unshift({ ...c, id: "G" + next() });
      done("group");
      break;
    case "consent": {
      const t = requireLead(c.id);
      const grants = (m.grants[t.contactId] ??= {});
      grants[c.channel] = c.grant;
      if (c.channel === "Email" && !c.grant) stopEmails(db, t.contactId);
      record(
        db,
        t,
        (c.grant ? "Đồng ý " : "Hủy nhận ") + c.channel + " · " + c.proof,
        now,
      );
      break;
    }
    case "signal": {
      const t = requireLead(c.id);
      if (c.event === "Hủy nhận") {
        (m.grants[t.contactId] ??= {}).Email = false;
        stopEmails(db, t.contactId);
      }
      if (c.event === "Dừng chăm sóc") {
        if (!c.reason) throw Error("INVALID");
        if (!m.stopped.includes(t.contactId)) m.stopped.push(t.contactId);
      }
      if (c.event === "Chăm sóc lại")
        m.stopped = m.stopped.filter((id) => id !== t.contactId);
      const isTouch = c.event === "Nhấp liên kết" || c.event === "Mở thư";
      const job = m.jobs.find(
        (x) => x.lead === t.id && x.status === "Chờ tương tác",
      );
      if (
        isTouch &&
        (!job ||
          now >= job.due ||
          m.workflow.state !== "Đang chạy" ||
          !allowed(m, t, "Email"))
      )
        throw Error("STALE");
      record(
        db,
        t,
        c.event + (c.reason ? " · " + c.reason : ""),
        now,
        c.event === "Mở thư"
          ? m.weights.open
          : c.event === "Nhấp liên kết"
            ? m.weights.click
            : 0,
      );
      if (isTouch && job && (!job.clickOnly || c.event === "Nhấp liên kết")) {
        job.status = "Hoàn tất";
        hand(db, t, now);
      }
      break;
    }
    case "workflow":
      if (c.audience && !m.groups.some((g) => g.id === c.audience))
        throw Error("INVALID");
      m.workflow = { ...c, version: m.workflow.version + 1 };
      if (c.state === "Đã dừng")
        for (const j of m.jobs)
          if (["Chờ gửi", "Chờ tương tác"].includes(j.status))
            j.status = "Đã chặn";
      if (c.state === "Đang chạy") done("workflow");
      break;
    case "batch": {
      if (
        (c.channel !== "Email" && (c.alternate || c.repeat)) ||
        (c.alternate && norm(c.title) === norm(c.alternate))
      )
        throw Error("INVALID");
      const g = m.groups.find((g) => g.id === c.group);
      if (
        (c.group && !g) ||
        (c.channel === "Email" && !c.asset) ||
        (c.asset &&
          !m.assets.some(
            (a) =>
              a.id === c.asset &&
              a.art.surface === "Email" &&
              a.campaign === c.campaign,
          ))
      )
        throw Error("INVALID");
      if (
        m.batches.some(
          (b) =>
            b.campaign === c.campaign &&
            b.channel === c.channel &&
            norm(b.title) === norm(c.title),
        )
      )
        throw Error("DUPLICATE");
      const ids = members(db.leads, g)
        .filter((t) => allowed(m, t, c.channel))
        .map((t) => t.id);
      if (!ids.length) throw Error("NO_CONSENT");
      if (c.alternate && ids.length < 2) throw Error("INVALID");
      m.batches.unshift(...schedule(c, ids, now, "B" + next()));
      break;
    }
    case "response": {
      const b = m.batches.find((row) => row.id === c.id);
      if (!b) throw Error("STALE");
      responses(b, c.lead, c.action);
      break;
    }
    case "schedule": {
      changeSchedule(m.batches, c, now);
      break;
    }
    case "cancel": {
      const b = m.batches.find((b) => b.id === c.id && b.status === "Chờ gửi");
      if (!b) throw Error("STALE");
      b.status = "Đã dừng";
      break;
    }
    case "inbound":
      m.threads.unshift({
        id: "H" + next(),
        name: c.name,
        source: c.source,
        messages: [{ dir: "Khách", body: c.body, at: now }],
      });
      break;
    case "shift": {
      const t = m.threads.find((t) => t.id === c.id);
      if (!t) throw Error("INVALID");
      if (c.action === "Nhận trực" && !t.owner) t.owner = seat;
      else if (
        c.action === "Chuyển ca" &&
        t.owner === seat &&
        !t.transfer &&
        c.note
      )
        t.transfer = seat === "Marketing" ? "Giám đốc" : "Marketing";
      else if (c.action === "Nhận ca" && t.transfer === seat) {
        t.owner = seat;
        delete t.transfer;
      } else if (c.action === "Hủy chuyển" && t.owner === seat && t.transfer)
        delete t.transfer;
      else throw Error("STALE");
      t.messages.push({
        dir: "Nội bộ",
        body: seat + " · " + c.action + (c.note ? " · " + c.note : ""),
        at: now,
      });
      break;
    }
    case "message": {
      const t = m.threads.find((t) => t.id === c.id);
      if (!t) throw Error("INVALID");
      if (t.owner && t.owner !== seat && !c.internal) throw Error("FORBIDDEN");
      t.messages.push({
        dir: c.internal ? "Nội bộ" : "Trả lời thử",
        body: c.body,
        at: now,
      });
      break;
    }
    case "points":
      m.weights = c;
      done("score");
      break;
    case "config":
      if (c.name === "Người gửi" && !goodEmail(c.body)) throw Error("INVALID");
      m.settings.unshift(c);
      if (c.name === "Người gửi") done("sender");
      break;
    case "read":
      done(c.page);
      break;
  }
  m.trail.unshift(time(now) + " · " + seat + " · " + c.kind);
  advance(db, now);
}
