import type { Row } from "./directory";
import type { Directory, Course, Circle } from "./people-data";
import { officialContract } from "./readiness";
import { fold } from "./model";

export function roster(rows: Row[], d: Directory) {
  const archived = new Set(d.rosterBin?.map((x) => x.id));
  return rows.filter((p) => !archived.has(p.id));
}

export function phaseOf(p: Row, day: string) {
  if (p.quit) return p.left && p.info.exit === 4 ? "closed" : "handover";
  if (!p.active || p.info.stage < 5) return "intake";
  if (p.info.stage === 5 || officialContract(p, day)?.kind === "Thử việc")
    return "trial";
  return "working";
}

export function staffing(rows: Row[], group: Circle, target?: number) {
  const members = new Set(group.members);
  const count = rows.filter((p) => p.active && members.has(p.id)).length;
  return { count, gap: target === undefined ? undefined : target - count };
}

export function skillState(c: Course, day: string) {
  if (c.issued > day) return "Chưa đến ngày";
  if (c.end && c.end < day) return "Hết hạn";
  return c.percent === 100 ? "Đạt" : "Đang học";
}
export function hasSkill(p: Row, name: string, day: string) {
  return p.info.courses.some(
    (c) => fold(c.name) === fold(name) && skillState(c, day) === "Đạt",
  );
}
