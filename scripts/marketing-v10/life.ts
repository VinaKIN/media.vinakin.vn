import { receiptDate } from "./period";
import { touch, type Capture, type Action } from "./life-schema";
export * from "./life-schema";
import { responseDeadline } from "../../lib/web/rules";
import {
  phoneKey,
  goodPhone,
  goodEmail,
  fields,
  guess,
  inspectRows,
  norm,
} from "./ui/imports/logic";
import { owners } from "./ui/logic";
import {
  roleOf,
  seller,
  office,
  routeLead,
  localMoment,
  type Ticket,
  type Review,
  type Seat,
} from "./operations";
import { stopFor } from "./desk";
import { applyTask, stopEmails, type Marketing } from "./suite";

export type Hold = {
  id: string;
  at: number;
  by: string;
  input: Capture | (Extract<import("./spec").Task, { kind: "capture" }> & { source: string });
  matches: string[];
  reason: string;
  result?: string;
};
type Channel = (typeof touch)[number];
export type Life = {
  by: string;
  device: string;
  segment: string;
  at: number;
  note: string;
  expected: string;
  request: boolean;
  ads: boolean;
  oa?: boolean;
  channels?: Channel[];
  proof: string;
  territory?: string;
  ledgerState?: string;
  ledgerBuy?: boolean;
  ledgerDelivery?: boolean;
  bought?: number;
  delivered?: number;
  warranty?: number;
  cycle?: number;
  quoted?: number;
  repeated?: boolean;
  done: string[];
  runs: {
    at: number;
    due: number;
    status: string;
    kind: string;
    channel: Channel;
    reason: string;
    sent?: number;
  }[];
};
const day = 86400000;
const blank = (at: number): Life => ({
  by: "",
  device: "",
  segment: "",
  at,
  note: "",
  expected: "",
  request: false,
  ads: false,
  proof: "",
  done: [],
  runs: [],
});
export function lateAcceptance(t: Ticket, now: number) {
  return (
    t.stage === 4 &&
    t.assignedAt !== undefined &&
    now >= responseDeadline(new Date(t.assignedAt), 120).getTime()
  );
}
export function reminders(t: Ticket, now: number) {
  const a = t.life,
    result: string[] = [];
  if (lateAcceptance(t, now)) result.push("QLKD · Quá 2 giờ chưa nhận");
  if (t.rework) result.push("Cần bổ sung · "+t.rework.note);
  else if (t.stage < 4)
    result.push(
      a?.territory
        ? "QLKD · Ngoài vùng"
        : !t.interest
          ? "Thiếu nhu cầu"
          : !t.place.region
            ? "Thiếu địa bàn"
            : "Chờ phân loại",
    );
  if (t.stage === 5 && !t.callAt && !a?.bought && !a?.request)
    result.push("Chưa có hẹn tiếp theo");
  if (a?.quoted && !a.bought && !t.callAt)
    result.push("Báo giá chưa có kết quả");
  if (a?.delivered) {
    if (!a.done.includes("Đã hỏi thăm")) result.push("Hỏi thăm sau giao");
    if (
      a.warranty &&
      now >= a.warranty &&
      !a.done.includes("Hoàn tất nhắc bảo hành")
    )
      result.push("Nhắc bảo hành");
    if (
      a.segment === "Đại lý" &&
      a.cycle &&
      now > a.delivered + 1.5 * a.cycle * day &&
      !a.done.includes("Đã nhắc mua lại")
    )
      result.push("Đến kỳ mua lại");
  }
  return result;
}

export function lifeSummary(rows: Ticket[], sales: Marketing["sales"]) {
  const paid = new Set(sales.map((x) => x.lead));
  const buyers = new Set(
    rows
      .filter((t) => paid.has(t.id) || t.life?.bought)
      .map((t) => t.contactId),
  );
  const seen = new Set(
    rows
      .filter((t) => t.respondedAt || t.stage === 6 || t.life?.quoted)
      .map((t) => t.contactId),
  );
  const count = new Map<string, number>();
  return new Map(
    [...rows].reverse().map((t) => {
      const previous = count.get(t.contactId) ?? 0;
      count.set(t.contactId, previous + 1);
      const a = t.life;
      const phase = a?.repeated
        ? 7
        : a?.delivered
          ? 6
          : paid.has(t.id) || a?.bought
            ? 5
            : t.stage >= 4
              ? 4
              : t.stage >= 2
                ? 3
                : 2;
      return [
        t.id,
        {
          phase,
          another: previous > 0,
          history: buyers.has(t.contactId)
            ? "Đã mua"
            : seen.has(t.contactId)
              ? "Đã liên hệ chưa mua"
              : "Mới hoàn toàn",
        },
      ];
    }),
  );
}
export function careGate(
  s: Pick<Review, "marketing" | "leads">,
  t: Ticket,
  channel: Channel | "Ads",
  now: number,
) {
  const m = s.marketing,
    a = t.life;
  if (
    m.stopped.includes(t.contactId) ||
    ("email" in s &&
      s.email &&
      typeof s.email === "object" &&
      "optOut" in s.email &&
      Array.isArray(s.email.optOut) &&
      s.email.optOut.includes(t.contactId))
  )
    return "Đã rút đồng ý";
  if (!a?.request) return "Chờ Sale yêu cầu";
  if (a.territory || t.stage < 4 || t.referral || t.callAt)
    return "Chờ xác minh";
  if (channel === "Ads") return a.ads ? "" : "Chưa đồng ý quảng cáo";
  const grant = channel === "Zalo OA" ? a.oa : m.grants[t.contactId]?.[channel];
  const approved = a.by && a.channels
    ? grant !== false && a.channels.includes(channel) && !!a.proof
    : grant;
  if (
    !approved &&
    !(approved === undefined && channel === "Email" && t.intake?.consent)
  )
    return "Thiếu đồng ý theo kênh";
  if (
    channel === "Email"
      ? !goodEmail(t.intake?.email ?? "")
      : !goodPhone(t.intake?.phone ?? "")
  )
    return "Thiếu liên hệ phù hợp";
  if (
    s.leads.some(
      (x) =>
        x.contactId === t.contactId &&
        x.life?.runs.some((r) => r.sent && now - r.sent < day),
    )
  )
    return "Đã gửi trong 24 giờ";
  return "";
}
export function pause(s: Review, t: Ticket, reason: string, now: number) {
  stopEmails(s, t.contactId);
  for (const x of s.leads)
    if (x.contactId === t.contactId) {
      stopFor(s.marketing, x.id, reason, now);
      if (x.life) {
        x.life.request = false;
        for (const r of x.life.runs)
          if (r.status === "Chờ") {
            r.status = "Đã dừng";
            r.reason = reason;
          }
      }
    }
}
// Đơn nhập qua vinakin.sales.v1 chỉ tạo mốc chăm sóc sau khi đã đối chiếu.
export function syncLedger(s: Review, now: number) {
  const ledger = s.marketing.desk?.ledger;
  if (!ledger) return;
  for (const t of s.leads) {
    const linked = ledger.filter((r) => r.ticket === t.id);
    if (!linked.length) continue;
    const active = linked.filter((r) => r.state !== "Đã hủy");
    const delivered = active.filter((r) => r.state === "Đã giao");
    const a = (t.life ??= blank(now));
    const status = JSON.stringify(linked.map((r) => [r.order, r.state]));
    if (a.ledgerState === status) continue;
    a.ledgerState = status;
    pause(s, t, "Đối soát đơn", now);
    if (active.length && !a.bought) {
      a.bought = now;
      a.ledgerBuy = true;
    }
    if (delivered.length && !a.delivered) {
      a.delivered = now;
      a.ledgerDelivery = true;
      a.done = [];
    }
    if (!active.length && a.ledgerBuy) {
      delete a.bought;
      delete a.ledgerBuy;
    }
    if (!delivered.length && a.ledgerDelivery) {
      delete a.delivered;
      delete a.ledgerDelivery;
    }
    t.history.push(
      localMoment(now) +
        " · Đối soát Kinh doanh · " +
        active.length +
        " đơn hiệu lực · " +
        delivered.length +
        " đã giao",
    );
  }
}
export function advanceCare(s: Review, now: number) {
  let changed = false;
  for (const t of s.leads)
    for (const r of t.life?.runs ?? []) {
      if (r.status !== "Chờ") continue;
      const reason = careGate(s, t, r.channel, now);
      if (!reason && now < r.due) continue;
      const hour = new Date(now + 7 * 3600000).getUTCHours();
      if (!reason && (hour < 8 || hour >= 20)) continue;
      changed = true;
      r.reason = reason;
      r.status = reason ? "Đã chặn" : "Đã gửi thử";
      if (!reason) r.sent = now;
      t.history.push(
        localMoment(now) + " · " + r.channel + " · " + r.status + " " + reason,
      );
    }
  return changed;
}
function receive(s: Review, u: Seat, c: Capture, now: number) {
  if (roleOf(u) !== "Sale") throw Error("FORBIDDEN");
  if (
    !(c.phone || c.email) ||
    (c.phone && !goodPhone(c.phone)) ||
    (c.email && !goodEmail(c.email)) ||
    ((c.channels.length || c.ads) && !c.proof) ||
    c.channels.some((k) => (k === "Email" ? !c.email : !c.phone))
  )
    throw Error("INVALID");
  const matches = s.leads.filter(
    (t) =>
      t.intake &&
      ((c.phone && phoneKey(t.intake.phone) === phoneKey(c.phone)) ||
        (c.email && t.intake.email.toLowerCase() === c.email.toLowerCase())),
  );
  const original = matches.find((t) => owners.includes(t.owner)) ?? matches[0];
  const conflict = matches.some(
    (t) =>
      t.contactId !== original.contactId ||
      !!(
        c.phone &&
        t.intake?.phone &&
        phoneKey(c.phone) !== phoneKey(t.intake.phone)
      ) ||
      !!(
        c.email &&
        t.intake?.email &&
        c.email.toLowerCase() !== t.intake.email.toLowerCase()
      ),
  );
  const same = matches.some(
    (t) =>
      norm(t.brand) === norm(c.brand) &&
      norm(t.interest) === norm(c.interest) &&
      norm(t.place.project) === norm(c.place.project) &&
      norm(t.place.region) === norm(c.place.region),
  );
  const by = seller(u);
  if (conflict || same) {
    (s.holds ??= []).unshift({
      id: "XS-" + ++s.serial,
      at: now,
      by,
      input: c,
      matches: matches.map((t) => t.id),
      reason: conflict ? "Xung đột liên hệ" : "Nghi trùng nhu cầu",
    });
    return;
  }
  const place = {
    ...c.place,
    kind:
      c.segment === "Đại lý"
        ? ("Điểm kinh doanh" as const)
        : ("Công trình" as const),
  };
  const area = routeLead(
    place,
    original && owners.includes(original.owner) ? original.owner : "",
  );
  const outside =
    !original?.owner || !owners.includes(original.owner)
      ? area.owner && area.owner !== by
        ? area.owner
        : ""
      : "";
  const ready = !!(c.interest && area.owner && !outside);
  const h = fields.map((f) => f[1]);
  const [intake] = inspectRows(
    [
      h,
      fields.map(([k]) =>
        k === "name"
          ? c.name
          : k === "phone"
            ? c.phone
            : k === "email"
              ? c.email
              : "",
      ),
    ],
    guess(h),
    new Map(),
  );
  const id = "SL-" + String(++s.serial).padStart(5, "0");
  const basis =
    outside && c.interest
      ? "Chờ QLKD xác minh địa bàn"
      : !ready
        ? "Marketing trực ca · dự phòng trưởng nhóm"
        : area.basis;
  const t: Ticket = {
    id,
    contactId: original?.contactId ?? id,
    name: c.name,
    firstSource: original?.firstSource ?? original?.source ?? c.source,
    source: c.source,
    brand: c.brand,
    interest: c.interest,
    ...receiptDate(now),
    intake: {
      ...intake,
      name: c.name,
      phone: phoneKey(c.phone),
      email: c.email.toLowerCase(),
      interest: c.interest,
      source: c.source,
      brand: c.brand,
      issues: [],
      duplicate: false,
      consent: false,
    },
    place,
    region: c.place.region || "Chưa có địa bàn",
    nearby: area.nearby,
    stage: ready ? 4 : 3,
    owner: ready ? area.owner : "Chờ phân công",
    assignedAt: ready ? now : undefined,
    basis,
    due: responseDeadline(new Date(now)).getTime(),
    late: false,
    points: 0,
    history: [localMoment(now) + " · " + by + " · " + c.source + " · " + basis],
    life: {
      ...blank(now),
      by,
      device: c.device,
      segment: c.segment,
      note: c.note,
      expected: c.expected,
      territory: c.interest ? outside : "",
      request: c.request && (!original || area.owner === by),
      ads: c.ads,
      oa: c.channels.includes("Zalo OA"),
      channels: c.channels,
      proof: c.proof,
    },
  };
  // Căn cứ của Sale gắn với nhu cầu này, không tự cấp cho cả liên hệ.
  s.leads.unshift(t);
}
export const areaVisible = (t: Ticket, u: Seat) =>
  !!t.life?.territory &&
  roleOf(u) === "QLKD" &&
  office(t.life.territory) === (u === "QLKD" ? 1 : 2);
export function actLife(s: Review, u: Seat, c: Action, now: number,
  resolveOwner?: import("../../lib/crm/marketing-owner").ResolveOwner) {
  if (c.op === "capture") return receive(s, u, c, now);
  const manager = u === "Marketing" || u === "Giám đốc";
  if (c.op === "audience") {
    if (!manager) throw Error("FORBIDDEN");
    // Kiểm tra toàn bộ nhóm trước khi lập lịch, một phiếu cho mỗi liên hệ.
    const list = new Map(s.leads.map((t) => [t.id, t]));
    const used = new Set<string>();
    for (const id of c.ids) {
      const r = list.get(id);
      if (!r?.life || careGate(s, r, c.channel, now)) throw Error("NO_CONSENT");
      if (
        used.has(r.contactId) ||
        s.leads.some(
          (x) =>
            x.contactId === r.contactId &&
            x.life?.runs.some((run) => run.status === "Chờ"),
        )
      )
        throw Error("CONFLICT");
      used.add(r.contactId);
    }
    for (const id of c.ids)
      actLife(
        s,
        u,
        { op: "nurture", id, kind: c.kind, channel: c.channel, delay: c.delay },
        now,
      );
    return;
  }
  if (c.op === "reconcile") {
    const h = s.holds?.find((x) => x.id === c.id);
    if (!manager || !h || !h.matches.includes(c.match))
      throw Error("FORBIDDEN");
    if (h.result) throw Error("STALE");
    const t = s.leads.find((x) => x.id === c.match);
    if (!t) throw Error("INVALID");
    if ("kind" in h.input) {
      applyTask(s, u, h.input, now, resolveOwner, t);
    }
    h.result = t.id + " · " + c.note;
    t.history.push(
      localMoment(now) +
        " · " +
        u +
        " xác minh " +
        h.id +
        " · " +
        h.input.source +
        " · " +
        c.note,
    );
    return;
  }
  const t = s.leads.find((x) => x.id === c.id);
  if (!t) throw Error("FORBIDDEN");
  if (c.op === "resolveArea") {
    if (!areaVisible(t, u) || !t.life?.territory) throw Error("FORBIDDEN");
    if (!t.interest) throw Error("MISSING");
    t.owner = t.life.territory;
    t.life.territory = "";
    t.stage = 4;
    t.assignedAt = now;
    t.due = responseDeadline(new Date(now)).getTime();
    t.basis = "QLKD duyệt theo địa bàn";
    t.history.push(localMoment(now) + " · " + t.basis + " · " + t.owner);
    return;
  }
  const sale = roleOf(u) === "Sale" && t.owner === seller(u) && t.stage >= 4;
  if (c.op === "nurture") {
    if (!manager) throw Error("FORBIDDEN");
    if (!t.life || careGate(s, t, c.channel, now)) throw Error("NO_CONSENT");
    if (
      s.leads.some(
        (x) =>
          x.contactId === t.contactId &&
          x.life?.runs.some((r) => r.status === "Chờ"),
      )
    )
      throw Error("CONFLICT");
    t.life.runs.push({
      at: now,
      due: now + c.delay * 60000,
      channel: c.channel,
      kind: c.kind,
      status: "Chờ",
      reason: "",
    });
    t.history.push(localMoment(now) + " · Hẹn " + c.channel + " · " + c.kind);
    return;
  }
  if (!sale && !(manager && ["Rút đồng ý", "Khách phản hồi"].includes(c.event)))
    throw Error("FORBIDDEN");
  const a = (t.life ??= blank(now));
  const event = c.event;
  if (event === "Nhờ chăm sóc") {
    if (t.referral || s.marketing.stopped.includes(t.contactId))
      throw Error("NO_CONSENT");
    a.request = true;
  } else if (
    event === "Đã hỏi thăm" ||
    event === "Hoàn tất nhắc bảo hành" ||
    event === "Đã nhắc mua lại"
  ) {
    if (!a.delivered || a.done.includes(event)) throw Error("STALE");
    a.done.push(event);
  } else {
    if (event === "Rút đồng ý" && !s.marketing.stopped.includes(t.contactId))
      s.marketing.stopped.push(t.contactId);
    if (event === "Đã báo giá") a.quoted = now;
    if (event === "Đã mua" || event === "Tái mua" || event === "Đã giao hàng") {
      if (t.stage < 5) throw Error("STALE");
      a.bought ??= now;
      if (event === "Đã giao hàng") {
        if (a.delivered) throw Error("STALE");
        a.delivered = now;
        a.warranty = c.warranty;
        a.cycle = c.cycle;
      }
    }
    if (event === "Tái mua" || event === "Giới thiệu khách") a.repeated = true;
    pause(s, t, event, now);
  }
  t.history.push(localMoment(now) + " · " + seller(u) + " · " + event);
}
