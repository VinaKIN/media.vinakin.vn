export const systemLinks = [
  { label: "Thông tin công ty", to: "5.1", path: "company-info" },
  { label: "Quản lý danh mục", to: "2.1", path: "category/organization" },
  { label: "Phân quyền", to: "3.10", path: "permission/access-control/user" },
  { label: "Tình hình sử dụng", to: "1.2", path: "usage" },
  { label: "Cấu hình mail server", to: "4.1", path: "mail-server" },
  { label: "Bảo mật nâng cao", to: "7.1", path: "security" },
  { label: "Thiết lập chung", to: "7.5", path: "general" },
  { label: "Nhật ký hoạt động", to: "7.2", path: "activity-log" },
  { label: "Thùng rác", to: "7.4", path: "trash" },
];

export function systemRoute(path: string) {
  if (/^[1-7]\.[1-9]\d?$/.test(path)) return path;
  if (path === "/system/permission/access-control/role") return "3.1";
  return systemLinks.find((item) => "/system/" + item.path === path)?.to;
}

export type Member = {
  id: string;
  team: string;
  name: string;
  role: string;
  roleName: string;
  base: string;
  locked: boolean;
  online?: boolean;
  edit: boolean;
};
export type DirectoryRow = Member & { email: string; phone: string; job: string };
const jobs: Record<string, string> = {
  admin: "Quản trị hệ thống",
  director: "Giám đốc",
  manager: "Trưởng phòng kinh doanh",
  sale: "Nhân viên kinh doanh",
  hr: "Chuyên viên nhân sự",
  finance: "Kế toán",
  marketing: "Marketing",
  stock: "Thủ kho",
};
// Caller supplies only people already visible to the active account.
export function directoryRows(visible: Member[], who: string, admin: boolean): DirectoryRow[] {
  return visible.map((p, i) => {
    const contact = admin || p.id === who;
    return {
      ...p,
      job: jobs[p.base] || p.roleName,
      email: contact ? p.id.toLowerCase() + "@example.test" : "",
      phone: contact && admin && i < 12 ? "0900 000 " + String(i + 1).padStart(3, "0") : "",
    };
  });
}
export const canLock = (actor: string, admin: boolean, target: Pick<Member, "id" | "base">) =>
  admin && target.id !== actor && !["admin", "director"].includes(target.base);
const fold = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d")
    .replace(/\s+/g, "");
export const accountFilters = {
  all: "Tất cả",
  active: "Hoạt động",
  online: "Có phiên mở",
  locked: "Đã khóa",
};
export type AccountFilter = keyof typeof accountFilters;
export function accountStatus(value: string | null): AccountFilter {
  return value && Object.hasOwn(accountFilters, value) ? (value as AccountFilter) : "all";
}
function matchesStatus(p: Member, status: AccountFilter) {
  switch (status) {
    case "locked":
      return p.locked;
    case "online":
      return !p.locked && !!p.online;
    case "active":
      return !p.locked;
    default:
      return true;
  }
}
export function directorySummary(visible: Member[]) {
  const locked = visible.filter((p) => p.locked).length;
  return {
    all: visible.length,
    active: visible.length - locked,
    locked,
    online: visible.filter((p) => matchesStatus(p, "online")).length,
  };
}
export function systemSearch(parts: string[][], query: string) {
  const text = fold(query);
  return parts
    .flatMap((names, group) =>
      names.map((label, index) => {
        const to = group + "." + (index + 1);
        const alias = systemLinks.find((link) => link.to === to)?.label;
        return { label, to, alias: alias !== label ? alias : undefined };
      }),
    )
    .filter((item) => fold([item.label, item.to, item.alias].join(" ")).includes(text));
}
export function filterDirectory(
  rows: DirectoryRow[],
  query: string,
  role: string,
  requested: number,
  size: number,
  options: { team?: string; status?: AccountFilter } = {},
) {
  const key = fold(query);
  const pool = rows.filter(
    (p) =>
      (!options.team || options.team === p.team) &&
      (!role || p.role === role) &&
      (!key ||
        [p.id, p.name, p.email, p.phone, p.job, p.team, p.roleName].some((v) => fold(v).includes(key))),
  );
  const matches = pool.filter((p) => matchesStatus(p, options.status || "all"));
  const limit = [10, 20, 50].includes(size) ? size : 20;
  const total = matches.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Number.isSafeInteger(requested) ? Math.max(1, Math.min(requested, pages)) : 1;
  const offset = (page - 1) * limit;
  return {
    items: matches.slice(offset, offset + limit),
    total,
    page,
    pages,
    limit,
    offset,
    summary: directorySummary(pool),
  };
}
export function appOrder(allowed: string[], order: string[]) {
  return [...new Set([...order.filter((code) => allowed.includes(code)), ...allowed])];
}
export type Shortcut = { code: string; name: string; href: string; icon: number };
export type Notice = { key: string; title: string; date: number; kind: string; app: string; to: string };
export type SystemState = {
  path: string;
  who: string;
  name: string;
  role: string;
  team: string;
  admin: boolean;
  create: boolean;
  ready: boolean;
  users: Member[];
  apps: Shortcut[];
  notices: Notice[];
  parts: string[][];
};

// Các đường dẫn cũ vẫn mở đúng bảng. Menu và thanh ngang dùng chung thứ tự.
export const permissionMenu = [
  { label: "Người dùng", to: "3.10", pages: ["3.10", "3.3", "3.7"] },
  { label: "Vai trò và nhóm", to: "3.1", pages: ["3.1", "3.8"] },
  { label: "Ứng dụng", to: "3.2", pages: ["3.2"] },
  { label: "Phê duyệt", to: "3.4", pages: ["3.4", "3.5"] },
  { label: "Quản trị", to: "3.6", pages: ["3.6", "3.9"] },
];

export function permissionSection(path: string) {
  return permissionMenu.find((group) => group.pages.includes(path));
}

export const operationTitles = [
  "Xem tổng hợp", "Xem chi tiết", "Thêm mới", "Chỉnh sửa", "Nhập Excel", "Xuất dữ liệu", "Duyệt",
];

// Chỉ mô tả quyền có hiệu lực sau khi đã giới hạn theo người, nhóm và ứng dụng.
export function activeOperations(ops: string) {
  return operationTitles.filter((_, index) => ops.includes(String(index)));
}
