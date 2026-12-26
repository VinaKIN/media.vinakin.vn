import { initialLeave, blankHoliday, validateLeave } from "../leave-options";
import { validateOvertime, ratesFor, validateRates } from "../overtime-options";
import { OptionsSchema, type Options } from "../attendance-options";
import { PolicySchema, type Book, type Employee, type Regulation, type Edition } from "../types";
import { ancestors, effective, policyKeys, rulesOn, standardFor, type Rule } from "./rules";
import { dateAt, employed, endMonth, period, range, scheduleOn, shiftWindow, stamp } from "./schedule";
import { validateLayout } from "./columns";
import { validatePunctuality } from "../punctuality-options";
import { checkRules } from "../request-options";
import { kinds } from "../types";

function requireRule(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
const unique = (ids: string[]) => new Set(ids).size === ids.length;
export function validateOptions(db: Book, options: Options) {
  const o = OptionsSchema.parse(options);
  for (const sheet of ["summary", "detail"] as const)
    if (o.layouts[sheet]) validateLayout(sheet, o.layouts[sheet]);
  requireRule(o.web || o.phone, "Cần bật ít nhất một kênh chấm.");
  const site = (id: string) => db.sites?.some((x) => x.id === id);
  if (o.tablet) requireRule(site(o.tabletSite), "Chọn điểm đặt máy tính bảng.");
  requireRule(unique(o.targets.map((t) => t.by + "/" + t.key)), "Trùng đối tượng công chuẩn.");
  requireRule(unique(o.machines.map((m) => m.id)), "Trùng mã máy.");
  const ids = new Map(db.employees.map((p) => [p.code, p.id]));
  for (const m of o.machines) {
    requireRule(site(m.site), "Chọn địa điểm cho máy.");
    requireRule(unique(m.codes.map((c) => c.code)), "Trùng mã chấm trên cùng một máy.");
    for (const c of m.codes)
      if (c.employee && m.active) {
        requireRule(
          db.employees.some((p) => p.id === c.employee) &&
            (!ids.has(c.code) || ids.get(c.code) === c.employee),
          "Mã máy đã ghép với nhân viên khác hoặc sai nhân viên.",
        );
        ids.set(c.code, c.employee);
      }
  }
  for (const group of Object.values(o.methods)) {
    requireRule(
      group.units.every((id) => db.units?.some((u) => u.id === id)) &&
        group.people.every((id) => db.employees.some((p) => p.id === id)),
      "Kiểm tra phạm vi xác thực.",
    );
  }
  requireRule(
    unique(o.qrCodes.map((q) => q.site)) && o.qrCodes.every((q) => site(q.site)),
    "Điểm QR không hợp lệ hoặc trùng.",
  );
  return o;
}
export function recordRule(db: Book, c: Regulation, actor: string, at: string) {
  requireRule(
    Object.hasOwn(policyKeys, c.section) &&
      /^\d{4}-\d{2}-\d{2}$/.test(c.from) &&
      range(c.from, c.from).length,
    "Kiểm tra ngày hiệu lực và nhóm quy định.",
  );
  requireRule(c.unit ? db.units?.some((u) => u.id === c.unit) : !c.inherit, "Phạm vi không hợp lệ.");
  requireRule(!db.periods[period(c.from)]?.locked, "Chọn ngày bắt đầu thuộc kỳ chưa khóa.");
  const previous = effective(db, c.unit, c.from);
  const policy = PolicySchema.parse(c.policy);
  const options = c.section === "attendance" ? validateOptions(db, c.options ?? previous.options) : undefined;
  const log = (db.regulations ??= { version: 1, initial: db.policy, history: [] }).history;
  const append = (section: Rule, settings?: Options) => {
    const version =
      Math.max(
        1 + (db.policyHistory?.length ?? 0),
        ...log.map((r) => r.version),
        ...(db.policyVersions ?? []).map((r) => r.version),
      ) + 1;
    const edition: Edition = {
      section,
      unit: c.unit,
      from: c.from,
      inherit: !!c.inherit,
      version,
      actor,
      at,
      policy,
      priorPolicy: previous.policy,
    };
    if (settings) {
      edition.options = settings;
      edition.priorOptions = previous.options;
    }
    if (section === "requests") {
      edition.priorRequests = previous.requests;
      edition.requests = checkRules(
        c.requests ?? previous.requests,
        Object.keys(kinds),
        db.employees.map((p) => p.id),
      );
    }
    if (section === "punctuality") {
      edition.priorPunctuality = previous.punctuality;
      // A legacy policy or Excel edit updates only the shared tolerance.
      edition.punctuality = validatePunctuality(
        c.punctuality ?? previous.punctuality,
        db.shifts.map((s) => s.id),
      );
    }
    if (section === "leave") {
      const prev = previous.leave ?? initialLeave(previous.policy.holidays);
      edition.priorLeave = prev;
      const next = structuredClone(c.leave ?? prev);
      if (!c.leave) {
        next.holidays = next.holidays.filter(
          (h) => h.name !== "Ngày lễ từ Excel" || policy.holidays.includes(h.from),
        );
        for (const d of policy.holidays)
          if (!previous.policy.holidays.includes(d) && !next.holidays.some((h) => h.from <= d && d <= h.to))
            next.holidays.push({ ...blankHoliday(+d.slice(0, 4), "Ngày lễ từ Excel"), from: d, to: d });
      }
      edition.leave = validateLeave(next);
    }
    if (section === "overtime") {
      edition.priorOvertime = previous.overtime;
      // A legacy Excel rate edit preserves custom bands and missing night rates.
      const old = ratesFor(previous.policy),
        rates = ratesFor(policy);
      validateRates(rates);
      const o = structuredClone(c.overtime ?? previous.overtime);
      if (!c.overtime)
        for (const band of o.bands)
          band.rates.forEach((n, i) => {
            if (n === old[i]) band.rates[i] = rates[i];
          });
      edition.overtime = validateOvertime(o);
    }
    log.push(edition);
  };
  append(c.section, options);
  // Remote registration is shared with request rules. Do not alter it on unrelated attendance edits.
  if (c.section === "attendance" && !c.inherit && policy.remote !== previous.policy.remote)
    append("requests");
}

export function impactOf(db: Book, c: Regulation, today: string) {
  const preview = {
    ...db,
    regulations: {
      version: 1 as const,
      initial: db.regulations?.initial ?? db.policy,
      history: [...(db.regulations?.history ?? [])],
    },
  };
  recordRule(preview, c, "preview", today);
  const first = preview.regulations.history[db.regulations?.history.length ?? 0];
  const dates = [
    today,
    c.from,
    ...db.punches.map((x) => x.day),
    ...db.forms.map((x) => x.to),
    ...(c.leave?.holidays
      .flatMap((h) => [h.to, h.substitute])
      .filter((d) => d && d.slice(0, 4) === c.from.slice(0, 4)) ?? []),
    ...Object.keys(db.assign).map((k) => k.split("/")[1]),
  ].filter(Boolean);
  const until = endMonth(period(dates.sort().at(-1)!));
  const earliest = db.employees.reduce((first, p) => (p.joined < first ? p.joined : first), today);
  const start = c.from > earliest ? c.from : earliest;
  const affected: { employee: string; dates: string[] }[] = [];
  const days: string[] = [];
  for (let d = start; d <= until && d.length === 10; d = dateAt(d, 1))
    if (!db.periods[period(d)]?.locked) days.push(d);
  for (const p of db.employees) {
    const unit = p.unit ?? p.org;
    if (!ancestors(db, unit).includes(c.unit)) continue;
    const hits = days.filter((d) => {
      if (!employed(p, d)) return false;
      const id = effective(preview, unit, d).current[c.section]?.version;
      const applies = c.inherit
        ? id !== effective(db, unit, d).current[c.section]?.version
        : id === first.version;
      return (
        applies &&
        ((c.section === "overtime" &&
          db.forms.some((f) => f.kind === "LAM_THEM" && f.employee === p.id && f.from <= d && f.to >= d)) ||
          scheduleOn(preview, p, d).scheduled > 0 ||
          scheduleOn(db, p, d).scheduled > 0 ||
          db.punches.some((v) => v.employee === p.id && v.day === d))
      );
    });
    if (hits.length) affected.push({ employee: p.id, dates: hits });
  }
  return {
    until,
    people: affected.length,
    days: affected.reduce((s, x) => s + x.dates.length, 0),
    affected,
    locked: Object.values(db.periods).filter((t) => t.locked).length,
  };
}

export function projected(db: Book, p: Employee, year: number, startAt = 1) {
  return Array.from({ length: 12 }, (_, i) => {
    const date = (month: number) => new Date(Date.UTC(year, month, startAt)).toISOString().slice(0, 10);
    const from = date(i - (startAt > 1 ? 1 : 0)),
      to = dateAt(date(i + (startAt > 1 ? 0 : 1)), -1);
    const saved = db.periods[period(to)];
    const locked = startAt === 1 && saved?.locked ? saved.rows.find((r) => r.id === p.id) : undefined;
    const scheduled = range(from, to).reduce((s, d) => s + scheduleOn(db, p, d).standardDay, 0);
    return {
      from,
      to,
      locked: !!locked,
      standard: locked ? (locked.standard ?? locked.scheduled) : standardFor(db, p, to, scheduled),
    };
  });
}

export function scheduleIssues(db: Book, p: Employee, days: string[]) {
  const warnings = new Set<string>(),
    months = new Set<string>();
  for (const day of days) {
    const current = scheduleOn(db, p, day),
      o = current.options;
    if (!current.scheduled) continue;
    if (o.warnStandard) months.add(period(day));
    if (!o.minRest) warnings.add("Chưa cấu hình khoảng nghỉ tối thiểu giữa hai ca.");
    for (const step of [-1, 1]) {
      const other = scheduleOn(db, p, dateAt(day, step));
      if (!other.scheduled) continue;
      const [a, b] = step === 1 ? [current, other] : [other, current];
      const gap = 1440 + shiftWindow(b.shift, b.short).start - shiftWindow(a.shift, a.short).end;
      requireRule(gap >= 0, p.name + " · " + stamp(day) + " · Trùng giờ với ca liền kề.");
      if (!o.minRest || gap >= o.restHours * 60) continue;
      const msg = p.name + " · " + stamp(day) + " · Nghỉ giữa ca dưới " + o.restHours + " giờ.";
      requireRule(o.restMode !== "block", msg);
      warnings.add(msg);
    }
  }
  for (const m of months) {
    const end = endMonth(m);
    const scheduled = range(m + "-01", end).map((d) => scheduleOn(db, p, d));
    const standard = standardFor(
      db,
      p,
      end,
      scheduled.reduce((s, d) => s + d.standardDay, 0),
    );
    if (scheduled.reduce((s, d) => s + d.scheduled, 0) > standard)
      warnings.add(p.name + " · Lịch " + m + " vượt " + standard + " công chuẩn.");
  }
  return [...warnings];
}

export function matchCode(db: Book, p: Employee, code: string, day: string) {
  if (p.code === code) return true;
  return rulesOn(db, p, day).options.machines.some(
    (m) => m.active && m.codes.some((c) => c.employee === p.id && c.code === code),
  );
}
