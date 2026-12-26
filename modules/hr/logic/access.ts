import { type Book, type Command, type Role, type UserAccess, roles } from "../types";
import { roleOf, names } from "./calendar";
import { matrix } from "./role-matrix";

export const scopeText = { self: "Bản thân", team: "Đội phụ trách", unit: "Đơn vị", company: "Toàn công ty" };
export function scopeOptions(role: Role): UserAccess["scope"][] {
  return role === "hr" || role === "director"
    ? ["company", "unit", "team", "self"]
    : role === "manager"
      ? ["team", "self"]
      : ["self"];
}
export function accessFor(db: Book, employee: string): UserAccess {
  const base = roleOf(employee);
  return (
    db.access?.users.find((a) => a.employee === employee) ?? {
      employee,
      locked: false,
      profiles: [base],
      scope: scopeOptions(base)[0],
    }
  );
}
export function accessScope(db: Book, employee: string, role: Role) {
  const scope = accessFor(db, employee).scope;
  return scopeOptions(role).includes(scope) ? scope : "self";
}
export function usable(db: Book, id: string, today?: string) {
  const p = db.employees.find((e) => e.id === id);
  return !!p?.active && !(today && p.left && p.left <= today) && !accessFor(db, id).locked;
}
export function grants(db: Book, id: string, area: string, action: string) {
  const a = accessFor(db, id),
    role = roleOf(id);
  if (a.locked) return false;
  if (!matrix(role)[area]?.some((right) => right === action)) return false;
  return a.profiles.some((key) => {
    if (key === role) return true;
    const profile = db.access?.profiles.find((p) => p.id === key && p.base === role);
    return (
      !!profile && !profile.denied.includes(area + "/Xem") && !profile.denied.includes(area + "/" + action)
    );
  });
}
export function updateAccess(
  db: Book,
  actor: string,
  c: Extract<Command, { action: "accessProfile" | "userAccess" }>,
  today: string,
) {
  if (
    !usable(db, actor, today) ||
    !grants(db, actor, "Người dùng", "Thiết lập") ||
    accessFor(db, actor).scope !== "company"
  )
    throw Error("Bạn không có quyền quản trị truy cập.");
  const store = (db.access ??= { version: 1, profiles: [], users: [] });
  if (c.action === "accessProfile") {
    const p = c.profile;
    if (
      !p.name.trim() ||
      !Object.hasOwn(roles, p.base) ||
      Object.hasOwn(roles, p.id) ||
      store.profiles.some((s) => s.id === p.id || s.name.toLowerCase() === p.name.trim().toLowerCase()) ||
      Object.values(roles).some((v) => v.toLowerCase() === p.name.trim().toLowerCase())
    )
      throw Error("Tên hoặc mã vai trò đã tồn tại.");
    const choices = Object.entries(matrix(p.base)).flatMap(([a, rs]) => rs.map((r) => a + "/" + r));
    if (p.denied.some((d) => !choices.includes(d))) throw Error("Quyền ngoài vai trò gốc.");
    store.profiles.push(structuredClone(p));
    return;
  }
  const a = c.account,
    role = roleOf(a.employee);
  if (
    !db.employees.some((e) => e.id === a.employee) ||
    !scopeOptions(role).includes(a.scope) ||
    !a.profiles.length ||
    new Set(a.profiles).size !== a.profiles.length ||
    a.profiles.some((id) => id !== role && !store.profiles.some((p) => p.id === id && p.base === role))
  )
    throw Error("Phạm vi hoặc vai trò vượt quyền gốc.");
  store.users = [...store.users.filter((p) => p.employee !== a.employee), structuredClone(a)];
  if (
    !usable(db, names.hr, today) ||
    !grants(db, names.hr, "Người dùng", "Thiết lập") ||
    accessFor(db, names.hr).scope !== "company"
  )
    throw Error("Không thể gỡ người quản trị cuối cùng.");
}
const operations: Partial<Record<Command["action"], [string, string]>> = {
  employees: ["Hồ sơ", "Sửa"],
  team: ["Hồ sơ", "Sửa"],
  project: ["Hồ sơ", "Sửa"],
  shift: ["Danh mục ca", "Thêm"],
  assign: ["Phân ca", "Thêm"],
  job: ["Phân ca", "Thêm"],
  punch: ["Mốc công", "Thêm"],
  review: ["Mốc công", "Duyệt"],
  viewProof: ["Mốc công", "Xem"],
  request: ["Đơn từ", "Thêm"],
  draft: ["Đơn từ", "Thêm"],
  peerDecision: ["Đơn từ", "Sửa"],
  approve: ["Đơn từ", "Duyệt"],
  approveMany: ["Đơn từ", "Duyệt"],
  acceptRecall: ["Đơn từ", "Duyệt"],
  denyRecall: ["Đơn từ", "Duyệt"],
  return: ["Đơn từ", "Duyệt"],
  reject: ["Đơn từ", "Duyệt"],
  binDraft: ["Đơn từ", "Xóa"],
  restoreDraft: ["Đơn từ", "Sửa"],
  cover: ["Đơn từ", "Duyệt"],
  assignReviewer: ["Đơn từ", "Duyệt"],
  exportRequests: ["Đơn từ", "Xuất"],
  export: ["Bảng công", "Xuất"],
  lock: ["Bảng công", "Khóa"],
  send: ["Bảng công", "Khóa"],
  templates: ["Biểu mẫu", "Sửa"],
  regulation: ["Quy định", "Sửa"],
  policy: ["Quy định", "Sửa"],
  schedule: ["Lịch báo cáo", "Sửa"],
  accessProfile: ["Người dùng", "Thiết lập"],
  userAccess: ["Người dùng", "Thiết lập"],
};
export function checkAccess(db: Book, actor: string, c: Command, today: string) {
  if (!usable(db, actor, today)) throw Error("Tài khoản không còn quyền truy cập.");
  const right = operations[c.action];
  const ok = (area: string, act: string) => grants(db, actor, area, act);
  if (right && !ok(...right)) throw Error("Bạn không có quyền thực hiện thao tác này.");
  if (c.action === "device" && !ok("Thiết bị", c.op === "register" ? "Thêm" : "Duyệt"))
    throw Error("Bạn không có quyền quản lý thiết bị.");
  if (
    c.action === "employees" &&
    c.rows.some((p) => !db.employees.some((e) => e.id === p.id)) &&
    !ok("Hồ sơ", "Thêm")
  )
    throw Error("Bạn không có quyền thêm nhân sự.");
  if (
    (c.action === "regulation" || c.action === "policy" || c.action === "templates") &&
    !ok(c.action === "templates" ? "Biểu mẫu" : "Quy định", "Thiết lập")
  )
    throw Error("Bạn không có quyền thiết lập.");
  if (["export", "lock", "send"].includes(c.action) && accessFor(db, actor).scope !== "company")
    throw Error("Cần quyền toàn công ty cho bảng công tổng hợp.");
}
export function canImport(db: Book, id: string, sheet: string) {
  const which: Record<string, string> = {
    NHAN_VIEN: "Hồ sơ",
    PHONG_BAN: "Hồ sơ",
    CONG_TRINH: "Hồ sơ",
    CA_LAM_VIEC: "Danh mục ca",
    PHAN_CA: "Phân ca",
    PHAN_CONG: "Phân ca",
    THIET_BI: "Thiết bị",
    QUY_DINH: "Quy định",
    LICH_BAO_CAO: "Lịch báo cáo",
    SO_DU_PHEP: "Hồ sơ",
    OT_DAU_KY: "Hồ sơ",
    NGAY_LE: "Hồ sơ",
    LOAI_NGHI: "Hồ sơ",
    COT_CONG: "Hồ sơ",
    MA_CHAM: "Hồ sơ",
    TRE_SOM: "Đơn từ",
    CAP_NHAT_CONG: "Đơn từ",
    DOI_CA: "Đơn từ",
    TU_XA: "Đơn từ",
    NGHI_PHEP: "Đơn từ",
    CONG_TAC: "Đơn từ",
    LAM_THEM: "Đơn từ",
  };
  if (["COT_CONG", "LOAI_NGHI", "NGAY_LE"].includes(sheet) && !grants(db, id, "Quy định", "Thiết lập"))
    return false;
  return grants(db, id, which[sheet] ?? "Mốc công", "Nhập");
}
