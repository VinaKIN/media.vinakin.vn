import { steps, type Book } from "../../logic/model";
import {
  actors,
  advances,
  amount,
  matches,
  pending,
  roles,
  shortlist,
  stages,
  type Order,
  type Lab,
  type Goal,
} from "./model";

export type WorkItem = {
  id: string;
  name: string;
  due: string;
  owner: string;
  action: string;
  reason: string;
  mine: boolean;
  approval: boolean;
  order?: Order;
};

export function compareDue(a: WorkItem, b: WorkItem) {
  return (
    a.due.localeCompare(b.due) ||
    Number(b.mine) - Number(a.mine) ||
    a.id.localeCompare(b.id)
  );
}
function orderItem(o: Order, role: string): WorkItem {
  const actor = actors[o.stage],
    open = o.steps.filter((t) => !t.done);
  const mine = actor === "sale" ? o.sale === role : actor === role;
  const reason = open.length
    ? open.length + " việc con chưa xong · " + open[0].name
    : o.stage === "delivery"
      ? "Còn giao " + (o.qty - o.delivered) + "/" + o.qty
      : o.stage === "review"
        ? "Đã giao đủ · Chờ duyệt"
        : "Chờ " +
          roles[actor].toLocaleLowerCase("vi") +
          " · " +
          stages[o.stage];
  return {
    id: o.id,
    name: o.name,
    owner: actor === "sale" ? o.sale : actor,
    due: o.due,
    action: advances[o.stage],
    reason,
    approval: o.stage === "debt" || o.stage === "review",
    mine,
    order: o,
  };
}

// Chỉ lấy đơn và báo giá nhìn thấy trong vai trò đang chọn. Giữ cả việc cũ quá hạn.
export function workQueue(s: Lab, b: Book, role: string) {
  const privileged = role === "manager" || role === "director";
  const list = s.orders
    .filter((o) => pending(o) && (privileged || o.sale === role))
    .map((o) => orderItem(o, role));
  for (const t of b.tasks) {
    if (!privileged && t.tech !== role && t.sales !== role) continue;
    if (t.cancel === 3 || (t.stage === 3 && !t.cancel && t.extra !== 1))
      continue;
    const approval = !!t.cancel || t.extra === 1;
    const owner =
      t.cancel === 2
        ? "director"
        : approval
          ? "manager"
          : t.stage === 0
            ? t.tech
            : t.sales;
    const action = t.cancel
      ? "Duyệt hủy báo giá"
      : t.extra === 1
        ? "Duyệt phát sinh"
        : steps[t.stage];
    list.push({
      id: t.id,
      name: t.name,
      due: t.due,
      owner,
      approval,
      action,
      mine: owner === role,
      reason: approval ? t.reason : "Báo giá · " + steps[t.stage],
    });
  }
  return list.sort(compareDue);
}

export function queueFilters(
  items: WorkItem[],
  today: string,
  personal: boolean,
) {
  const late = items.filter((i) => i.due < today);
  return personal
    ? [
        items.filter((i) => i.mine),
        items.filter((i) => i.mine && i.approval),
        items.filter((i) => !i.mine),
        late,
      ]
    : [
        items,
        late,
        items.filter((i) => i.due === today),
        items.filter((i) => i.approval),
      ];
}

export function byDepartment(items: WorkItem[], today: string) {
  const map = new Map<
    string,
    { id: string; label: string; rows: WorkItem[]; value: number; late: number }
  >();
  for (const item of items) {
    if (!item.order) continue;
    const id = actors[item.order.stage];
    const g = map.get(id) ?? {
      id,
      label: roles[id],
      rows: [],
      value: 0,
      late: 0,
    };
    g.rows.push(item);
    g.value += item.order.total;
    if (item.due < today) g.late++;
    map.set(id, g);
  }
  return [...map.values()].sort((a, b) => b.late - a.late || b.value - a.value);
}
export function salesGoals(s: Lab, role: string, period: string) {
  const privileged = role === "manager" || role === "director";
  return s.goals
    .filter(
      (g) =>
        g.period === period &&
        g.axis !== "manual" &&
        (privileged ||
          (g.axis === "sale" && g.group === role && g.person === role)),
    )
    .sort((a, b) => Number(b.axis === "all") - Number(a.axis === "all"));
}

const sum = (rows: Order[]) => rows.reduce((total, o) => total + o.total, 0);
// Một mục tiêu, một chiều doanh số. Phiếu thay thế không được xuất hiện hai lần.
export function simulate(s: Lab, g: Goal, today: string, excluded: string[]) {
  const actual = amount(s, g),
    remaining = Math.max(0, g.target - actual);
  const disabled = s.closed.includes(g.period) || g.period < today.slice(0, 7);
  const eligible = disabled
    ? []
    : s.orders.filter(
        (o) => pending(o) && matches(g, o) && o.due.startsWith(g.period),
      );
  const base = shortlist(eligible, remaining);
  const kept = base.filter((o) => !excluded.includes(o.id));
  const without = actual + sum(kept);
  const alternatives = shortlist(
    eligible.filter((o) => !base.includes(o) && !excluded.includes(o.id)),
    g.target - without,
  );
  const forecast = without + sum(alternatives);
  return {
    actual,
    remaining,
    base,
    without,
    alternatives,
    forecast,
    gap: Math.max(0, g.target - forecast),
    disabled,
  };
}
