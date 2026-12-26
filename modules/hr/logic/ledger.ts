import { BookSchema, type Book, type Employee, type Form, type LeaveEntry, organs } from "../types";
import {
  duration,
  range,
  vietnam,
  scheduledDuration,
  rulesOn,
  dateAt,
  period,
  monthAt,
  endMonth,
  employed,
} from "./schedule";
import { dayFacts } from "./workday";

function byYear(f: Form, db: Book) {
  const parts = new Map<number, number>();
  if (!(f.annualDebit ?? f.kind === "NGHI_PHEP") || !["Chờ duyệt", "Đã duyệt"].includes(f.status))
    return parts;
  if (f.leavePlan) {
    for (const r of f.leavePlan)
      if (r.days) {
        const y = +r.day.slice(0, 4);
        parts.set(y, (parts.get(y) ?? 0) + r.days);
      }
    return parts;
  }
  // Preserve the quantity approved under the original calendar.
  if (f.from.slice(0, 4) === f.to.slice(0, 4)) return parts.set(+f.from.slice(0, 4), f.days);
  const person = db.employees.find((p) => p.id === f.employee);
  for (const d of range(f.from, f.to)) {
    const year = +d.slice(0, 4);
    parts.set(
      year,
      (parts.get(year) ?? 0) +
        (person ? scheduledDuration(db, person, d, d, f.half) : duration(d, d, f.half, db.policy.holidays)),
    );
  }
  const sum = [...parts.values()].reduce((a, b) => a + b, 0);
  if (sum !== f.days) throw Error("Cần đối chiếu số ngày của đơn phép giao năm trước khi chuyển dữ liệu.");
  return parts;
}

export function leaveBalance(book: Book, employee: string, year: number, kind = "NGHI_PHEP") {
  let opening = 0,
    held = 0,
    used = 0;
  for (const row of book.ledger ?? []) {
    if (row.employee !== employee || row.year !== year || row.kind !== kind) continue;
    if (row.reason === "hold" || row.reason === "release") held -= row.delta;
    else if (row.reason === "used" || row.reason === "reverse") used -= row.delta;
    else opening += row.delta;
  }
  return { opening, held, used, remaining: opening - held - used };
}

export function available(db: Book, p: Employee, year: number | string | undefined = db.leaveYear) {
  if (typeof year === "string") return annualAccount(db, p, year).remaining;
  if (db.ledger && year) return leaveBalance(db, p.id, year).remaining;
  // Legacy fixture only. Persisted books are migrated at the read boundary.
  return (
    p.balance -
    db.forms
      .filter(
        (f) => f.employee === p.id && f.kind === "NGHI_PHEP" && ["Chờ duyệt", "Đã duyệt"].includes(f.status),
      )
      .reduce((n, f) => n + f.days, 0)
  );
}

// Recreate credits from effective editions, never writing into the imported opening balance.
function credits(db: Book, p: Employee, until: string) {
  const events: { day: string; amount: number; expires: string }[] = [];
  if (!db.regulations?.history.some((e) => e.leave?.enabled && e.from <= until)) return events;
  for (let i = 1; i <= +until.slice(5, 7); i++) {
    const m = until.slice(0, 5) + String(i).padStart(2, "0");
    const end = endMonth(m);
    let paid = 0;
    for (const d of range(m + "-01", end > until ? until : end)) {
      if (!employed(p, d)) continue;
      const { leave: o, policy } = rulesOn(db, p, d);
      if (!o?.enabled) continue;
      const start =
        o.start === "official"
          ? p.official
          : o.start === "after"
            ? monthAt(period(p.joined), o.months!) + p.joined.slice(7)
            : p.joined;
      if (!start) continue;
      const first = start > endMonth(period(start)) ? endMonth(period(start)) : start;
      if (
        d < first ||
        (period(first) === m && +first.slice(8) >= o.cutoff) ||
        (p.left && period(p.left) === m && !o.lastMonth)
      )
        continue;
      const away = db.forms.some(
        (f) =>
          f.employee === p.id &&
          f.status === "Đã duyệt" &&
          f.from <= d &&
          d <= f.to &&
          ((!o.maternity && f.kind === "THAI_SAN") || (!o.unpaid && f.kind === "NGHI_KHONG_LUONG")),
      );
      if (away) continue;
      if (o.trigger === "date") {
        const scheduled = Math.min(o.creditDay, +end.slice(8));
        const due = period(first) === m ? Math.max(scheduled, +first.slice(8)) : scheduled;
        if (+d.slice(8) !== due) continue;
      } else {
        const v = dayFacts(db, p, d, until).facts;
        if (!v.pending) paid += Math.min(v.worked + v.paid, v.scheduled || v.paid);
        if (paid + 1e-9 < o.threshold!) continue;
      }
      const years = +d.slice(0, 4) - +p.joined.slice(0, 4) - Number(d.slice(5) < p.joined.slice(5));
      const allowance =
        (p.annual ?? policy.annual) + (o.seniority ? Math.floor(years / o.years!) * o.extra! : 0);
      const amount =
        o.split === "equal"
          ? allowance / 12
          : i === 1
            ? Math.max(0, allowance - 11)
            : Math.min(1, Math.max(0, allowance - (i - 2)));
      events.push({
        day: d,
        amount,
        expires: o.expire ? dateAt(d, o.expireDays!) : "",
      });
      break;
    }
  }
  return events;
}
export function annualAccount(db: Book, p: Employee, asOf: string, year = +asOf.slice(0, 4), spendOn = asOf) {
  const current = leaveBalance(db, p.id, year);
  const until = asOf.startsWith(String(year)) ? asOf : year < +asOf.slice(0, 4) ? year + "-12-31" : "";
  const first = year + "-01-01";
  const opt = rulesOn(db, p, first).leave;
  const events = until ? credits(db, p, until) : [];
  const frozen = db.annualClosures?.find((x) => x.year === year - 1);
  const saved = frozen?.rows.find((r) => r.employee === p.id);
  let carried = 0;
  if (frozen) {
    carried = asOf >= first ? (saved?.carry ?? 0) : 0;
  } else if (
    opt?.carry &&
    year > Math.min(db.leaveYear ?? year, +p.joined.slice(0, 4)) &&
    p.joined < first &&
    asOf >= first
  ) {
    const last = annualAccount(db, p, year - 1 + "-12-31");
    carried = Math.max(0, Math.min(opt.carryMax!, last.remaining - last.unusedCarry));
  }
  const earned = events.reduce((sum, e) => sum + e.amount, 0);
  const lots = [
    {
      day: first,
      amount: carried,
      expires: carried ? (saved?.expires ?? dateAt(first, opt!.carryDays! - 1)) : "",
      carry: true,
    },
    ...events.map((e) => ({ ...e, carry: false })),
    {
      day: first,
      amount: Math.max(0, current.opening),
      expires: "",
      carry: false,
    },
  ].sort((a, b) => (a.expires || "z").localeCompare(b.expires || "z"));
  // Reservations consume only lots valid on the requested date. Never revive expired credits.
  const allocations = new Map<string, number>();
  for (const entry of db.ledger ?? [])
    if (entry.employee === p.id && entry.year === year && entry.request && entry.kind === "NGHI_PHEP")
      allocations.set(entry.request, (allocations.get(entry.request) ?? 0) - entry.delta);
  const uses = [...allocations]
    .flatMap(([id, n]) => {
      const f = db.forms.find((r) => r.id === id);
      if (n <= 0) return [];
      const rows = f?.leavePlan?.filter((x) => x.day.startsWith(String(year)) && x.days);
      return rows?.length
        ? rows.map((r) => ({ day: r.day, days: r.days }))
        : [{ day: f && f.from > first ? f.from : first, days: n }];
    })
    .sort((a, b) => a.day.localeCompare(b.day));
  for (const use of uses) {
    let n = use.days;
    for (const lot of lots)
      if (n > 0 && (!lot.expires || lot.expires >= use.day) && lot.day <= use.day) {
        const take = Math.min(n, lot.amount);
        lot.amount -= take;
        n -= take;
      }
  }
  let expired = 0,
    unusedCarry = 0;
  for (const lot of lots) {
    if (lot.expires && lot.expires < (spendOn > until ? spendOn : until)) expired += lot.amount;
    else if (lot.carry) unusedCarry += lot.amount;
  }
  return {
    ...current,
    carried,
    unusedCarry,
    expiring: lots.filter((lot) => lot.amount > 0 && lot.expires && lot.expires >= until),
    events,
    earned,
    expired,
    remaining: current.remaining + earned + carried - expired,
  };
}
export function requestBalance(db: Book, p: Employee, today: string, day: string) {
  const o = rulesOn(db, p, day).leave;
  const asOf = o?.forecast && day > today ? endMonth(period(day)) : today;
  const account = annualAccount(db, p, asOf, +day.slice(0, 4), day);
  const advance = o?.advance ? o.advanceDays! : 0;
  return { ...account, advance, asOf };
}
export function reserveCheck(db: Book, p: Employee, f: Form, today: string) {
  for (const [year, amount] of byYear({ ...f, status: "Chờ duyệt" }, db)) {
    const day = f.leavePlan?.findLast((x) => x.day.startsWith(String(year)) && x.days)?.day ?? f.from;
    const account = requestBalance(db, p, today, day);
    if (amount > account.remaining + account.advance + 1e-9)
      throw Error("Số phép còn lại không đủ cho năm " + year + ".");
  }
}

// A release and a debit are separate events. No previous ledger row is edited.
export function postLeave(before: Book | undefined, db: Book, at: string) {
  const ledger = (db.ledger ??= []);
  const year = before ? +vietnam(at).slice(0, 4) : (db.leaveYear ?? +vietnam(at).slice(0, 4));
  const oldStaff = new Map(before?.employees.map((p) => [p.id, p]));
  const add = (entry: Omit<LeaveEntry, "at" | "kind">) => {
    if (db.annualClosures?.some((x) => x.year === entry.year))
      throw Error("Năm phép đã chốt. Ghi điều chỉnh ở năm mở.");
    ledger.push({ ...entry, kind: "NGHI_PHEP", at });
  };
  for (const p of db.employees) {
    const old = oldStaff.get(p.id);
    const delta = p.balance - (old?.balance ?? 0);
    if (delta || !old)
      add({
        employee: p.id,
        year,
        delta,
        reason: old ? "adjustment" : "opening",
      });
  }
  // Undoing a batch that created people reverses their opening rather than deleting history.
  for (const p of oldStaff.values())
    if (!db.employees.some((e) => e.id === p.id))
      add({ employee: p.id, year, delta: -p.balance, reason: "adjustment" });
  const oldForms = new Map(before?.forms.map((f) => [f.id, f]));
  for (const f of db.forms) {
    const prev = oldForms.get(f.id);
    if (prev?.status === f.status || !(f.annualDebit ?? f.kind === "NGHI_PHEP")) continue;
    const key = { request: f.id, employee: f.employee };
    if (prev?.status === "Đã duyệt" && f.status === "Đã rút") {
      const debits = new Map<number, number>();
      for (const row of ledger)
        if (
          row.request === f.id &&
          row.employee === f.employee &&
          (row.reason === "used" || row.reason === "reverse")
        )
          debits.set(row.year, (debits.get(row.year) ?? 0) - row.delta);
      for (const [year, amount] of debits)
        if (amount > 0) add({ ...key, year, delta: amount, reason: "reverse" });
    } else if (prev?.status === "Chờ duyệt") {
      // Sum the outstanding hold, including any earlier withdrawal and resubmission.
      const held = new Map<number, number>();
      for (const row of ledger)
        if (
          row.request === f.id &&
          row.employee === f.employee &&
          (row.reason === "hold" || row.reason === "release")
        )
          held.set(row.year, (held.get(row.year) ?? 0) - row.delta);
      for (const [year, amount] of held) {
        if (!amount) continue;
        add({ ...key, year, delta: amount, reason: "release" });
        if (f.status === "Đã duyệt") add({ ...key, year, delta: -amount, reason: "used" });
      }
    } else {
      for (const [year, amount] of byYear(f, db))
        if (amount)
          add({
            ...key,
            year,
            delta: -amount,
            reason: f.status === "Đã duyệt" ? "used" : "hold",
          });
    }
  }
}

export function migrateBook(input: unknown, today: string): Book {
  const legacy = input && typeof input === "object" && "version" in input && input.version === 1;
  const db = BookSchema.parse(legacy ? { ...input, version: undefined } : input);
  if (db.version === 2) {
    if (!db.ledger || !db.leaveYear) throw Error("Thiếu sổ phép, giữ nguyên dữ liệu để đối chiếu.");
    return db;
  }
  db.version = 2;
  db.leaveYear = +today.slice(0, 4);
  db.units ??= Object.entries(organs).map(([id, name]) => ({
    id,
    name,
    site: id,
  }));
  db.calculation ??= {
    standard: "calendar",
    method: "actual",
    splitOvernight: true,
  };
  db.adjustments ??= [];
  db.ledger = [];
  postLeave(undefined, db, today + "T00:00:00+07:00");
  for (const f of db.forms) {
    if (f.status !== "Đã duyệt") continue;
    if (f.kind === "CAP_NHAT_CONG" && f.start && f.end) {
      const pair = db.punches.filter((v) => v.employee === f.employee && v.day === f.from);
      db.adjustments.push({
        employee: f.employee,
        request: f.id,
        day: f.from,
        at: f.stageAt,
        oldIn: pair.find((v) => v.kind === "in")?.time ?? "",
        oldOut: pair.find((v) => v.kind === "out")?.time ?? "",
        start: f.start,
        end: f.end,
      });
    }
  }
  // Keep rev, batch undo data, original punches, confirmations and signed periods intact.
  return BookSchema.parse(db);
}
