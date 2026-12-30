import {
  approvers,
  canSee,
  reviewer,
  type RequestItem,
} from "../flow/logic/plan";

export const primarySections = [
  "dashboard",
  "proposals",
  "list",
  "groups",
] as const;
export const areas = {
  dashboard: "dashboard",
  alerts: "dashboard",
  notices: "dashboard",
  personal: "dashboard",
  sync: "dashboard",
  settings: "dashboard",
  history: "dashboard",
  proposals: "proposals",
  list: "list",
  directory: "list",
  contracts: "list",
  changes: "list",
  equipment: "list",
  board: "list",
  exit: "list",
  messages: "list",
  groups: "groups",
  org: "groups",
} as const satisfies Record<string, (typeof primarySections)[number]>;

export function canVisit(id: string, role: string) {
  if (!Object.hasOwn(areas, id)) return false;
  if (role === "operations") return id === "groups";
  return (
    role === "hr" || !["org", "sync", "board", "exit", "settings"].includes(id)
  );
}

export function proposalSeat(
  role: string,
  requested: string,
  staff: { id: string; phase: number }[],
) {
  if (role !== "hr") return role;
  const seat = requested || "NV000001";
  if (
    Object.hasOwn(approvers, seat) ||
    staff.some((p) => p.phase === 2 && p.id === seat)
  )
    return seat;
  return staff.find((p) => p.phase === 2)?.id || "manager";
}

// Giữ các mã 0–3 của đường dẫn cũ, kể cả hộp nhận có cả các cấp đã duyệt.
export function inbox(r: RequestItem, actor: string, box: number) {
  if (!canSee(r, actor)) return false;
  switch (box) {
    case 1:
      return (
        reviewer(r) === actor ||
        r.trail.some((t) => t.by === actor && t.text.startsWith("Đồng ý"))
      );
    case 2:
      return r.createdBy === actor;
    case 3:
      return !!r.detail?.watchers.includes(actor);
    case 4:
      return reviewer(r) === actor;
    case 5:
      return r.status === "done" || r.status === "refused";
    default:
      return true;
  }
}
