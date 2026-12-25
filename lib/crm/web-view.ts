// What the screens say about people, dossiers and sites that came from a website.
import { list, type DB, type Role, type Row } from "./sales-model";
import { ensure, plus } from "./sales-calc";
import { reps } from "./presentation";
import {
  purposes,
  type Purpose,
  type Source,
  type forms,
} from "../web/contract";
import {
  assignLead,
  defaultHours,
  defaultResponseMinutes,
  defaultRetention,
  hasConsent,
  matchContacts,
  responseDeadline,
  responseRemaining,
  stageMismatch,
  stages,
  workingMinutes,
  type Stage,
} from "../web/rules";
import { duplicateSites, fold, type Reason } from "../web/sites";

export const sourceNames: Record<Source, string> = {
  gertio: "Gertio",
  romadio: "Romadio",
};
export const formNames: Record<(typeof forms)[number], string> = {
  contact: "Liên hệ",
  sample_box: "Hộp mẫu",
  showroom: "Hẹn showroom",
  documents: "Tài liệu kỹ thuật",
  drawing_consult: "Tư vấn bản vẽ",
  footer: "Chân trang",
  advice: "Nhận tư vấn",
};
export const partyNames: Record<string, string> = {
  homeowner: "Chủ nhà",
  architect: "Kiến trúc sư",
  interior_designer: "Thiết kế nội thất",
  engineer: "Kỹ sư",
  contractor: "Nhà thầu",
  dealer: "Đại lý",
  other: "Khác",
};
export const purposeNames: Record<Purpose, string> = {
  contact: "Liên hệ theo yêu cầu",
  drawing: "Dùng bản vẽ để tư vấn",
  dealer_notice: "Thông báo hạng và chính sách",
  marketing: "Quảng bá",
};
export const eventNames: Record<string, string> = {
  "lead.submitted": "Khách gửi biểu mẫu",
  "dealer.requested": "Đại lý xin tài khoản",
  "dossier.upserted": "Hồ sơ đại lý",
  "consent.changed": "Đổi sự đồng ý",
};
export const codeNames: Record<string, string> = {
  invalid_event: "Dữ liệu sai, web cần gửi lại",
  conflict: "Cùng mã sự kiện nhưng khác nội dung",
  unknown_dealer: "Mã đại lý trên web chưa gắn khách nào",
  unknown_stage: "Giai đoạn chưa có trong bộ chuẩn",
  unknown_subject: "Không tìm thấy phiếu hoặc đại lý",
};
export const stageLabel = (id: string) => {
  const s = stages.find((x) => x.id === id);
  return s ? (s.no ? s.no + " " : "") + s.label : "Chưa xếp";
};
export const defaultIntake: NonNullable<Row["intake"]> = {
  minutes: defaultResponseMinutes,
  start: defaultHours.start,
  end: defaultHours.end,
  days: defaultHours.days,
  areas: {
    [reps[0]]: ["Hải Phòng", "Quảng Ninh", "Hà Nội"],
    [reps[1]]: ["Đà Nẵng", "Huế"],
    [reps[2]]: ["TP.HCM", "Cần Thơ"],
    [reps[3]]: ["Hà Nội", "Bắc Ninh"],
  },
  leadMonths: defaultRetention.leadMonths,
  eraseDays: 30,
  stages: {},
};
export const intakeOf = (db: DB) => db.settings?.intake ?? defaultIntake;
export const hoursOf = (db: DB) => {
  const { start, end, days } = intakeOf(db);
  // Saturday afternoon is off for everyone (Q70).
  return { start, end, days, short: defaultHours.short };
};

// Whoever looks after the province and has the fewest new leads.
export const shareLead = (db: DB, province: string | undefined) =>
  assignLead(
    province,
    Object.entries(intakeOf(db).areas).map(([id, provinces]) => ({
      id,
      provinces,
      newLeads: list(db, "lead").filter(
        (r) => r.rep === id && r.status === "Mới",
      ).length,
    })),
  );

// The person asked not to be contacted any more. Never having asked is not that.
export const noContact = (r: Row) =>
  !!r.consents?.some((c) => c.purpose === "contact") &&
  !hasConsent(r.consents, "contact");
// Work whose whole point is to reach a person who asked not to be contacted.
export const callsOff = (db: DB, work: Row) =>
  ["Cuộc gọi", "Tin nhắn", "Lịch hẹn"].includes(work.group ?? "") &&
  [work.target, work.customer].some((id) => {
    const person = db[id ?? ""];
    return !!person && noContact(person);
  });
// One person on several records: the form, the dealer request, the customer.
export function samePerson(db: DB, r: Row) {
  const forms =
      r.kind === "lead"
        ? [r]
        : list(db, "lead").filter((x) => x.customer === r.id),
    asks = list(db, "request").filter(
      (x) => x.customer === r.id || forms.some((f) => f.id === x.target),
    ),
    clients = [...forms, ...asks].map((x) => db[x.customer ?? ""]);
  return [...new Set([...forms, ...asks, ...clients])].filter(
    (x) => x && x.id !== r.id,
  );
}
// The latest entry decides; within one instant a refusal wins.
export const withConsent = (
  r: Row,
  entry: NonNullable<Row["consents"]>[number],
): Row => ({ ...r, consents: [...(r.consents ?? []), entry] });
// Work still to be done for a lead; it goes with the lead.
export const openWork = (db: DB, lead: Row) =>
  list(db, "activity").filter(
    (w) => w.target === lead.id && w.status !== "Hoàn thành",
  );
export const noContactText =
  "Khách đã rút đồng ý liên hệ. Không gọi, nhắn tin hoặc gửi email cho khách.";

// Minutes of working time left before the first answer is due; negative when late.
export function answerDue(db: DB, r: Row, now: string) {
  if (
    !r.active ||
    !r.web ||
    r.web.responded ||
    r.status !== "Mới" ||
    noContact(r)
  )
    return undefined;
  const hours = hoursOf(db),
    deadline = responseDeadline(
      new Date(r.web.received),
      intakeOf(db).minutes,
      hours,
    );
  return responseRemaining(deadline, new Date(now), hours);
}
export const duration = (minutes: number) => {
  const n = Math.abs(minutes),
    h = Math.floor(n / 60),
    m = n % 60;
  return h ? h + " giờ" + (m ? " " + m + " phút" : "") : m + " phút";
};
export function answerText(db: DB, r: Row, now: string) {
  if (!r.web) return "—";
  if (r.web.responded)
    return (
      "Đã phản hồi sau " +
      duration(
        workingMinutes(
          new Date(r.web.received),
          new Date(r.web.responded),
          hoursOf(db),
        ),
      )
    );
  const left = answerDue(db, r, now);
  if (left === undefined) return noContact(r) ? "Đã rút đồng ý" : "—";
  return left < 0 ? "Quá " + duration(left) : "Còn " + duration(left);
}
export const answerState = (db: DB, r: Row, now: string) => {
  if (!r.web) return "Nhập tay";
  if (!r.active) return "Đã xóa dữ liệu";
  if (noContact(r)) return "Đã rút đồng ý";
  const left = answerDue(db, r, now);
  return left === undefined
    ? "Đã phản hồi"
    : left < 0
      ? "Quá hạn phản hồi"
      : "Còn hạn";
};

// Customers and contacts with the same phone or email. Nothing is merged here.
export function matches(db: DB, r: Row) {
  const people = [...list(db, "customer"), ...list(db, "contact")].filter(
    (p) => !p.mergedInto,
  );
  const ids = matchContacts(r, people).map((p) =>
    db[p.id].kind === "contact" ? db[p.id].customer! : p.id,
  );
  return [...new Set(ids)].map((id) => db[id]).filter(Boolean);
}
export const isTwin = (db: DB, r: Row) =>
  !!r.web && !r.customer && matches(db, r).length > 0;

export const consentState = (r: Row) =>
  purposes.map((purpose) => ({
    purpose,
    name: purposeNames[purpose],
    granted: hasConsent(r.consents ?? [], purpose),
    asked: !!r.consents?.some((c) => c.purpose === purpose),
  }));

// Dealers whose phone, email or name look like the request. Only a suggestion.
export function dealerMatches(db: DB, r: Row) {
  const close = new Set(matches(db, r).map((x) => x.id)),
    name = fold(r.name);
  return list(db, "customer")
    .filter((c) => c.active && !c.mergedInto)
    .map((c) => ({
      row: c,
      close:
        close.has(c.id) ||
        (name.length > 3 &&
          (fold(c.name).includes(name) || name.includes(fold(c.name)))),
    }))
    .sort((a, b) => Number(b.close) - Number(a.close));
}
export const dossierLate = (db: DB, r: Row, now: string) => {
  const deal = db[r.deal ?? ""];
  return (
    !!r.dossier?.stage &&
    deal?.status === "Đang mở" &&
    stageMismatch(
      r.dossier.stage as Stage,
      deal.step ?? 1,
      r.dossier.since,
      deal.entered ?? deal.date,
      new Date(now),
    )
  );
};
export const stepHint = (stage: string) => {
  const s = stages.find((x) => x.id === stage)?.steps ?? [];
  return s.length ? "bước " + s.join("–") : "không gợi ý";
};

export const siteTab = "Công trình";
export const siteKinds = [
  "Biệt thự",
  "Nhà phố",
  "Căn hộ",
  "Khách sạn",
  "Văn phòng",
  "Nhà xưởng",
];
export const siteSteps = [
  "Thiết kế",
  "Thi công thô",
  "Chuẩn bị lắp",
  "Đang lắp",
  "Hoàn thành",
];
export const followDays = 90;
export const siteState = (r: Row, today: string) =>
  r.status !== "Đang theo dõi"
    ? r.status
    : r.project!.until < today
      ? "Hết hạn theo dõi"
      : "Đang theo dõi";
const asSite = (r: Row) => ({
  id: r.id,
  name: r.name,
  province: r.city ?? "",
  address: r.address || undefined,
  ownerPhone: r.project?.ownerPhone || undefined,
});
export const reasonNames: Record<Reason, string> = {
  address: "cùng địa chỉ",
  name: "cùng tỉnh, tên gần giống",
  owner_phone: "cùng số điện thoại chủ nhà",
};
export type Twin = { id?: string; reasons: string[] };
// Reads every site, but tells a Sale only why: never whose it is or what it holds.
export function siteTwins(all: DB, r: Row, role: Role): Twin[] {
  if (r.status === "Dừng theo dõi") return [];
  const others = list(all, "site").filter((x) => x.status !== "Dừng theo dõi");
  return duplicateSites(asSite(r), others.map(asSite)).map((t) => ({
    id:
      role === "director" || role === "manager" || all[t.id].rep === r.rep
        ? t.id
        : undefined,
    reasons: t.reasons.map((x) => reasonNames[x]),
  }));
}
// Dossiers that look like this site: same dealer, or same province and a close name.
export const siteMatches = (db: DB, site: Row) =>
  list(db, "dossier")
    .filter((d) => !d.site)
    .map((d) => ({
      row: d,
      close:
        (!!site.project?.dealer && d.customer === site.project.dealer) ||
        duplicateSites(asSite(site), [
          { id: d.id, name: d.name, province: d.city ?? "" },
        ]).length > 0,
    }))
    .sort((a, b) => Number(b.close) - Number(a.close));
// Everything gathered under one site. A quote or order follows its deal.
export function siteFile(db: DB, site: string) {
  const deals = list(db, "deal").filter((d) => d.site === site),
    ids = new Set(deals.map((d) => d.id));
  const orders = list(db, "order").filter(
    (o) => o.site === site || ids.has(o.deal ?? ""),
  );
  const orderIds = new Set(orders.map((o) => o.id));
  return {
    dossiers: list(db, "dossier").filter((d) => d.site === site),
    deals,
    quotes: list(db, "quote").filter((q) => ids.has(q.deal ?? "")),
    orders,
    activities: list(db, "activity").filter(
      (a) => ids.has(a.deal ?? "") || orderIds.has(a.order ?? ""),
    ),
  };
}

// People whose data is due to be removed. Anyone with an order or debt stays.
export function dueErase(db: DB, today: string) {
  const months = intakeOf(db).leadMonths;
  return list(db, "lead").filter((r) => {
    if (!r.active || !r.web) return false;
    if (r.erase) return true;
    if (becameCustomer(db, r)) return false;
    const last = [
      r.web.received.slice(0, 10),
      ...list(db, "activity")
        .filter((a) => a.target === r.id)
        .map((a) => a.date),
    ]
      .sort()
      .at(-1)!;
    const limit = new Date(last);
    limit.setUTCMonth(limit.getUTCMonth() + months);
    return limit.toISOString().slice(0, 10) <= today && canErase(db, r);
  });
}
// From then on the customer file holds the person's name, not only this lead.
export const becameCustomer = (db: DB, r: Row) =>
  r.status === "Đã chuyển" ||
  list(db, "request").some((w) => w.target === r.id && !!w.customer);
export const becameCustomerText =
  "Phiếu đã thành khách hàng. Xử lý yêu cầu xóa theo hồ sơ khách hàng.";
export const erasingText =
  "Khách đã yêu cầu xóa dữ liệu, không chuyển thành khách hàng được.";
export const canErase = (db: DB, r: Row) =>
  !r.customer || !list(db, "order").some((o) => o.customer === r.customer);
export const eraseBy = (db: DB, today: string) =>
  plus(today, intakeOf(db).eraseDays);
export function checkIntake(x: NonNullable<Row["intake"]>) {
  ensure(x.end > x.start, "Giờ kết thúc phải sau giờ bắt đầu.");
  ensure(
    Object.keys(x.areas).every((n) => reps.includes(n)),
    "Nhân viên không hợp lệ.",
  );
}
