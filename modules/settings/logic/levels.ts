import {
  active,
  applyOperatorEntry,
  bases,
  blank,
  builtIn,
  ceiling,
  functions,
  rolesOf,
  type Base,
  type Registry,
  type Item,
} from "./registry";
import { accounts } from "./preview-identity";

export const levels = {
  operator: "Vận hành",
  board: "BLĐ",
  department: "Phòng ban",
  employee: "Nhân viên",
} as const;
export type Tier = keyof typeof levels;
export const scopes = {
  company: "Toàn công ty",
  unit: "Phòng ban",
  team: "Đội phụ trách",
  assigned: "Hồ sơ được giao",
} as const;
export type Scope = keyof typeof scopes;
export const root = "TK-VH";
export const rootRole = "VT-VH";
export type Session = { operatorId: string; version: number; at: string };
export type Assignment = {
  unit: string;
  head: string;
  tier: Tier;
  role: string;
};
export type Person = { id: string; name: string };
export type Account = Assignment & {
  profile?: string;
  id: string;
  name: string;
  email: string;
  state: string;
  person: string;
};
const metrics: Record<string, string[]> = {
  company: ["Thương hiệu", "Chi nhánh"],
  users: ["Người hoạt động", "Chờ kích hoạt"],
  rights: ["Vai trò", "Nhóm"],
  connect: ["Kênh kết nối", "Cảnh báo"],
  contacts: ["Khách mới", "Khách đang chăm sóc"],
  deals: ["Giá trị cơ hội", "Tỷ lệ thắng"],
  quote: ["Doanh số", "Số đơn đã duyệt"],
  debt: ["Dư nợ", "Quá hạn"],
  stock: ["Số lượng tồn", "Hàng sắp hết"],
  goods: ["Lượng nhập", "Lượng xuất"],
  people: ["Đang làm việc", "Biến động nhân sự"],
  time: ["Ngày công", "Giờ làm thêm"],
  payroll: ["Tổng lương", "Thực nhận"],
  source: ["Khách tiềm năng", "Tỷ lệ chuyển đổi"],
  work: ["Hoàn thành", "Trễ hạn"],
};
export function indicators(id: string) {
  return ["Số lượng", ...(metrics[id] ?? [])].map((name, i) => ({
    id: i ? "m" + i : "count",
    name,
  }));
}
export function tierOf(role?: Item): Tier {
  if (role?.id === rootRole && role.data.operator === "root") return "operator";
  if (
    role?.data.tier &&
    ["board", "department", "employee"].includes(role.data.tier)
  )
    return role.data.tier as Tier;
  if (role?.data.base === "director") return "board";
  return ["sale", "technical", "marketing", "purchasing"].includes(
    role?.data.base ?? "",
  )
    ? "employee"
    : "department";
}
export function baseOptions(tier: Tier) {
  return (Object.keys(bases) as Base[]).filter((b) =>
    tier === "board"
      ? b === "director"
      : tier === "operator"
        ? b === "admin"
        : b !== "admin" &&
          b !== "director" &&
          (tier === "employee" ? b !== "manager" : b !== "sale"),
  );
}
export function ranges(base: Base, tier: Tier): Scope[] {
  if (tier === "operator") return ["company"];
  if (tier === "employee" || base === "sale") return ["assigned"];
  if (base === "manager") return ["team", "assigned"];
  if (tier === "board") return ["company", "unit", "assigned"];
  return ["unit", "assigned"];
}
export function roleTemplate(base: Base, tier: Tier) {
  return blank("role", "", "", { base, tier });
}
function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw Error(reason);
}
export function withOperator(reg: Registry): Registry {
  const role = reg.rows.find((x) => x.id === rootRole),
    user = reg.rows.find((x) => x.id === root);
  if (role || user) {
    check(
      role?.kind === "role" &&
        role.data.operator === "root" &&
        !role.removed &&
        user?.kind === "user" &&
        user.data.operator === "root" &&
        !user.removed,
      "Trùng mã dành riêng cho Vận hành. Giữ nguyên sổ cũ.",
    );
    return reg;
  }
  const preset = blank("role", rootRole, "Vận hành hệ thống", {
    base: "admin",
    tier: "operator",
    operator: "root",
  });
  preset.grants = functions.flatMap((f) =>
    Array.from(new Set(["v", ...Object.values(f.available).join("")])).map(
      (a) => f.id + "." + a,
    ),
  );
  const owner = blank("user", root, "Vận hành mẫu", {
    unit: "VP",
    state: "Hoạt động",
    operator: "root",
    tier: "operator",
    email: "vanhanh@example.test",
  });
  owner.roles = [rootRole];
  check(
    !reg.rows.some((x) => x.data.email?.toLowerCase() === owner.data.email),
    "Trùng email Vận hành. Giữ nguyên sổ cũ.",
  );
  return { ...reg, rows: [...reg.rows, preset, owner] };
}
function begin(reg: Registry, ctx: Session) {
  check(reg.version === ctx.version, "Dữ liệu vừa đổi. Hãy mở lại.");
  const next = withOperator(reg);
  check(
    active(next.rows, "user").some(
      (u) =>
        u.id === ctx.operatorId &&
        u.roles.includes(rootRole) &&
        u.data.state === "Hoạt động",
    ),
    "Cần Vận hành đang hoạt động.",
  );
  return next;
}
export function selectedMetrics(role: Item, key: string) {
  const stored = role.data["metrics." + key];
  return indicators(key)
    .filter((x) => stored === undefined || stored.split(",").includes(x.id))
    .map((x) => x.id);
}
export function selectedScope(role: Item, key: string) {
  const valid = ranges(role.data.base as Base, tierOf(role));
  const chosen = role.data["scope." + key] as Scope;
  return chosen === undefined ? valid[0] : valid.find((s) => s === chosen);
}
export function saveRole(
  reg: Registry,
  ctx: Session,
  role: Item,
  editing: boolean,
) {
  const next = begin(reg, ctx);
  const tier = role.data.tier as Tier,
    base = role.data.base as Base;
  check(
    role.kind === "role" &&
      Object.hasOwn(levels, tier) &&
      tier !== "operator" &&
      baseOptions(tier).includes(base) &&
      !builtIn(role),
    "Chọn cấp và vai trò cơ sở phù hợp.",
  );
  const old = next.rows.find((v) => v.id === role.id);
  check(!old || tierOf(old) === tier, "Hãy tạo vai trò mới khi đổi cấp.");
  check(
    role.roles.length === 0 && role.members.length === 0 && !role.links?.length,
    "Kiểm tra vai trò.",
  );
  for (const key of Object.keys(role.data)) {
    if (["base", "tier"].includes(key)) continue;
    const [field, id, ...extra] = key.split(".");
    check(
      !extra.length &&
        ["scope", "metrics"].includes(field) &&
        functions.some((f) => f.id === id),
      "Cấu hình chức năng không hợp lệ.",
    );
    if (field === "scope")
      check(selectedScope(role, id), "Phạm vi vượt cấp hoặc vượt đội.");
    else
      check(
        (role.data[key] ? role.data[key].split(",") : []).every((x) =>
          selectedMetrics(role, id).includes(x),
        ),
        "Chỉ số không hợp lệ.",
      );
  }
  return applyOperatorEntry(next, ctx.operatorId, role, editing, ctx.at);
}
function assignment(reg: Registry, item: Item, assign: Assignment) {
  const role = active(reg.rows, "role").find((x) => x.id === assign.role);
  check(
    role && tierOf(role) === assign.tier,
    "Vai trò không thuộc cấp đã chọn.",
  );
  check(
    role.data.base !== "admin" || role.id === rootRole,
    "Quản trị kỹ thuật dùng tài khoản riêng.",
  );
  check(
    !item.roles.includes("VT-ADMIN") && item.id !== root,
    "Giữ riêng tài khoản Quản trị kỹ thuật và Vận hành gốc.",
  );
  check(
    active(reg.rows, "unit").some(
      (x) => x.id === assign.unit && x.data.usage !== "Ngừng dùng",
    ),
    "Chọn phòng ban đang hoạt động.",
  );
  check(
    !assign.head ||
      active(reg.rows, "user").some(
        (x) => x.id === assign.head && x.data.state === "Hoạt động",
      ),
    "Quản lý chưa hoạt động.",
  );
  const data = {
    ...item.data,
    unit: assign.unit,
    head: assign.head,
    tier: assign.tier,
  };
  if (item.data.unit !== assign.unit) delete (data as Item["data"]).position;
  if (
    item.data.profile &&
    accounts[role.data.base as Base]?.[0] !== item.data.profile
  )
    delete (data as Item["data"]).profile;
  return { ...item, data, roles: [role.id] };
}
export function assignUsers(
  reg: Registry,
  ctx: Session,
  ids: string[],
  assign: Assignment,
) {
  let next = begin(reg, ctx);
  check(
    ids.length && new Set(ids).size === ids.length,
    "Chọn người cần phân bổ, không lặp mã.",
  );
  for (const id of ids) {
    const item = active(next.rows, "user").find((u) => u.id === id);
    check(
      item && id !== ctx.operatorId,
      "Không tự phân quyền hoặc chọn người đã bị gỡ.",
    );
    const candidate = assignment(next, item, assign);
    if (JSON.stringify(item) !== JSON.stringify(candidate))
      next = applyOperatorEntry(next, ctx.operatorId, candidate, true, ctx.at);
  }
  check(next.version !== ctx.version, "Chưa có thay đổi.");
  return next;
}
export function newAccount(
  reg: Registry,
  ctx: Session,
  value: Account,
  staff: Person[],
  editing = false,
) {
  const next = begin(reg, ctx);
  const match = staff.find((s) => s.id === value.person);
  const old = active(next.rows, "user").find((x) => x.id === value.id);
  check(
    !value.person || match || (editing && old?.data.person === value.person),
    "Không tìm thấy hồ sơ nhân sự.",
  );
  check(
    !value.person ||
      !next.pending.some((p) => p.candidate.data.person === value.person),
    "Hồ sơ đã có phiếu chờ.",
  );
  check(!editing || old, "Tài khoản đã bị gỡ.");
  const item = editing && old ? old : blank("user", value.id, "");
  const base = active(next.rows, "role").find((r) => r.id === value.role)?.data
    .base as Base;
  if (value.profile) {
    check(
      base !== "admin" && accounts[base]?.[0] === value.profile,
      "Mã phiên không khớp với vai trò.",
    );
    check(
      !active(next.rows, "user").some(
        (u) => u.id !== value.id && u.data.profile === value.profile,
      ),
      "Mã phiên đã ghép với tài khoản khác.",
    );
  }
  const candidate = assignment(
    next,
    {
      ...item,
      name: match?.name || value.name,
      data: {
        ...item.data,
        person: value.person,
        ...(value.profile === undefined ? {} : { profile: value.profile }),
        email: value.email,
        state: value.state,
      },
    },
    value,
  );
  return applyOperatorEntry(next, ctx.operatorId, candidate, editing, ctx.at);
}
export function accessFor(
  reg: Registry,
  userId: string,
  roleId: string,
  key: string,
) {
  const u = active(reg.rows, "user").find(
    (v) => v.id === userId && v.data.state === "Hoạt động",
  );
  const role = u && rolesOf(reg.rows, u).find((x) => x.id === roleId);
  const denied = {
    allowed: false,
    scope: undefined,
    metrics: [] as string[],
    actions: [] as string[],
  };
  if (
    !role ||
    !functions.some((f) => f.id === key) ||
    !role.grants.includes(key + ".v")
  )
    return denied;
  const scope = selectedScope(role, key);
  const allowed =
    tierOf(role) === "operator" ? role.grants : ceiling(role.data.base as Base);
  if (!scope || !allowed.includes(key + ".v")) return denied;
  return {
    allowed: true,
    scope,
    metrics: selectedMetrics(role, key),
    actions: role.grants.filter(
      (g) => allowed.includes(g) && g.startsWith(key + "."),
    ),
  };
}
