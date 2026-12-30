import {
  active,
  actionCodes,
  builtIn,
  ceiling,
  functions,
  rolesOf,
  type Base,
  type Item,
  type Registry,
} from "./registry";
import {
  rootRole,
  saveRole,
  selectedMetrics,
  selectedScope,
  tierOf,
  type Session,
  type Tier,
} from "./levels";

export const appList = {
  sales: ["CRM Kinh doanh", "contacts", "deals", "quote"],
  marketing: ["CRM Marketing", "source"],
  debt: ["Công nợ", "debt"],
  stock: ["Kho", "stock", "goods"],
  people: ["Thông tin nhân sự", "people"],
  hr: ["Chấm công", "time"],
  payroll: ["Bảng lương", "payroll"],
  workflow: ["Workflow", "work"],
  settings: ["Thiết lập", "company", "users", "rights", "connect"],
} as const;
export type AppId = keyof typeof appList;
export const appIds = Object.keys(appList) as AppId[];
export const roleAudience = (reg: Registry, id: string) =>
  active(reg.rows, "user").filter((u) =>
    rolesOf(reg.rows, u).some((r) => r.id === id),
  );
export const editable = (r: Item) =>
  r.kind === "role" &&
  !r.removed &&
  !builtIn(r) &&
  r.id !== rootRole &&
  r.data.base !== "admin";
export function appMatrix(role: Item) {
  const cap =
    role.id === rootRole ? role.grants : ceiling(role.data.base as Base);
  return appIds.map((id) => {
    const [title, ...keys] = appList[id];
    const allowed = functions.filter(
      (f) => keys.some((k) => k === f.id) && cap.includes(f.id + ".v"),
    );
    const features = allowed.flatMap((f) => {
      const scope = selectedScope(role, f.id);
      if (!role.grants.includes(f.id + ".v") || !scope) return [];
      return [
        {
          id: f.id,
          label: f.label,
          scope,
          metrics: selectedMetrics(role, f.id),
          actions: [...actionCodes].filter(
            (code) =>
              role.grants.includes(f.id + "." + code) &&
              cap.includes(f.id + "." + code),
          ),
        },
      ];
    });
    return { id, title, features, allowed, enabled: !!features.length };
  });
}
export function moveApp(role: Item, id: AppId, enable: boolean) {
  const app = appMatrix(role).find((a) => a.id === id);
  if (!app?.allowed.length || !editable(role) || typeof enable !== "boolean")
    throw Error("Ứng dụng vượt quyền hoặc bộ quyền được bảo vệ.");
  if (app.enabled === enable) return role;
  const grants = enable
    ? [...role.grants, ...app.allowed.map((f) => f.id + ".v")]
    : role.grants.filter(
        (g) => !app.allowed.some((f) => g.startsWith(f.id + ".")),
      );
  const data = { ...role.data, tier: tierOf(role) } as Item["data"];
  for (const f of app.allowed) {
    // New access starts with the narrowest scope and only the counter.
    if (enable) {
      data["scope." + f.id] = "assigned";
      data["metrics." + f.id] = "count";
    } else {
      delete data["scope." + f.id];
      delete data["metrics." + f.id];
    }
  }
  return { ...role, grants, data };
}
export type Moves = Partial<Record<AppId, boolean>>;
export function draftApps(role: Item, moves: Moves) {
  return Object.entries(moves).reduce(
    (r, [k, v]) => moveApp(r, k as AppId, v),
    role,
  );
}
export function saveApps(
  reg: Registry,
  ctx: Session,
  id: string,
  moves: Moves,
) {
  const before = active(reg.rows, "role").find((x) => x.id === id);
  if (!before || !editable(before)) throw Error("Chọn bộ quyền tùy chỉnh.");
  const next = draftApps(before, moves);
  if (next === before) throw Error("Chưa có thay đổi.");
  return saveRole(reg, ctx, next, true);
}
type Event = NonNullable<Registry["history"]>[number];
export function changeTiers(reg: Registry) {
  const map = new Map(reg.rows.map((x) => [x.id, x]));
  const result: { event: Event; tiers: Tier[]; apps: AppId[] }[] = [];
  // Rewind the append-only snapshots, so a later reassignment cannot relabel an old event.
  for (const event of reg.history ?? []) {
    const levels = new Set<Tier>(),
      apps = new Set<AppId>();
    function include(row?: Item) {
      if (!row) return;
      const roles =
        row.kind === "role" ? [row] : row.roles.map((id) => map.get(id));
      for (const role of roles)
        if (role?.kind === "role") {
          levels.add(tierOf(role));
          for (const a of appMatrix(role)) if (a.enabled) apps.add(a.id);
        }
    }
    include(event.after);
    if (event.before) map.set(event.before.id, event.before);
    else map.delete(event.after.id);
    include(event.before);
    if (["user", "role", "group"].includes(event.after.kind))
      result.push({ event, tiers: [...levels], apps: [...apps] });
  }
  return result;
}
