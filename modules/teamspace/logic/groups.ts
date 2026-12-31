import { circleSchema, type Circle, type Directory } from "./people-data";
import { seed, schema, fold, type Person } from "./model";
import { blank, emptyDirectory } from "./intake";

type Member = { id: string; active: boolean; manager: string };
export type TeamChange =
  | { kind: "circle"; value: Circle; create: boolean }
  | { kind: "rankCircle"; code: string; shift: -1 | 1 }
  | { kind: "partners"; ids: string[] };
export const starterTeams: [string, Circle["kind"], number][] = [
  ["Sale TP.HCM", "Khu vực", 4],
  ["Sale Hà Nội", "Khu vực", 8],
  ["Nội thất", "Dự án", 4],
  ["Kinh doanh", "Phòng ban", 9],
  ["Kỹ thuật", "Phòng ban", 3],
  ["Sale dưới 1 năm", "Chức năng", 4],
  ["Chi nhánh TP.HCM", "Khu vực", 9],
  ["Trụ sở Hà Nội", "Khu vực", 18],
  ["Ban lãnh đạo", "Chức năng", 3],
];
export function circleList(d: Directory): Circle[] {
  return (
    d.circles ??
    starterTeams.map(([name, kind], i) => ({
      name,
      kind,
      id: "N" + (i + 1),
      lead: "",
      description: "",
      members: [],
      delegated: false,
    }))
  );
}
export function memberSample(day: string) {
  const b = seed(day),
    d = emptyDirectory();
  const names = [
    "An Phúc",
    "Bảo Khôi",
    "Bích Thảo",
    "Hải Sơn",
    "Thùy An",
    "Tú Uyên",
    "Đông Quân",
    "Mộc Lan",
    "Trí Anh",
    "Vân Hà",
    "Linh Chi",
    "Thanh Phong",
    "Mai Khuê",
  ];
  names.forEach((name, i) => {
    const p: Person = {
      name,
      id: "MH" + String(i + 13).padStart(3, "0"),
      org: i === 4 ? "CT" : "VP",
      title: [
        "Chuyên viên kinh doanh",
        "Thiết kế nội thất",
        "Kỹ thuật bán hàng",
        "Điều phối dự án",
      ][i % 4],
      joined: day,
      shift: i === 4 ? "CA_CT" : "HC",
      phase: 2,
    };
    b.staff.push(p);
  });
  const members = b.staff.filter((x) => x.phase === 2);
  members.forEach((p, i) => {
    const info = blank(p);
    info.base.branch =
      i % 3 === 0 ? "Hồ Chí Minh" : i % 3 === 1 ? "Hà Nội" : "Đà Nẵng";
    info.details = { workEmail: "thanhvien" + (i + 1) + "@example.test" };
    // Chỉ tạo cùng bộ hồ sơ mẫu mới. Không bổ sung chứng chỉ cho hồ sơ đã lưu.
    if (p.title.includes("kinh doanh"))
      info.courses.push({ name: "Tư vấn hệ nhôm", issued: day, end: "", percent: 100 });
    if (p.title.includes("Kỹ thuật") || p.title.includes("Thiết kế"))
      info.courses.push({ name: "Đọc bản vẽ", issued: day, end: "", percent: 100 });
    if (i > 2) {
      info.base.manager = members[i % 3].id;
    }
    if (i === 8 || i === 9)
      info.contracts.push({
        number: "TV-" + p.id,
        kind: "Thử việc",
        on: p.joined,
        end: new Date(Date.parse(day) + 30 * 86400000)
          .toISOString()
          .slice(0, 10),
        signer: "Đại diện mẫu",
        terms: "Thử việc",
      });
    d.profiles[p.id] = info;
  });
  d.circles = circleList(d).map((c, i) => {
    const ids = Array.from(
      { length: starterTeams[i][2] },
      (_, k) => members[i === 8 ? k : (i * 5 + k) % members.length].id,
    );
    return { ...c, members: ids, lead: ids[0] };
  });
  d.partners = { [members[3].id]: [members[1].id, members[2].id] };
  return schema.parse({ ...b, directory: d });
}
export function groupScope(d: Directory, role: string, people: Member[]) {
  const active = new Set(people.filter((p) => p.active).map((p) => p.id));
  const groups = circleList(d);
  const admin = role === "hr" || role === "operations";
  const mine = groups.filter(
    (g) => g.members.includes(role) && active.has(role),
  );
  const delegated = mine.filter((g) => g.delegated && g.lead === role);
  const allowed = new Set(
    admin
      ? [...active]
      : delegated.flatMap((g) => g.members.filter((id) => active.has(id))),
  );
  return {
    admin,
    allowed,
    canCreate: admin || delegated.length > 0,
    groups: admin ? groups : mine,
    editable: (g: Circle) => admin || delegated.some((c) => c.id === g.id),
  };
}
export function updateGroups(
  d: Directory,
  role: string,
  id: string,
  command: TeamChange,
  people: Member[],
) {
  const groups = circleList(d);
  const scope = groupScope(d, role, people);
  const deny = () => {
    throw Error("Bạn không có quyền thay đổi nhóm này.");
  };
  if (command.kind === "partners") {
    if (!scope.admin) deny();
    const person = people.find((p) => p.id === id && p.active);
    if (
      !person ||
      command.ids.some(
        (x) => x === id || x === person.manager || !scope.allowed.has(x),
      ) ||
      new Set(command.ids).size !== command.ids.length
    )
      throw Error(
        "Kiểm tra quản lý chính, người trùng hoặc không còn hoạt động.",
      );
    d.partners = { ...d.partners, [id]: command.ids };
    return ["Cập nhật quản lý phối hợp", command.ids.length + " người"];
  }
  if (command.kind === "rankCircle") {
    if (!scope.admin) deny();
    const from = groups.findIndex((c) => c.id === command.code),
      to = from + command.shift;
    if (from < 0 || !groups[to] || Math.abs(command.shift) !== 1)
      throw Error("Vị trí nhóm không hợp lệ.");
    [groups[from], groups[to]] = [groups[to], groups[from]];
    d.circles = groups;
    return ["Sắp xếp nhóm", groups[to].name];
  }
  const result = circleSchema.safeParse(command.value);
  if (!result.success) throw Error("Kiểm tra tên, mã và loại nhóm.");
  const group = result.data,
    prior = groups.find((g) => g.id === group.id);
  if (command.create ? !scope.canCreate : !prior || !scope.editable(prior))
    deny();
  if (command.create && prior) throw Error("Mã nhóm đã được sử dụng.");
  if (
    !scope.admin &&
    (group.lead !== role || group.delegated !== (prior?.delegated ?? false))
  )
    deny();
  if (
    groups.some((g) => g.id !== group.id && fold(g.name) === fold(group.name))
  )
    throw Error("Tên nhóm đã tồn tại.");
  if (
    !scope.admin &&
    prior &&
    group.members.some((x) => !prior.members.includes(x))
  )
    deny();
  if (group.members.some((x) => !scope.allowed.has(x)))
    throw Error("Thành viên ngoài phạm vi hoặc đã ngừng làm việc.");
  if (new Set(group.members).size !== group.members.length)
    throw Error("Trùng thành viên.");
  if (
    (group.lead && !group.members.includes(group.lead)) ||
    (!group.lead && group.delegated)
  )
    throw Error("Trưởng nhóm phải là thành viên đang làm việc.");
  if (prior) groups[groups.indexOf(prior)] = group;
  else groups.push(group);
  d.circles = groups;
  return [
    prior ? "Cập nhật nhóm" : "Tạo nhóm",
    group.name +
      " · " +
      group.members.length +
      " thành viên" +
      (group.delegated ? " · Đã giao quyền quản lý nhóm" : ""),
  ];
}
