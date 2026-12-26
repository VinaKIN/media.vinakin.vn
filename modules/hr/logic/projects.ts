import {
  JobSchema,
  SiteSchema,
  SegmentSchema,
  TeamSchema,
  type Book,
  type Command,
  type Segment,
  type Site,
  type Job,
} from "../types";
import { scheduleOn, mins, period, roleOf, visible, workday, type Day } from "./calendar";

export const activities = [
  "Bóc tách bản vẽ",
  "Khảo sát ô cửa",
  "Hỗ trợ đại lý",
  "Kiểm tra mặt dựng",
  "Soạn nhôm và phụ kiện",
  "Giao nhận",
  "Bảo hành",
  "Di chuyển",
  "Chờ bàn giao",
  "Công tác",
  "Làm việc tại văn phòng",
];
export function requireValue(value: unknown, message = "Không được thực hiện thao tác này."): asserts value {
  if (!value) throw Error(message);
}
export function siteFor(db: Book, code: string) {
  return db.sites?.find((p) => p.id === code);
}
export function activeSite(site: Site, day: string) {
  return site.from <= day && day <= site.to;
}
export function assigned(db: Book, employee: string, project: string, day: string) {
  return (
    db.jobs?.some((j) => j.employee === employee && j.project === project && j.day === day) ||
    db.forms.some(
      (f) =>
        f.employee === employee &&
        f.project === project &&
        f.from <= day &&
        f.to >= day &&
        f.kind === "CONG_TAC" &&
        f.status === "Đã duyệt",
    )
  );
}
export function visibleSites(db: Book, actor: string) {
  const role = roleOf(actor);
  return (db.sites ?? []).filter(
    (s) =>
      ["hr", "director", "manager"].includes(role) ||
      db.jobs?.some((j) => j.project === s.id && j.employee === actor) ||
      db.forms.some((f) => f.employee === actor && f.project === s.id && f.status === "Đã duyệt"),
  );
}
export function segmentMinutes(s: Segment) {
  return mins(s.end) - mins(s.start);
}
export function allocation(day: Day, segments: Segment[]) {
  const list = segments.filter((s) => s.employee === day.p.id && s.day === day.d);
  const used = list.reduce((sum, s) => sum + segmentMinutes(s), 0);
  const left = day.minutes - used;
  return {
    list,
    used,
    left,
    excess: used > 0 && left < 0,
    overlap: list.some((s, i) => list.slice(0, i).some((t) => t.start < s.end && s.start < t.end)),
  };
}
export function difference(db: Book, r: Day) {
  const x = db.comparisons?.find((v) => v.employee === r.p.id && v.day === r.d);
  if (!x) return;
  return { x, mismatch: x.start !== r.arrive || x.end !== r.depart };
}
export function anomalies(db: Book, r: Day, today: string) {
  const { excess, overlap } = allocation(r, db.segments ?? []);
  const issues = r.items.flatMap((v) => (db.reviews.some((t) => t.id === v.id && t.accept) ? [] : v.issues));
  const tags = new Set([...r.warnings, ...issues]);
  if (r.pending) tags.add("Chờ duyệt");
  if (r.missing) tags.add("Thiếu mốc Vào/Ra");
  if (r.late) tags.add("Đi muộn");
  if (r.early) tags.add("Về sớm");
  if (r.d === today && r.scheduled > r.leave && !r.arrive) tags.add("Chưa có mốc vào");
  if (overlap) tags.add("Trùng giờ");
  if (excess) tags.add(r.depart ? "Vượt giờ hợp lệ" : "Chờ mốc ra");
  if (difference(db, r)?.mismatch) tags.add("Lệch Excel");
  if (
    r.depart &&
    r.depart > (scheduleOn(db, r.p, r.d).short ? r.shift.sat : r.shift.end) &&
    !r.forms.some((f) => f.kind === "LAM_THEM" && f.status === "Đã duyệt")
  )
    tags.add("Ngoài ca chưa duyệt");
  return [...tags];
}
export function projectTotals(db: Book, rows: Day[]) {
  const keys = new Set(rows.map((r) => r.p.id + "/" + r.d));
  const match = (r: Job | Segment) => keys.has(r.employee + "/" + r.day);
  const jobs = (db.jobs ?? []).filter(match),
    segments = (db.segments ?? []).filter(match);
  return (db.sites ?? [])
    .map((site) => {
      const plans = jobs.filter((j) => j.project === site.id),
        logged = segments.filter((s) => s.project === site.id);
      const people = new Set([...plans, ...logged].map((v) => v.employee)).size;
      const planned = plans.reduce((n, j) => n + j.planned, 0),
        used = logged.reduce((n, s) => n + segmentMinutes(s), 0);
      return { site, people, planned, used, delta: used - planned, plans, logged };
    })
    .filter((t) => t.people);
}

export function applyProject(
  db: Book,
  c: Extract<Command, { action: "project" | "segment" | "team" | "job" }>,
  actor: string,
  today: string,
) {
  const role = roleOf(actor),
    hr = role === "hr",
    manager = role === "manager";
  const staff = visible(db, actor);
  if (c.action === "project") {
    requireValue(hr);
    const p = SiteSchema.parse(c.project);
    const sites = (db.sites ??= []);
    requireValue(!sites.some((s) => s.id !== p.id && s.qr === p.qr), "Mã QR trùng điểm khác.");
    const old = sites.find((s) => s.id === p.id);
    if (old) {
      requireValue(
        !db.punches.some((v) => v.project === p.id) && !db.jobs?.some((v) => v.project === p.id),
        "Điểm đã sử dụng. Tạo mã mới để giữ lịch sử.",
      );
      Object.assign(old, p);
    } else sites.push(p);
    return;
  }
  if (c.action === "team") {
    requireValue(hr);
    const team = TeamSchema.parse(c.team);
    requireValue(
      team.members.length &&
        team.members.every((id) => staff.some((p) => p.id === id)) &&
        new Set(team.members).size === team.members.length,
      "Kiểm tra mã hoặc thành viên lặp.",
    );
    db.teams = [...(db.teams ?? []).filter((t) => t.id !== team.id), team];
    return;
  }
  const entry = c.action === "job" ? JobSchema.parse(c.job) : SegmentSchema.parse(c.segment);
  const { employee, project, day } = entry;
  requireValue(c.action === "job" ? hr || manager : hr || actor === employee);
  const person = staff.find((p) => p.id === employee);
  requireValue(person, "Nhân viên không có trong phạm vi.");
  requireValue(!db.periods[period(day)], "Kỳ đang xác nhận hoặc đã khóa.");
  const site = siteFor(db, project);
  requireValue(
    site && activeSite(site, day) && day >= person.joined,
    "Kiểm tra mã công trình, ngày hiệu lực và ngày vào làm.",
  );
  if ("planned" in entry) {
    const jobs = (db.jobs ??= []);
    const previous = jobs.find((j) => j.id === entry.id);
    requireValue(
      !previous || (previous.employee === employee && previous.day === day && previous.project === project),
      "Mã phân công đã thuộc lịch khác.",
    );
    requireValue(
      !jobs.some(
        (j) =>
          j.id !== entry.id &&
          j.employee === employee &&
          j.day === day &&
          j.project === project &&
          j.item === entry.item,
      ),
      "Đã phân công hạng mục này.",
    );
    requireValue(
      !previous ||
        !db.segments?.some((s) => s.employee === employee && s.project === project && s.day === day),
      "Đã ghi giờ, giữ nguyên kế hoạch.",
    );
    db.jobs = [...jobs.filter((j) => j.id !== entry.id), entry];
    return;
  }
  requireValue(
    day <= today && assigned(db, employee, project, day),
    "Chọn công trình đã được phân công và ngày không ở tương lai.",
  );
  const tasks =
    db.jobs?.filter((j) => j.employee === employee && j.project === project && j.day === day) ?? [];
  requireValue(
    !tasks.length || tasks.some((j) => j.item === entry.item),
    "Hạng mục chưa có trong phân công.",
  );
  const list = (db.segments ??= []);
  const prev = list.find((s) => s.id === entry.id);
  requireValue(
    !prev || (prev.employee === employee && prev.day === day),
    "Mã phân bổ thuộc ngày hoặc nhân viên khác.",
  );
  const r = workday(db, person, day, today),
    { shift, short } = scheduleOn(db, person, day);
  const others = list.filter((s) => s.id !== entry.id);
  const a = allocation(r, [...others, entry]);
  requireValue(!a.overlap, "Trùng giờ đã phân bổ trong ngày.");
  requireValue(
    !!r.arrive && !!r.depart && r.arrive <= entry.start && entry.end <= r.depart,
    "Khoảng giờ phải nằm trong cặp Vào/Ra hợp lệ.",
  );
  const end = short ? shift.sat : shift.end;
  requireValue(
    !a.excess &&
      entry.start >= shift.start &&
      entry.end <= end &&
      (shift.breakEnabled === false || !(entry.start < shift.resume && entry.end > shift.lunch)),
    "Vượt giờ hợp lệ hoặc trùng giờ nghỉ trưa. Hãy tách khoảng.",
  );
  db.segments = [...others, entry];
}
