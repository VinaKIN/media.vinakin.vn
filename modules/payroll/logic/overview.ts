import { fold } from "./catalog";
import type { Cycle, Result, Slip } from "../run/model";
import { total } from "../run/calculator";
export const vnDay = (now: Date) =>
  new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 10);
export const late = (slip: Slip, today: string) =>
  !slip.obsolete &&
  !!slip.due &&
  slip.due < today &&
  ["Chờ xác nhận", "Đã phản hồi"].includes(slip.state);
export function matchPeriod(c: Cycle, query: string) {
  const q = fold(query).replace(/\s+/g, " ");
  if (!q) return true;
  const [year, m] = c.month.split("-");
  const a = q.match(/^(?:thang\s*|t\s*)?(\d{1,2})(?:[./-](\d{4}))?$/);
  if (a) return Number(a[1]) === Number(m) && (!a[2] || a[2] === year);
  const b = q.match(/^(\d{4})[-/.](\d{1,2})$/);
  if (b) return b[1] === year && Number(b[2]) === Number(m);
  return fold(c.name + " " + c.month).includes(q);
}
export function effectiveSlips(periods: Cycle[]) {
  const active = periods.filter(
    (c) =>
      !c.deleted &&
      c.status === 5 &&
      c.slips.length === 1 &&
      c.slips[0].state !== "Hẹn giờ",
  );
  const replaced = new Set(active.map((c) => c.adjusts));
  return active.filter((c) => !replaced.has(c.id) && !c.slips[0].obsolete);
}
export function personalRow(c: Cycle) {
  const r = c.rows[0];
  return c.rows.length === 1 &&
    r &&
    !r.issue &&
    c.slips.length === 1 &&
    r.employee.id === c.slips[0].person
    ? r
    : undefined;
}
export function figures(r: Result) {
  return {
    post: r.gross - r.insurance - r.tax,
    extra: r.deduct - r.insurance - r.tax,
    advance: r.input.advance,
  };
}
export function annualSummary(list: Cycle[]) {
  if (!list.length) return;
  const rows: Result[] = [];
  for (const c of list) {
    const row = personalRow(c);
    if (!row || row.employee.id !== (rows[0] ?? row).employee.id) return;
    rows.push(row);
  }
  const sum = (get: (r: Result) => number) => total(rows.map(get));
  return {
    gross: sum((r) => r.gross),
    net: sum((r) => r.net),
    post: sum((r) => figures(r).post),
    tax: sum((r) => r.tax),
    insurance: sum((r) => r.insurance),
    advance: sum((r) => r.input.advance),
    extra: sum((r) => figures(r).extra),
  };
}
export function previous(c: Cycle, periods: Cycle[]) {
  const [year, m] = c.month.split("-").map(Number);
  const prev =
    String(m === 1 ? year - 1 : year) +
    "-" +
    String(m === 1 ? 12 : m - 1).padStart(2, "0");
  const matching = periods.filter(
    (d) =>
      d.month === prev &&
      d.seq === c.seq &&
      d.unit === c.unit &&
      d.kind === c.kind &&
      d.job === c.job &&
      d.contract === c.contract &&
      d.slips[0]?.person === c.slips[0]?.person,
  );
  return matching.length === 1 ? matching[0] : undefined;
}
function parts(r: Result) {
  const x = r.input;
  const income = [
    r.wage,
    r.allowance,
    x.kpi,
    x.product,
    x.overtime,
    x.commission,
    x.other,
  ];
  return [
    ...income,
    r.gross - total(income),
    -r.insurance,
    -r.tax,
    -figures(r).extra,
    -x.advance,
  ];
}
export function differences(now: Result, before: Result) {
  const a = parts(now),
    b = parts(before);
  return [
    "Lương theo công",
    "Phụ cấp",
    "KPI",
    "Sản phẩm",
    "Làm thêm",
    "Hoa hồng",
    "Thu nhập khác",
    "Thu nhập bổ sung",
    "Bảo hiểm",
    "Thuế TNCN",
    "Khấu trừ khác",
    "Tạm ứng",
  ]
    .map((label, i) => ({
      label,
      value: a[i] - b[i],
      from: Math.abs(b[i]),
      to: Math.abs(a[i]),
    }))
    .filter((d) => d.value !== 0);
}
export function sameScopeBudget(c: Cycle, unit: string, q: string) {
  return !q.trim() && c.limit > 0 && (unit === "VinaKIN" || unit === c.unit)
    ? c.limit
    : undefined;
}
