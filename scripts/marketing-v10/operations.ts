import { receiptDate } from "./period";
import {actions} from "./life-schema"
import { syncLedger, actLife, pause, areaVisible, type Life, type Hold } from "./life";
import { deskCommand, manage, advanceDesk, stopFor } from "./desk";
import { allowed } from "./suite";
import {
  emailAction,
  initialEmail,
  handleEmail,
  type Hub,
} from "../email-hub/engine";
import { task } from "./spec";
import { advance, applyTask, fresh, type Marketing } from "./suite";
import { z } from "zod";
import { responseDeadline } from "../../lib/web/rules";
import {
  start,
  rows,
  owners,
  regions,
  actors,
  brands,
  team,
  faults,
  access,
  norm,
  type User,
  type Lead,
  type State,
  type Brand,
} from "./ui/logic";
import {
  goodPhone,
  phoneKey,
  goodEmail,
  fields,
  inspectRows,
  guess,
  type Lead as Contact,
} from "./ui/imports/logic";

export const seats = [
  ...team,
  "Huy",
  "Bảo Trâm",
  "Hoàng Anh",
  "Khánh Vy",
  "QLKD 2",
] as const;
export type Seat = (typeof seats)[number];
export const roleOf = (u: Seat): User =>
  u === "Huy"
    ? "Marketing"
    : u === "QLKD 2"
      ? "QLKD"
      : (team.find((t) => t === u) ?? "Sale");
export const seller = (u: Seat) => (u === "Sale" ? owners[0] : u);
export const seatName = (u: Seat) =>
  roleOf(u) === "Sale"
    ? "Sale · " + seller(u)
    : u === "QLKD"
      ? "QLKD · Đội 1"
      : u === "QLKD 2"
        ? "QLKD · Đội 2"
        : u;
export const office = (owner: string) =>
  owners.indexOf(owner) < 0 ? 0 : owners.indexOf(owner) < 2 ? 1 : 2;
import { clockStart } from "../../shared/shell/marketing-data";
export { clockStart };
export const time = (at: number) =>
  new Date(at + 7 * 3600000).toISOString().slice(11, 19);
const field = z.string().trim().max(240);
const required = field.min(1);
const address = z.strictObject({
  region: field,
  ward: field,
  kind: z.enum(["Công trình", "Điểm kinh doanh"]),
  project: field,
});
export type Place = z.infer<typeof address>;
export const empty: Place = {
  region: "",
  ward: "",
  kind: "Công trình",
  project: "",
};
export const wards: Record<string, Record<string, string>> = {
  "Đà Nẵng": { "Hải Châu": owners[1], "Sơn Trà": owners[0] },
  "Hà Nội": { "Tây Hồ": owners[3], "Ba Đình": owners[2] },
  "Hồ Chí Minh": { "Bến Thành": owners[1] },
};
export const province = [0, 2, 0, 3, 2, 1];
export function provinceName(name: string) {
  const key = norm(name).replace(/^(tinh|thanh pho|tp) /, "");
  if (["hcm", "tphcm", "ho chi minh"].includes(key)) return "Hồ Chí Minh";
  return regions.find(x => norm(x) === key) ?? name.trim();
}
export function routeLead(p: Place, existing = "") {
  const region = provinceName(p.region);
  const district = Object.entries(wards[region] ?? {}).find(
    ([x]) => norm(x) === norm(p.ward),
  )?.[1];
  const local = district ?? owners[province[regions.indexOf(region)]] ?? "";
  return {
    owner: existing || local,
    nearby: existing && existing !== local ? local : "",
    basis: existing
      ? "Giữ người phụ trách khách"
      : district
        ? "Theo xã/phường"
        : local
          ? "Theo tỉnh/thành"
          : region ? "Chưa có tuyến, chờ phân công" : "Chờ bổ sung địa bàn",
  };
}
export const entry = z
  .strictObject({
    name: field,
    last: field.optional(),
    company: field.optional(),
    office: field.optional(),
    region: field.optional(),
    prefix: field.optional(),
    job: field.optional(),
    product: field.optional(),
    proof: field.optional(),
    opt: field.optional(),
    brand: required,
    interest: required,
    phone: field,
    email: field,
    source: required,
  })
  .refine(
    (l) =>
      !!(l.phone || l.email) &&
      (!l.phone || goodPhone(l.phone)) &&
      (!l.email || goodEmail(l.email)),
  );
const id = required;
const appointment = z.int().positive().max(253402275599000);
export function localMoment(ts: number) {
  const iso = new Date(ts + 7 * 3600000).toISOString();
  return (
    iso.slice(11, 16) + " · " + iso.slice(0, 10).split("-").reverse().join("/")
  );
}
export const command = z.discriminatedUnion("op", [
  ...actions,
  z.strictObject({ op: z.literal("email"), action: emailAction }),
  z.strictObject({ op: z.literal("desk"), action: deskCommand }),
  z.strictObject({
    op: z.literal("add"),
    entries: z.array(entry).min(1).max(12000),
    place: address,
    queue: z.boolean(),
  }),
  z.strictObject({
    op: z.literal("need"),
    id,
    place: address,
    interest: required,
    brand: required,
  }),
  z.strictObject({
    op: z.literal("assign"),
    id,
    place: address,
    supplement: required.optional(),
  }),
  z.strictObject({ op: z.literal("return"), id, note: required }),
  z.strictObject({ op: z.literal("confirmCall"), id, note: required }),
  z.strictObject({
    op: z.enum(["refer", "redirect", "revoke", "ackDealer"]),
    id,
  }),
  z.strictObject({ op: z.literal("take"), id }),
  z.strictObject({
    op: z.literal("reply"),
    id,
    note: required,
    nextAt: appointment.optional(),
  }),
  z.strictObject({
    op: z.literal("follow"),
    id,
    note: required,
    expected: appointment,
    nextAt: appointment.optional(),
  }),
  z.strictObject({
    op: z.literal("step"),
    brand: z.enum(brands),
    step: z.int().min(0).max(6),
    fault: z.enum(faults),
  }),
  z.strictObject({ op: z.literal("round") }),
  z.strictObject({ op: z.literal("clock"), day: z.literal(true).optional() }),
  z.strictObject({ op: z.literal("marketing"), task }),
]);
export type Command = z.infer<typeof command>;
export const envelope = z.strictObject({
  version: z.int().positive(),
  key: z.uuid(),
  cmd: command,
});
export const switchSeat = z.strictObject({ seat: z.enum(seats) });
export type Ticket = Lead & {
  life?: Life;
  rework?: { note: string; from: string };
  ownerReview?: boolean;
  assignedAt?: number;
  acceptedAt?: number;
  respondedAt?: number;
  shareProof?: string;
  phoneProof?: string;
  referral?: {
    dealer: string;
    sentAt: number;
    accepted?: number;
    prior: string[];
  };
  lastScoreAt?: number;
  contactId: string;
  firstSource?: string;
  place: Place;
  basis: string;
  nearby: string;
  due: number;
  history: string[];
};
export type Review = {
  holds?: Hold[];
  email?: Hub;
  marketing: Marketing;
  flow: State;
  leads: Ticket[];
  serial: number;
  minutes: number;
  version: number;
  began: number;
};
export function initial(began = clockStart): Review {
  const leads: Ticket[] = rows(start(), "Giám đốc").map((r, i) => ({
    ...r,
    contactId: r.id,
    place: { ...empty, region: r.region },
    basis: r.stage >= 4 ? "Phụ trách hiện tại" : "Đang phân loại",
    nearby: "",
    owner: r.stage >= 4 ? r.owner : "Chờ phân công",
    history: ["Tiếp nhận · " + r.source],
    due: r.late
      ? clockStart - 60000
      : responseDeadline(new Date(clockStart)).getTime(),
    intake: sampleContact(r, i),
  }));
  return {
    flow: start(),
    serial: 0,
    minutes: 0,
    version: 1,
    began,
    leads,
    marketing: fresh(leads, clockStart),
  };
}
function sampleContact(r: Lead, i: number) {
  const h = fields.map((f) => f[1]);
  const [item] = inspectRows(
    [
      h,
      fields.map(([key]) =>
        key === "email"
          ? "mau" + i + "@example.test"
          : key === "name"
            ? r.name
            : key === "interest"
              ? "Cửa nhôm kính"
              : "",
      ),
    ],
    guess(h),
    new Map(),
  );
  return { ...item, brand: r.brand, source: r.source, interest: r.interest };
}
export const nowFor = (s: Review, wall: number) =>
  clockStart + Math.max(0, wall - s.began) + s.minutes * 60000;
export const dayMs = 86400000;
export const dealerLate = (r: Ticket, now: number) =>
  !!r.referral &&
  r.referral.accepted === undefined &&
  now >= r.referral.sentAt + dayMs;
export function work(r: Ticket, now: number) {
  return {
    ...r,
    late:
      dealerLate(r, now) ||
      (r.callAt !== undefined ? r.callAt < now : r.stage < 6 && r.due < now),
  };
}
export function alarms(r: Ticket, now: number) {
  if (r.rework)
    return work(r, now).late ? ["Quá hạn", "Cần bổ sung"] : ["Cần bổ sung"];
  const a = [
    r.callAt !== undefined
      ? "Hẹn gọi lại"
      : r.stage < 4
        ? r.place.region
          ? "Chờ bàn giao"
          : "Thiếu địa bàn"
        : r.stage === 4
          ? "Chờ Sale nhận"
          : "Chưa ghi phản hồi",
  ];
  if (r.stage === 6 && !r.callAt) a.length = 0;
  if (r.referral && !r.referral.accepted)
    a.push(dealerLate(r, now) ? "Cần chuyển đại lý" : "Chờ đại lý");
  if (work(r, now).late) a.unshift("Quá hạn");
  return a;
}
function visible(u: Seat, r: Lead) {
  const role = roleOf(u);
  if (role === "Marketing" || role === "Giám đốc") return true;
  if (r.stage < 4) return false;
  if (role === "Sale") return r.owner === seller(u);
  return role === "QLKD" && office(r.owner) === (u === "QLKD" ? 1 : 2);
}
export function canPortal(u: Seat) {
  return team.some((r) => r === u);
}
export function view(s: Review, u: Seat, now: number) {
  const role = roleOf(u);
  const flow = canPortal(u)
    ? { ...s.flow, log: access(role, "logs") ? s.flow.log : [] }
    : start(s.flow.round);
  const portalRows = rows(flow, role).filter((r) => r.ref && visible(u, r));
  const data: Lead[] = [
    ...s.leads.filter((r) => visible(u, r) || areaVisible(r,u)).map((r) => work(r, now)),
    ...portalRows,
  ].sort((a, b) => Number(!!b.ref) - Number(!!a.ref));
  return {
    holds: manager(u) ? s.holds ?? [] : [],
    version: s.version,
    seat: u,
    now,
    data,
    flow,
    marketing: manager(u) ? s.marketing : null,
    email: manager(u) || u === "Huy" ? (s.email ?? initialEmail(s)) : null,
    emailSources:
      u === "Huy"
        ? {
            campaigns: s.marketing.campaigns,
            posts: s.marketing.posts.filter((p) =>
              ["Đã duyệt", "Đã lên lịch", "Đã đăng thử"].includes(p.status),
            ),
            grants: s.marketing.grants,
            stopped: s.marketing.stopped,
          }
        : null,
    emailTasks: (s.email?.tasks ?? []).filter((task) =>
      s.leads.some((t) => t.id === task.lead && visible(u, t)),
    ),
  };
}
export type Snapshot = ReturnType<typeof view>;
export function requireStep(u: Seat, flow: State, b: Brand, i: number) {
  const a = actors[i];
  if (
    !canPortal(u) ||
    !(
      a === u ||
      (a === "Cổng" && ["Marketing", "Giám đốc", "Quản trị"].includes(u)) ||
      (a === "Hệ thống" && ["Giám đốc", "Quản trị"].includes(u))
    )
  )
    throw Error("FORBIDDEN");
  if (flow.cases[b].step !== i) throw Error("STALE");
  return a;
}
const manager = (u: Seat) => u === "Marketing" || u === "Giám đốc";
export const routingKey = (r: Pick<Lead, "brand" | "interest">, p: Place) =>
  JSON.stringify(
    [r.brand, r.interest, p.project, p.kind, p.region, p.ward].map(norm),
  );
export function dispatch(s: Review, u: Seat, c: Command, now: number,
  resolveOwner?: import("../../lib/crm/marketing-owner").ResolveOwner) {
  if(c.op==="audience"||c.op==="capture"||c.op==="life"||c.op==="nurture"||c.op==="reconcile"||c.op==="resolveArea")return actLife(s,u,c,now,resolveOwner);
  if (c.op === "email") return handleEmail(s, u, c.action, now, routeLead);
  if (u === "Huy") throw Error("FORBIDDEN");
  const history = (msg: string) =>
    time(now) + " · " + seatName(u) + " · " + msg;
  if (c.op === "desk") {
    manage(s, u, c.action, now);
    if(c.action.kind==="import"||c.action.kind==="match")syncLedger(s,now);
    advanceDesk(s, now, allowed);
    return;
  }
  if (c.op === "marketing") return applyTask(s, u, c.task, now, resolveOwner);
  if (c.op === "clock") {
    if (u !== "Giám đốc") throw Error("FORBIDDEN");
    const delta = c.day ? 1440 : 31;
    s.minutes += delta;
    advance(s, now + delta * 60000);
    return;
  }
  if (c.op === "step" || c.op === "round") throw Error("INVALID");
  const original =
    c.op !== "add"
      ? s.leads.find((r) => r.id === c.id && visible(u, r))
      : undefined;
  if (c.op === "return") {
    if (!original || roleOf(u) !== "Sale") throw Error("FORBIDDEN");
    if (![4, 5].includes(original.stage) || original.referral)
      throw Error("STALE");
    original.rework = { note: c.note, from: original.owner };
    original.stage = 3;
    stopFor(s.marketing, original.id, "Cần bổ sung", now);
    original.history.push(history("Trả về Marketing · " + c.note));
    return;
  }
  if (
    c.op === "confirmCall" ||
    c.op === "refer" ||
    c.op === "redirect" ||
    c.op === "revoke" ||
    c.op === "ackDealer"
  ) {
    if (!original || roleOf(u) !== "Sale" || original.stage < 5)
      throw Error("FORBIDDEN");
    const t = original,
      prev = t.referral;
    if (c.op === "revoke") {
      delete t.shareProof;
      delete t.phoneProof;
      delete t.referral;
      t.history.push(history("Thu hồi chia sẻ với đại lý"));
      return;
    }
    if (!t.shareProof || t.place.kind !== "Công trình") throw Error("NO_SHARE");
    if (c.op === "confirmCall") {
      if (prev) throw Error("STALE");
      t.phoneProof = c.note;
      t.history.push(history("Xác nhận qua cuộc gọi · " + c.note));
      return;
    }
    if (!t.phoneProof || !regions.includes(t.region)) throw Error("NO_SHARE");
    if (c.op === "ackDealer") {
      if (!prev || prev.accepted || dealerLate(t, now)) throw Error("STALE");
      prev.accepted = now;
      t.history.push(history("Ghi nhận phản hồi · " + prev.dealer));
      return;
    }
    if (c.op === "redirect" ? !dealerLate(t, now) : !!prev)
      throw Error("STALE");
    const prior = prev ? [...prev.prior, prev.dealer] : [];
    // Danh sách mô phỏng riêng theo địa bàn, không truyền dữ liệu ra cổng.
    const dealer = ["Thiên Lam", "An Phú", "Việt An"]
      .map((name) => name + " · " + t.region)
      .find((name) => !prior.includes(name));
    if (!dealer) throw Error("NO_DEALER");
    t.referral = { dealer, prior, sentAt: now };
    t.history.push(history("Chuyển thử cho đại lý · " + dealer));
    return;
  }
  if (c.op === "take" || c.op === "reply" || c.op === "follow") {
    if (!original || roleOf(u) !== "Sale") throw Error("FORBIDDEN");
    if (c.op === "take") {
      if (original.stage !== 4) throw Error("STALE");
      pause(s,original,"Sale đã nhận",now);
      original.stage = 5;
      original.acceptedAt = now;
      original.history.push(history("Đã nhận"));
      return;
    }
    if (
      c.op === "follow"
        ? original.stage !== 6 || c.expected !== original.callAt
        : original.stage !== 5
    )
      throw Error("STALE");
    if (
      c.nextAt !== undefined &&
      (c.nextAt <= now || c.nextAt === original.callAt)
    )
      throw Error("INVALID");
    const action =
      c.op === "reply"
        ? "Đã liên hệ"
        : c.nextAt
          ? "Đổi lịch"
          : "Hoàn tất cuộc hẹn";
    original.stage = 6;
    pause(s,original,"Sale đã liên hệ",now);
    original.respondedAt ??= now;
    if (c.nextAt !== undefined) original.callAt = c.nextAt;
    else delete original.callAt;
    original.history.push(
      history(
        action +
          " · " +
          c.note +
          (c.nextAt ? " · Hẹn " + localMoment(c.nextAt) : ""),
      ),
    );
    return;
  }
  if (!manager(u)) throw Error("FORBIDDEN");
  if (!("place" in c)) throw Error("INVALID");
  const place = c.place;
  function placeTicket(t: Ticket, keep: string, send: boolean, place: Place) {
    const previous = send && t.intake ? resolveOwner?.(t.intake) : undefined;
    if (t.ownerReview && !resolveOwner) throw Error("CONFLICT");
    const conflict = previous === null || (!!previous && (!owners.includes(previous) || (!!keep && previous !== keep)));
    const m = conflict ? { owner: "", nearby: "", basis: "Chờ đối chiếu khách cũ và người phụ trách" }
      : routeLead(place, previous || keep);
    t.ownerReview = conflict;
    t.place = place;
    t.region = place.region || "Chưa có địa bàn";
    t.nearby = m.nearby;
    t.basis = m.basis;
    const hand = send && !!m.owner;
    t.owner = hand ? m.owner : send ? "Chờ phân công" : "Chưa phân công";
    if (hand) {
      t.assignedAt = now;
      delete t.acceptedAt;
      t.due = responseDeadline(new Date(now)).getTime();
    }
    t.stage = hand ? 4 : send ? 3 : 0;
    t.history.push(
      history(
        hand
          ? "Giao " + t.owner + " · " + m.basis
          : send
            ? m.basis
            : "Lưu tại Marketing",
      ),
    );
  }
  function knownOwner(t: Ticket) {
    return (
      s.leads.find(
        (r) => r.contactId === t.contactId && (r.stage >= 4 || r.rework),
      )?.owner ?? ""
    );
  }
  if (c.op === "assign") {
    if (!original || original.stage >= 4) throw Error("STALE");
    if(original.life?.territory) throw Error("FORBIDDEN");
    if(!original.interest && !c.supplement) throw Error("MISSING");
    if(!original.interest && c.supplement){original.interest=c.supplement;if(original.intake)original.intake.interest=c.supplement;}
    if(original.life?.by&&!knownOwner(original)){
      const target=routeLead(place).owner;
      if(target&&target!==original.life.by){original.life.territory=target;original.place=place;original.region=place.region;original.basis="Chờ QLKD xác minh địa bàn";original.history.push(history(original.basis));return}
    }
    if (
      s.leads.some(
        (r) =>
          r !== original &&
          r.contactId === original.contactId &&
          routingKey(r, r.place) === routingKey(original, place),
      )
    )
      throw Error("DUPLICATE");
    if (original.rework && !c.supplement) throw Error("MISSING");
    if (c.supplement)
      original.history.push(history("Bổ sung · " + c.supplement));
    placeTicket(original, original.rework?.from ?? knownOwner(original), true, place);
    delete original.rework;
    return;
  }
  if (c.op === "need" && !original?.intake) throw Error("FORBIDDEN");
  const existing = new Map<string, Ticket>();
  for (const r of s.leads) {
    if (r.intake?.phone) existing.set(phoneKey(r.intake.phone), r);
    if (r.intake?.email) existing.set(r.intake.email.toLowerCase(), r);
  }
  const contacts: Contact[] = [];
  if (c.op === "need" && original?.intake) {
    if (
      s.leads.some(
        (r) =>
          r.contactId === original.contactId &&
          routingKey(r, r.place) === routingKey(c, place),
      )
    )
      throw Error("DUPLICATE");
    contacts.push({
      ...original.intake, brand: c.brand, interest: c.interest,
      opt: "Không", proof: "", consent: false,
    });
  } else if (c.op === "add") {
    const h = fields.map((f) => f[1]);
    const items = inspectRows(
      [h, ...c.entries.map((e) => fields.map(([k]) => e[k] || ""))],
      guess(h),
      new Map(),
    );
    for (const e of items) {
      if (
        e.duplicate ||
        existing.has(e.email.toLowerCase()) ||
        existing.has(phoneKey(e.phone))
      )
        throw Error("DUPLICATE");
      if (e.issues.length) throw Error("INVALID");
      contacts.push(e);
    }
  }
  const known = original ? knownOwner(original) : "";
  const fresh = contacts.map((e) => {
    const contactId = original?.contactId ?? "LH-" + (s.serial + 1);
    const t: Ticket = {
      id: "NK-" + String(++s.serial).padStart(5, "0"),
      contactId,
      place,
      region: "",
      owner: "",
      basis: "",
      nearby: "",
      due: responseDeadline(new Date(now)).getTime(),
      intake: e,
      name:
        [e.last, e.name].filter(Boolean).join(" ") || e.company || contactId,
      stage: 0,
      ...receiptDate(now),
      points: 0,
      interest: e.interest,
      brand: e.brand,
      firstSource: original?.firstSource ?? original?.source ?? e.source ?? "Website",
      source: e.source || "Website",
      late: false,
      history: [history(original ? "Nhu cầu mới" : "Tiếp nhận")],
    };
    const address = c.op === "add" && e.region ? { ...place, region: provinceName(e.region), ward: "" } : place;
    placeTicket(t, known ?? "", c.op === "need" || c.queue, address);
    return t;
  });
  if (original && s.marketing.attribution[original.id])
    for (const r of fresh)
      s.marketing.attribution[r.id] = s.marketing.attribution[original.id];
  s.leads.unshift(...fresh);
}
