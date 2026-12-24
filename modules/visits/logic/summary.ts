import { elapsed, state, totalCost, type Trip, type Stop } from "./routes";
export type Customer = { id: string; name: string; city: string; owner: string };
export type Link = {
  id: string;
  kind: "deal" | "quote" | "order";
  customer: string;
  href: string;
  revenue: number;
};
export type Row = { r: Trip; s: Stop };
export function entries(routes: Trip[]): Row[] {
  return routes
    .flatMap((r) => r.stops.map((s) => ({ r, s })))
    .sort((a, b) => (a.s.day + a.s.time).localeCompare(b.s.day + b.s.time));
}
export function measure(rows: Row[], links: Link[], routes: Trip[]) {
  const done = rows.filter(({ s }) => state(s) === "Hoàn thành");
  const ids = new Set(done.flatMap(({ s }) => s.links));
  const matched = links.filter((l) => ids.has(l.id));
  const orders = matched.filter((l) => l.kind === "order");
  const sold = done.filter(({ s }) => orders.some((l) => s.links.includes(l.id))).length;
  const plan = rows.filter(({ s }) => !s.extra).length;
  const cost = routes.reduce((sum, r) => sum + totalCost(r), 0);
  return {
    plan,
    done: done.length,
    validPlan: done.filter(({ s }) => !s.extra).length,
    active: rows.filter(({ s }) => state(s) === "Đang gặp").length,
    pending: rows.filter(({ s }) => state(s) === "Chờ xác minh").length,
    clients: new Set(done.map(({ s }) => s.customer)).size,
    minutes: done.length ? Math.round(done.reduce((n, { s }) => n + elapsed(s), 0) / done.length) : 0,
    deals: matched.filter((l) => l.kind === "deal").length,
    quotes: matched.filter((l) => l.kind === "quote").length,
    orders: orders.length,
    sold,
    revenue: orders.reduce((a, b) => a + b.revenue, 0),
    cost,
    average: done.length ? Math.round(cost / done.length) : 0,
  };
}
export const timeText = (at: string) =>
  new Date(at).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  });
export const money = (value: number) => value.toLocaleString("vi-VN") + " ₫";
export const dateText = (value: string) => value.split("-").reverse().join("/");
export const percent = (n: number, count: number) => (count ? Math.round((n * 100) / count) + "%" : "—");
