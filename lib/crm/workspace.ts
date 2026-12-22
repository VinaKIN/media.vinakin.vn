// Everything the workspace shows for one role and one set of conditions.
import { list, salesBrands, type DB, type Role, type Row } from "./sales-model";
import {
  datedGoal,
  goalsFor,
  period,
  pipeline,
  resolveCustomer,
  stats,
} from "./sales-calc";
import { reps } from "./presentation";
import { panels, sliceValue, type Board, type Panel } from "./dashboard";
import { customerPanels, recordFigure, workPanels } from "./board-panels";
import type { Pin } from "./layout";

export type Conditions = Record<string, string>;
export const conditionNames = ["period", "start", "end", "scope", "brand"];

export function boardOf(db: DB, role: Role, today: string, p: Conditions) {
  const { key, from, to } = period(today, p),
    leader = role === "director" || role === "manager",
    mine = !leader || p.scope === "Của tôi",
    own = (r: Row) => !mine || r.rep === reps[0];
  const orders = list(db, "order").filter(own),
    deals = list(db, "deal").filter(own),
    data = stats(orders, from, to, today),
    config = db.settings;
  return {
    key,
    from,
    to,
    own,
    mine,
    orders,
    data,
    config,
    deals,
    f: pipeline(deals, config),
    goal: datedGoal(goalsFor(config, mine ? reps[0] : undefined), from, to),
    scope: mine
      ? "Của tôi"
      : role === "manager"
        ? "Cả nhóm"
        : p.scope || "Toàn công ty",
  };
}

export function figures(db: DB, role: Role, today: string, p: Conditions) {
  const b = boardOf(db, role, today, p),
    { own, orders, deals } = b,
    leader = role === "director" || role === "manager";
  const tasks = list(db, "activity")
    .filter((a) => own(a) && a.status !== "Hoàn thành" && a.date <= today)
    .sort((x, y) => x.date.localeCompare(y.date));
  const approvals = [...list(db, "quote"), ...orders].filter(
    (r) =>
      own(r) &&
      r.creator !== role &&
      ((r.status === "Chờ duyệt" &&
        r.approval?.[r.approved?.length ?? 0] === role) ||
        (r.recognition === "Đề nghị ghi" && leader && r.requested !== role)),
  );
  const input: Board = {
    db,
    orders,
    deals,
    // Other people do not even appear by name when only one's own work counts.
    reps: b.mine ? [reps[0]] : [...reps],
    approvals,
    tasks,
    from: b.from,
    to: b.to,
    today,
    period: b.key,
    brand: salesBrands.includes(p.brand) ? p.brand : "",
  };
  const all: Record<string, Panel> = {
    ...panels(input),
    ...workPanels(input, own),
    ...customerPanels(input, own),
  };
  return { ...b, brand: input.brand!, input, tasks, approvals, panels: all };
}
export type Figures = ReturnType<typeof figures>;

// A watched figure keeps the conditions it was pinned with.
export function pinId(panel: string, key: string, p: Conditions) {
  const search = new URLSearchParams(
    conditionNames.flatMap((k) => (p[k] ? [[k, p[k]]] : [])),
  ).toString();
  return panel + "~" + key + (search ? "?" + search : "");
}
export function readPin(id: string) {
  const [path, search = ""] = id.split("?"),
    cut = path.indexOf("~");
  return {
    panel: path.slice(0, cut),
    key: path.slice(cut + 1),
    search,
    conditions: Object.fromEntries(new URLSearchParams(search)) as Conditions,
  };
}
export type Watched = {
  pin: Pin;
  label: string;
  info: string;
  value: number;
  unit: "money" | "count";
};
// Only what this role may still see; anything else is left out without a trace.
export function watched(
  pins: Pin[],
  db: DB,
  role: Role,
  today: string,
  stock: (id: string) => { available: number },
): Watched[] {
  const seen = new Map<string, Figures>();
  return pins.flatMap((pin): Watched[] => {
    if (pin.type === "record") {
      const row = db[pin.id],
        figure = row && recordFigure(db, stock, row);
      if (!figure || row.mergedInto) return [];
      const client =
        db[resolveCustomer(db, row.customer ?? "")]?.name ?? row.name;
      return [
        {
          pin,
          label: row.id + " · " + (row.kind === "deal" ? row.name : client),
          info: figure.name,
          value: figure.value,
          unit: figure.unit,
        },
      ];
    }
    const { panel, key, search, conditions } = readPin(pin.id);
    if (!seen.has(search))
      seen.set(search, figures(db, role, today, conditions));
    const f = seen.get(search)!,
      found = Object.hasOwn(f.panels, panel) ? f.panels[panel] : undefined,
      slice = found?.slices.find((s) => s.key === key);
    if (!found || !slice) return [];
    return [
      {
        pin,
        label:
          found.name + (found.slices.length > 1 ? " · " + slice.label : ""),
        info:
          (found.everything ? "Toàn bộ" : f.key) +
          " · " +
          f.scope +
          (f.brand ? " · " + f.brand : ""),
        value: sliceValue(found, slice),
        unit: found.unit,
      },
    ];
  });
}
