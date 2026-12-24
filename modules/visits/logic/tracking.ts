import { entries, type Row, type Customer } from "./summary";
import { state, issues, type Trip, type Fix } from "./routes";
export type Staff = { id: string; name: string };
export type Member = Staff & {
  code: string;
  rows: Row[];
  open: number;
  pending: number;
  arrived: number;
  done: number;
  status: Status;
  latest?: Row;
};
export const statusNames = {
  active: "Đang gặp",
  review: "Cần kiểm tra",
  visited: "Đã rời điểm",
  waiting: "Chưa ghé",
} as const;
export type Status = keyof typeof statusNames;
export const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim();
export const stopKey = ({ r, s }: Row) => r.id + "/" + s.id;
export function markerState({ s }: Row): Status {
  if (state(s) === "Đang gặp") return "active";
  if (state(s) === "Chờ xác minh" || state(s) === "Không đạt") return "review";
  return s.events.length ? "visited" : "waiting";
}
export function members(
  routes: Trip[],
  staff: Staff[],
  clients: Customer[],
  day: string,
  area: string,
  demo = false,
): Member[] {
  const cities = new Map(clients.map((c) => [c.id, c.city]));
  const rows = entries(routes.filter((r) => r.status === "Đã duyệt" || r.status === "Đã kết thúc")).filter(
    ({ s }) => s.day === day && (!area || cities.get(s.customer) === area),
  );
  const people = new Map(staff.map((x) => [x.id, x.name]));
  const byOwner = new Map<string, Row[]>();
  for (const row of rows) {
    const id = row.r.owner;
    if (!people.has(id)) people.set(id, demo ? id : "Nhân viên " + id.slice(0, 8));
    const list = byOwner.get(id) ?? [];
    list.push(row);
    byOwner.set(id, list);
  }
  return [...people].flatMap(([id, name], index): Member[] => {
    const list = byOwner.get(id) ?? [];
    if (area && !list.length) return [];
    const arrived = list.filter((x) => x.s.events.length);
    const pending = arrived.filter(
      (x) => markerState(x) === "review" || (!x.s.review && issues(x.s).length > 0),
    ).length;
    const open = arrived.filter((x) => markerState(x) === "active").length;
    const done = arrived.filter((x) => state(x.s) === "Hoàn thành").length;
    const latest = arrived.sort(
      (a, b) => Date.parse(b.s.events.at(-1)!.received) - Date.parse(a.s.events.at(-1)!.received),
    )[0];
    const status = open ? "active" : pending ? "review" : arrived.length ? "visited" : "waiting";
    return [
      {
        id,
        name,
        code: demo ? "NV" + String(index + 1).padStart(4, "0") : id.slice(0, 8).toUpperCase(),
        rows: list,
        pending,
        arrived: arrived.length,
        done,
        open,
        latest,
        status,
      },
    ];
  });
}
export function searchTeam(team: Member[], term: string) {
  const q = normalize(term);
  return team.filter((x) => normalize(x.name + " " + x.code + " " + x.id).includes(q));
}
export type Point = { x: number; y: number };
export function project(fixes: Fix[]): Point[] {
  if (!fixes.length) return [];
  const center = fixes.reduce((sum, f) => sum + f.lat, 0) / fixes.length;
  const points = fixes.map((f) => ({ x: f.lng * Math.cos((center * Math.PI) / 180), y: -f.lat }));
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  const scale = Math.min(680 / Math.max(0.002, x1 - x0), 370 / Math.max(0.002, y1 - y0));
  return points.map((p) => ({ x: 450 + (p.x - (x0 + x1) / 2) * scale, y: 255 + (p.y - (y0 + y1) / 2) * scale }));
}
