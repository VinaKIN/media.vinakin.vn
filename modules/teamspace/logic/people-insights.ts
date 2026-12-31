import type { Row } from "./directory";
import { hasSkill, skillState } from "./workforce";

// Chỉ nhận các dòng đã lọc theo quyền và bỏ hồ sơ lưu trữ.
export function branches(rows: Row[]) {
  return ["Hà Nội", "Đà Nẵng", "Hồ Chí Minh", "Chưa xác định"].map((name) => ({
    name,
    staff: rows.filter((p) => p.active && p.branch === name),
  }));
}

export function movements(rows: Row[], month: string, day: string) {
  const inMonth = (date: string) => date.startsWith(month + "-") && date <= day;
  return {
    joined: rows.filter((p) => (p.active || p.left) && inMonth(p.joined)),
    transferred: rows.filter((p) =>
      p.info.orders.some((o) => o.kind === "Điều chuyển" && inMonth(o.on)),
    ),
    promoted: rows.filter((p) =>
      p.info.orders.some((o) => o.kind === "Bổ nhiệm" && inMonth(o.on)),
    ),
    left: rows.filter((p) => p.quit && inMonth(p.quit.on)),
  };
}

export function currentSkills(p: Row, day: string) {
  return [
    ...new Set(
      p.info.courses
        .filter((c) => skillState(c, day) === "Đạt")
        .map((c) => c.name),
    ),
  ];
}

export function substitutes(
  rows: Row[],
  source: string,
  day: string,
  skill: string,
) {
  const from = rows.find((p) => p.active && p.id === source);
  if (!from) return [];
  const skills = currentSkills(from, day);
  if (skill && !skills.includes(skill)) return [];
  return rows
    .filter((p) => p.id !== source && p.active && !p.quit)
    .map((p) => ({
      p,
      matches: skills.filter((name) => hasSkill(p, name, day)),
    }))
    .filter(({ matches }) =>
      skill ? matches.includes(skill) : matches.length > 0,
    )
    .sort(
      (a, b) =>
        b.matches.length - a.matches.length ||
        a.p.name.localeCompare(b.p.name, "vi"),
    );
}
