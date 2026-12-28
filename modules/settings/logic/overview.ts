import type { DocumentUsage } from "./documentImpact";

export const sites = [
  { id: "hn", name: "Hà Nội", warehouse: true },
  { id: "dn", name: "Đà Nẵng", warehouse: false },
  { id: "hcm", name: "TP.HCM", warehouse: true },
] as const;
export const findSite = (key?: string) =>
  sites.find((s) => s.id === key) ?? sites[0];

export function monthlyUsage(
  rows: readonly DocumentUsage[],
  selection?: string,
) {
  const years = [...new Set(rows.map((r) => r.date.slice(0, 4)))]
    .sort()
    .reverse();
  const year = selection && years.includes(selection) ? selection : years[0];
  const periods = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    key: year + "-" + String(i + 1).padStart(2, "0"),
    quote: 0,
    order: 0,
  }));
  const totals = { quote: 0, order: 0 };
  for (const row of rows) {
    if (row.date.slice(0, 4) !== year) continue;
    const entry = periods[Number(row.date.slice(5, 7)) - 1];
    entry[row.kind]++;
    totals[row.kind]++;
  }
  const max = Math.max(1, ...periods.map((m) => Math.max(m.order, m.quote)));
  return { years, year, periods, totals, scale: Math.ceil(max / 4) * 4 };
}
export function documentPeriod(value: string) {
  return /^\d{4}-(0[1-9]|1[012])$/.test(value) ? value : "";
}
