import { state, flags, issues, type Actor, type Trip, type Stop } from "./routes";
import { entries, type Row, type Customer } from "./summary";
import { normalize, type Staff } from "./tracking";

export type DailyQuery = { view?: string; metric?: string; person?: string; area?: string };
export type DailyFilter = { owner: string; city: string; search: string };
export type Alert = {
  kind: "overdue" | "collision" | "area" | "open" | "verify" | "report";
  title: string;
  detail: string;
  rows: Row[];
};
export const timeVN = (iso: string) => new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(11, 16);
export function overdue({ s, r }: Row, day: string, clock: string) {
  return r.status === "Đã duyệt" && !s.events.length && s.day === day && !!clock && s.time < clock;
}
export function labelOf(row: Row, day: string, clock: string) {
  const { s, r } = row;
  if (s.events.length) return state(s);
  if (r.status === "Đã kết thúc") return "Chưa ghé";
  if (overdue(row, day, clock)) return "Quá giờ hẹn";
  return clock && s.time > clock ? "Sắp tới" : "Chưa ghé";
}
type Slot = Pick<Stop, "day" | "time" | "customer">;
const key = (s: Slot) => s.day + " " + s.time;
export function groupBy<T>(items: T[], by: (v: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = by(item),
      group = groups.get(k);
    if (group) group.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}
function districts(points: Slot[], clients: Map<string, Customer>) {
  const names = new Map<string, string>();
  for (const s of points) {
    const area = clients.get(s.customer)?.city.trim();
    if (area) names.set(normalize(area), area);
  }
  return [...names.values()];
}
// Only compare the current proposal with other approved routes of its owner.
export function planNotes(routes: Trip[], clients: Customer[], owner: string, id: string, points: Slot[]) {
  const other = routes
    .filter((r) => r.owner === owner && r.id !== id && r.status === "Đã duyệt")
    .flatMap((r) => r.stops);
  const lookup = new Map(clients.map((c) => [c.id, c]));
  const slots = new Set(other.map(key)),
    conflicts = new Set<string>(),
    multi: string[] = [];
  for (const s of points) {
    if (s.time && s.day && slots.has(key(s))) conflicts.add(key(s));
    slots.add(key(s));
  }
  for (const [day, batch] of groupBy(points, (s) => s.day)) {
    if (!day) continue;
    const areas = districts([...batch, ...other.filter((s) => s.day === day)], lookup);
    if (areas.length > 1) multi.push(day.split("-").reverse().join("/") + " · " + areas.join(", "));
  }
  return [
    ...Array.from(
      conflicts,
      (t) => "Trùng giờ hẹn · " + t.slice(0, 10).split("-").reverse().join("/") + " " + t.slice(11),
    ),
    ...multi.map((s) => "Nhiều tỉnh/thành · " + s),
  ];
}
export const byOwner = (rows: Row[]) => groupBy(rows, (x) => x.r.owner);
export function todayOf(
  routes: Trip[],
  actor: Actor,
  staff: Staff[],
  clients: Customer[],
  day: string,
  clock: string,
) {
  const scoped = routes.filter(
    (r) => (actor.leader || r.owner === actor.id) && (r.status === "Đã duyệt" || r.status === "Đã kết thúc"),
  );
  const people = new Map(staff.filter((s) => actor.leader || s.id === actor.id).map((s) => [s.id, s.name]));
  const name = (id: string) => people.get(id) ?? (id === actor.id ? "Tôi" : "Nhân viên " + id.slice(0, 8));
  const lookup = new Map(clients.map((c) => [c.id, c]));
  const city = ({ s }: Row) => lookup.get(s.customer)?.city.trim() ?? "";
  const all = entries(scoped);
  const rows = all.filter(({ s }) => s.day === day);
  const open = all.filter(({ s }) => s.events.length === 1);
  const previous = open.filter(({ s }) => s.day !== day);
  const byPerson = byOwner(rows);
  const alerts: Alert[] = [];
  for (const [, set] of byPerson) {
    const scheduled = set.filter(({ r }) => r.status === "Đã duyệt");
    const areas = districts(
      scheduled.map((v) => v.s),
      lookup,
    );
    if (areas.length > 1)
      alerts.push({ kind: "area", title: "Lịch nhiều tỉnh", detail: areas.join(" · "), rows: scheduled });
    for (const at of groupBy(scheduled, ({ s }) => s.time).values()) {
      if (at.length > 1)
        alerts.push({
          kind: "collision",
          title: "Trùng lịch",
          detail: at[0].s.time + " · " + at.map((x) => x.s.site).join(", "),
          rows: at,
        });
    }
  }
  for (const row of [...previous, ...rows]) {
    const { s, r } = row,
      label = state(s);
    const evidence = issues(s)
      .map((k) => flags[k])
      .join(" · ");
    const add = (kind: Alert["kind"], title: string, detail: string) =>
      alerts.push({ kind, title, detail, rows: [row] });
    if (overdue(row, day, clock)) add("overdue", "Quá giờ hẹn", "Chưa nhận được Check-in");
    else if (label === "Chờ xác minh") add("verify", label, evidence);
    else if (label === "Đang gặp") {
      const next = byPerson.get(r.owner)?.some((x) => x.s.time > s.time && x.s.time <= clock);
      if (s.day !== day || next || evidence)
        add(
          "open",
          "Chưa Check-out",
          [
            evidence,
            s.day !== day ? "Lượt khác ngày" : next ? "Đã đến giờ hẹn tiếp theo" : "",
            "Cần báo cáo khi rời điểm",
          ]
            .filter(Boolean)
            .join(" · "),
        );
    } else if (s.events.length === 2 && !s.report) add("report", "Thiếu báo cáo", "Đối chiếu kết quả ghé thăm");
  }
  const filter = ({ owner, city: area, search }: DailyFilter) => {
    const q = normalize(search);
    const match = (x: Row) =>
      (!owner || owner === x.r.owner) &&
      (!area || city(x) === area) &&
      (!q ||
        normalize(
          [name(x.r.owner), x.s.site, x.r.title, lookup.get(x.s.customer)?.name, city(x)].join(" "),
        ).includes(q));
    return { rows: rows.filter(match), alerts: alerts.filter((a) => a.rows.some(match)) };
  };
  const priority = { verify: 0, open: 1, collision: 2, report: 3, overdue: 4, area: 5 };
  alerts.sort((a, b) => priority[a.kind] - priority[b.kind]);
  return { day, rows, byPerson, filter, alerts, open, previous, name, city, lookup };
}
export function personalOrder(row: Row, day: string, clock: string) {
  const current = state(row.s);
  if (current === "Đang gặp") return 0;
  if (current === "Chưa ghé" && row.r.status === "Đã duyệt") return overdue(row, day, clock) ? 2 : 1;
  return 3;
}
export const canReview = (r: Trip, actor: Actor) => actor.leader && actor.id !== r.owner && actor.id !== r.creator;
export type TodayData = ReturnType<typeof todayOf>;
