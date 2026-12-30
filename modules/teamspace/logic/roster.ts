import { type Circle, type Directory } from "./people-data";
import { type Book, fold } from "./model";
import { circleList, starterTeams } from "./groups";
import { emptyDirectory } from "./intake";

const templates: [string, string, Circle["kind"], string[]][] = [
  ["VK_BLD", "BAN LÃNH ĐẠO", "Chức năng", ["N9"]],
  ["VK_KD", "TEAM KINH DOANH", "Phòng ban", ["N4", "N1", "N2"]],
  ["VK_DN", "TEAM ĐÀ NẴNG", "Khu vực", []],
  ["VK_HN", "TEAM HÀ NỘI", "Khu vực", ["N2", "N8"]],
  ["VK_HCM", "TEAM HỒ CHÍ MINH", "Khu vực", ["N1", "N7"]],
  ["VK_KT", "TEAM KỸ THUẬT", "Phòng ban", ["N5"]],
];

// Chỉ thay các nhóm mặc định của bản mẫu. Giữ nhóm tùy chỉnh và mọi ủy quyền.
export function withTeams(book: Book): Book {
  if (book.directory?.teamLayout === 6) return book;
  const d = book.directory ?? emptyDirectory(),
    groups = circleList(d);
  const original = (g: Circle) =>
    starterTeams.some(
      ([name, kind], i) =>
        g.id === "N" + (i + 1) &&
        g.name === name &&
        g.kind === kind &&
        !g.delegated &&
        !g.description,
    );
  const source = groups.filter(original),
    remaining = groups.filter((x) => !original(x));
  const circles: Circle[] = [];
  for (const [id, name, kind, prior] of templates) {
    if (remaining.some((g) => g.id === id || fold(g.name) === fold(name)))
      continue;
    const members = new Set(
      source.filter((g) => prior.includes(g.id)).flatMap((g) => g.members),
    );
    const lead = source.find((g) => g.id === prior[0])?.lead || "";
    if (kind === "Khu vực" && source.length) {
      for (const p of book.staff) {
        const branch = d.profiles[p.id]?.base.branch;
        if (!branch || p.phase !== 2) continue;
        if (name === "TEAM " + branch.toUpperCase()) members.add(p.id);
        else members.delete(p.id);
      }
    }
    circles.push({
      id,
      name,
      kind,
      lead: members.has(lead) ? lead : "",
      members: [...members],
      delegated: false,
      description: "",
    });
  }
  return {
    ...book,
    directory: { ...d, teamLayout: 6, circles: [...circles, ...remaining] },
  };
}
export type RosterChange =
  | { kind: "sortTeams"; groups: string[] }
  | { kind: "archiveProfile"; reason: string }
  | { kind: "restoreProfile" };
type Member = { id: string; active: boolean; manager: string; left: boolean };
export function changeRoster(
  d: Directory,
  id: string,
  c: RosterChange,
  people: Member[],
  now: string,
) {
  const target = people.find((p) => p.id === id);
  if (!target) throw Error("Không tìm thấy hồ sơ.");
  const bin = d.rosterBin ?? [],
    archived = bin.find((x) => x.id === id);
  const circles = circleList(d);
  if (c.kind === "restoreProfile") {
    if (!archived) throw Error("Hồ sơ không có trong thùng rác.");
    d.rosterBin = bin.filter((x) => x.id !== id);
    if (target.active)
      for (const g of circles)
        if (
          archived.groups.includes(g.id) &&
          !g.delegated &&
          !g.members.includes(id)
        )
          g.members.push(id);
    d.circles = circles;
    return ["Khôi phục nhân sự", "Đã đưa lại vào danh sách"];
  }
  if (archived) throw Error("Hồ sơ đã vào thùng rác.");
  const prior = circles.filter((g) => g.members.includes(id)).map((g) => g.id);
  if (c.kind === "archiveProfile") {
    if (!c.reason.trim() || c.reason.length > 120)
      throw Error("Cần lý do xóa, tối đa 120 ký tự.");
    if (people.some((p) => p.active && p.manager === id))
      throw Error("Cần bàn giao nhân viên trước khi xóa.");
    if (
      circles.some(
        (g) => g.lead === id || (g.delegated && g.members.includes(id)),
      )
    )
      throw Error("Cần bàn giao nhóm và quyền được ủy nhiệm trước.");
    d.rosterBin = [
      ...bin,
      { id, at: now, reason: c.reason.trim(), groups: prior },
    ];
    for (const g of circles) g.members = g.members.filter((x) => x !== id);
    d.circles = circles;
    return ["Xóa khỏi danh sách nhân sự", "Có thể khôi phục"];
  }
  if (
    !target.active ||
    new Set(c.groups).size !== c.groups.length ||
    c.groups.some((key) => !circles.some((g) => g.id === key))
  )
    throw Error("Kiểm tra nhóm và trạng thái nhận việc.");
  for (const g of circles) {
    const selected = c.groups.includes(g.id);
    if (selected === g.members.includes(id)) continue;
    if (g.lead === id || g.delegated)
      throw Error(
        "Cần điều chỉnh trưởng nhóm và quyền ủy nhiệm tại Quản lý nhóm.",
      );
    g.members = selected
      ? [...g.members, id]
      : g.members.filter((x) => x !== id);
  }
  d.circles = circles;
  return ["Sắp xếp nhóm", prior.length + " → " + c.groups.length + " nhóm"];
}
