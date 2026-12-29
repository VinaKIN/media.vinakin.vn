import type { Changes, DB } from "./sales-model";

// Public sample data only. Live authorization belongs to the internal service.
export type TeamSale = { id: string; team: string; name: string };
export type TeamViewer = {
  id: string;
  team: string;
  sale?: boolean;
  sales?: readonly TeamSale[];
};

export function teamSale(viewer: TeamViewer, id?: string) {
  return viewer.sales?.find((s) => s.id === id && s.team === viewer.team && !!s.id);
}

// NV01 is the original CRM sample profile. This field is for legacy display
// and handover only. Never use it to decide who can access an account.
export function repFor(s: TeamSale) {
  return s.id === "NV01" ? "Hoàng Anh" : s.name + " · " + s.id;
}

export function verifiedTeam(viewer?: TeamViewer) {
  const code = viewer?.team;
  return viewer?.id?.trim() && code && code.trim() === code ? code : "";
}

const references = [
  "customer",
  "deal",
  "quote",
  "order",
  "contact",
  "target",
  "mergedInto",
] as const;

// The standalone sample role has no verified team. Keep its own old fixtures,
// but never reintroduce a V5 customer through e.g. a shared deal or a note.
export function withoutTeams(db: DB): DB {
  const excluded = new Set<string>();
  const dependents = new Map<string, string[]>();
  for (const r of Object.values(db)) {
    if (r.kind === "customer" && (r.team || r.assignedSaleId)) excluded.add(r.id);
    for (const field of references) {
      if (field === "contact" && r.kind === "customer") continue;
      const ref = r[field];
      if (!ref) continue;
      if (!dependents.has(ref)) dependents.set(ref, []);
      dependents.get(ref)!.push(r.id);
    }
  }
  for (const id of excluded)
    for (const child of dependents.get(id) ?? []) excluded.add(child);
  return excluded.size
    ? Object.fromEntries(Object.entries(db).filter(([id]) => !excluded.has(id)))
    : db;
}

export function teamScope(db: DB, viewer?: TeamViewer): DB {
  const team = verifiedTeam(viewer);
  const memo = new Map<string, boolean>();
  const allowed = (id: string, depth: number): boolean => {
    if (!team || depth > 32 || !Object.hasOwn(db, id)) return false;
    if (memo.has(id)) return memo.get(id)!;
    const row = db[id];
    if (row.id !== id) return false;
    memo.set(id, false);
    if (row.kind === "customer") {
      if (row.team !== team) return false;
      if (viewer?.sale && (row.assignedSaleId !== viewer.id || !teamSale(viewer, viewer.id)))
        return false;
    } else if (row.kind === "note") {
      if (!row.target) return false;
    } else if (!row.customer && !row.order && !row.quote && !row.deal) {
      return false;
    }
    for (const field of references) {
      // The customer form stores a display name here. Documents store an ID.
      if (field === "contact" && row.kind === "customer") continue;
      const ref = row[field];
      if (ref && !allowed(ref, depth + 1)) return false;
    }
    memo.set(id, true);
    return true;
  };
  const result: DB = {};
  for (const [id, row] of Object.entries(db)) {
    if (row.kind === "config") {
      const copy = { ...row };
      delete copy.imports;
      delete copy.repGoals;
      result[id] = copy;
    } else if (["product", "category", "policy", "lot"].includes(row.kind)) {
      result[id] = row;
    } else if (allowed(id, 0)) {
      if (viewer?.sales && row.kind === "customer") {
        const owner = teamSale(viewer, row.assignedSaleId);
        result[id] = { ...row, assignedSaleId: owner?.id, rep: owner ? repFor(owner) : "" };
      } else result[id] = row;
    }
  }
  return result;
}

// Validate a complete batch before writing. Retain untouched rows of other teams.
export function teamChanges(
  before: DB,
  permitted: DB,
  next: Changes,
  viewer: TeamViewer,
  assignments: ReadonlyMap<string, string> = new Map(),
): Changes {
  const fail = () => {
    throw Error("Hồ sơ ngoài phạm vi đội hoặc chưa xác minh được mã đội.");
  };
  const team = verifiedTeam(viewer);
  if (!team) fail();
  const changed: string[] = [];
  const rows = { ...next.rows };
  for (const [id, row] of Object.entries(rows)) {
    const prior = before[id];
    if (
      !assignments.has(id) &&
      (prior === row || (prior && JSON.stringify(prior) === JSON.stringify(row)))
    )
      continue;
    if (prior && (!Object.hasOwn(permitted, id) || prior.kind !== row.kind))
      fail();
    if (row.kind === "customer") {
      if (row.team && row.team !== team) fail();
      if (viewer.sale && (assignments.has(id) ||
          (prior && prior.assignedSaleId !== viewer.id) ||
          (row.assignedSaleId && row.assignedSaleId !== viewer.id))) fail();
      const chosen = assignments.has(id);
      const owner = teamSale(viewer, viewer.sale ? viewer.id :
        chosen ? assignments.get(id) : prior?.assignedSaleId);
      if ((chosen || viewer.sale) && !owner)
        throw Error("Chọn Sale đang hoạt động trong đội.");
      rows[id] = {
        ...row, team, assignedSaleId: owner?.id, rep: owner ? repFor(owner) : "",
      };
    }
    changed.push(id);
  }
  const after = teamScope({ ...before, ...rows }, viewer);
  if (changed.some((id) => !Object.hasOwn(after, id))) fail();
  return { ...next, rows };
}
