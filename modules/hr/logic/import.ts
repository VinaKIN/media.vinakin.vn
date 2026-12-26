import { effective } from "./rules";
import { EmployeeSchema, organs, type Employee, type Book, type Org } from "../types";
export const columns = {
  id: "Mã nhân viên",
  name: "Họ tên",
  code: "Mã chấm công",
  org: "Đơn vị",
  title: "Chức danh",
  shift: "Ca",
  balance: "Phép đầu kỳ",
  active: "Trạng thái",
};
export type Column = keyof typeof columns;
export const columnsList = Object.keys(columns) as Column[];
export const required = columnsList.slice(0, 6);
export const fold = (s: string) =>
  s
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ");
export const mapping = (headers: string[]) =>
  Object.fromEntries(
    columnsList.map((key) => [
      key,
      headers.findIndex((h) =>
        [
          columns[key],
          key,
          ...{
            id: ["Mã NV"],
            name: ["Tên nhân viên", "Họ và tên"],
            org: ["Phòng ban"],
            title: ["Vị trí"],
            shift: ["Mã ca"],
            balance: ["Ngày phép"],
            code: ["Mã CC"],
            active: ["Trạng thái làm việc"],
          }[key],
        ].some((x) => fold(x) === fold(h)),
      ),
    ]),
  ) as Record<Column, number>;
export function validateRows(db: Book, data: string[][], map: Record<Column, number>, today: string) {
  const errors: string[] = [],
    records: Employee[] = [];
  const indices = Object.values(map).filter((x) => x >= 0);
  if (required.some((k) => !(map[k] >= 0)) || indices.length !== new Set(indices).size)
    return { errors: ["Thiếu cột bắt buộc hoặc ghép trùng cột."], records };
  if (!data.length || data.length > 2000) return { errors: ["Cần từ 1 đến 2.000 dòng."], records };
  const codes = new Set<string>(),
    ids = new Set<string>();
  data.forEach((row, i) => {
    const get = (k: Column) => row[map[k]]?.trim() ?? "";
    const id = get("id").toUpperCase(),
      old = db.employees.find((p) => p.id === id),
      code = get("code").toUpperCase();
    const org = (Object.keys(organs) as Org[]).find(
      (k) => k === get("org").toUpperCase() || fold(organs[k]) === fold(get("org")),
    );
    const shift = get("shift").toUpperCase(),
      status = fold(get("active"));
    const error = (s: string) => errors.push("Dòng " + (i + 2) + " · " + s);
    const rules = effective(db, org ?? "", today);
    const value = EmployeeSchema.safeParse({
      ...old,
      id,
      code,
      name: get("name"),
      org,
      shift,
      title: get("title"),
      balance: get("balance")
        ? Number(get("balance").replace(",", "."))
        : (old?.balance ?? (rules.leave?.enabled ? 0 : rules.policy.annual)),
      active: status ? status === "dang lam" : (old?.active ?? true),
      joined: old?.joined ?? today,
      device: old?.device ?? "Chưa đăng ký",
    });
    if (!value.success)
      error(
        "Kiểm tra " + value.error.issues.map((v) => columns[v.path[0] as Column] ?? "dữ liệu").join(", "),
      );
    if (ids.has(id)) error("Trùng mã nhân viên.");
    if (codes.has(code) || db.employees.some((e) => e.code === code && e.id !== id))
      error("Trùng mã chấm công.");
    if (!db.shifts.some((s) => s.id === shift)) error("Mã ca chưa có.");
    if (status && !["dang lam", "da nghi"].includes(status))
      error("Trạng thái cần là Đang làm hoặc Đã nghỉ.");
    if (value.success) records.push(value.data);
    codes.add(code);
    ids.add(id);
  });
  return { errors, records };
}
