import type { Changes, DB } from "./sales-model";

// Public sample data only. Live authorization belongs to the internal service.
export type TeamViewer = { id: string; team: string };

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
      result[id] = row;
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
      prior === row ||
      (prior && JSON.stringify(prior) === JSON.stringify(row))
    )
      continue;
    if (prior && (!Object.hasOwn(permitted, id) || prior.kind !== row.kind))
      fail();
    if (row.kind === "customer") {
      if (row.team && row.team !== team) fail();
      rows[id] = { ...row, team };
    }
    changed.push(id);
  }
  const after = teamScope({ ...before, ...rows }, viewer);
  if (changed.some((id) => !Object.hasOwn(after, id))) fail();
  return { ...next, rows };
}
