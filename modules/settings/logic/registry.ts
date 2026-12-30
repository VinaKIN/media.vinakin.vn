import { z } from "zod";
import type { Actor } from "./control";

export const bases = {
  admin: "Quản trị hệ thống",
  director: "Giám đốc",
  manager: "Quản lý kinh doanh",
  sale: "Sale",
  finance: "Kế toán",
  warehouse: "Kho",
  hr: "Nhân sự",
  marketing: "Marketing",
  technical: "Kỹ thuật",
  purchasing: "Mua hàng",
};
export type Base = keyof typeof bases;
export const scope: Record<Base, string> = {
  admin: "Quản trị riêng",
  director: "Công ty",
  manager: "Đội",
  sale: "Cá nhân",
  finance: "Công ty",
  warehouse: "Kho phụ trách",
  hr: "Nhân sự",
  marketing: "Nguồn khách",
  technical: "Việc được giao",
  purchasing: "Mua hàng",
};
export const actions = ["Xem", "Thêm", "Sửa", "Duyệt", "Nhập", "Xuất"] as const;
// Giới hạn cho bản thiết kế. Mỗi chữ là một thao tác, bỏ trống là không cấp.
const matrix = {
  company: ["Hệ thống", "Thông tin công ty", { director: "vs" }],
  users: ["Hệ thống", "Tài khoản và nhóm", { admin: "vas" }],
  rights: ["Hệ thống", "Phân vai trò", { admin: "vas", director: "vd" }],
  connect: ["Hệ thống", "Kết nối và bảo mật", { admin: "vas", director: "v" }],
  contacts: [
    "Kinh doanh",
    "Khách hàng",
    { director: "vx", manager: "vasix", sale: "vasi", finance: "vx" },
  ],
  deals: [
    "Kinh doanh",
    "Cơ hội",
    { director: "vx", manager: "vasix", sale: "vas" },
  ],
  quote: [
    "Kinh doanh",
    "Báo giá và đơn",
    { director: "vdx", manager: "vasdix", sale: "vas", finance: "vx" },
  ],
  debt: [
    "Công nợ",
    "Công nợ và lịch thu",
    { director: "vdx", manager: "vx", sale: "v", finance: "vasdx" },
  ],
  stock: [
    "Kho",
    "Tồn kho",
    {
      director: "v",
      manager: "v",
      sale: "v",
      finance: "v",
      warehouse: "vasi",
      technical: "v",
      purchasing: "v",
      marketing: "v",
    },
  ],
  goods: ["Kho", "Phiếu nhập và xuất", { warehouse: "vasx", director: "v" }],
  people: [
    "Nhân sự",
    "Hồ sơ nhân sự",
    { director: "v", manager: "v", hr: "vas", finance: "v" },
  ],
  time: [
    "Nhân sự",
    "Bảng công",
    { director: "vx", hr: "vasix", manager: "v", finance: "v" },
  ],
  payroll: ["Nhân sự", "Bảng lương", { director: "vd", finance: "vas" }],
  source: [
    "Marketing",
    "Nguồn khách",
    { marketing: "v", manager: "v", director: "v" },
  ],
  work: [
    "Công việc",
    "Công việc được giao",
    { technical: "v", manager: "v", sale: "v", director: "v" },
  ],
} as const;
export const functions = Object.entries(matrix).map(
  ([id, [app, label, available]]) => ({
    id,
    app,
    label,
    available: available as Partial<Record<Base, string>>,
  }),
);
export function ceiling(base: Base) {
  return functions.flatMap(({ id, available }) =>
    Array.from(available[base] ?? "").map((c) => id + "." + c),
  );
}
export const actionCodes = "vasdix";
export const kinds = [
  "unit",
  "position",
  "user",
  "role",
  "group",
  "customerGroup",
  "supplierGroup",
  "supplier",
  "materialGroup",
  "warehouse",
  "mail",
  "security",
  "general",
] as const;
export type Family = (typeof kinds)[number];
export const labels: Record<Family, string> = {
  unit: "Đơn vị",
  position: "Vị trí công việc",
  user: "Người dùng",
  role: "Vai trò",
  group: "Nhóm quyền",
  customerGroup: "Nhóm khách hàng",
  supplierGroup: "Nhóm nhà cung cấp",
  supplier: "Nhà cung cấp",
  materialGroup: "Nhóm vật tư",
  warehouse: "Kho",
  mail: "Cấu hình email",
  security: "Bảo mật nâng cao",
  general: "Thiết lập chung",
};
const code = z.string().regex(/^[A-Z0-9][A-Z0-9_-]{1,30}$/);
const ids = z.array(code).max(500);
const item = z.object({
  kind: z.enum(kinds),
  id: code,
  name: z.string().trim().min(1).max(130),
  data: z.record(z.string(), z.string().trim().max(300)),
  links: z.array(z.string().min(1).max(100)).max(5000).optional(),
  members: ids,
  roles: ids,
  grants: z.array(z.string().max(40)).max(100),
  removed: z.boolean(),
});
export type Item = z.infer<typeof item>;
const request = z.object({
  id: z.number(),
  version: z.number(),
  candidate: item,
  by: z.literal("admin"),
  at: z.string(),
});
export const registry = z.object({
  version: z.number().int().nonnegative(),
  rows: z.array(item).max(10000),
  pending: z.array(request).max(100),
  seq: z.number().int().nonnegative(),
  history: z
    .array(
      z.object({
        at: z.string(),
        version: z.number(),
        by: z.enum([
          "admin",
          "director",
          "warehouse",
          "hr",
          "technical",
          "purchasing",
        ]),
        before: item.optional(),
        operatorId: code.optional(),
        after: item,
      }),
    )
    .optional(),
});
export type Registry = z.infer<typeof registry>;
export const blank = (
  kind: Family,
  id = "",
  name = "",
  data: Record<string, string> = {},
): Item => ({
  kind,
  id,
  name,
  data,
  members: [],
  roles: [],
  grants: [],
  removed: false,
});
export function initialRegistry(): Registry {
  const roles = Object.entries(bases).map(([base, label]) => ({
    ...blank("role", "VT-" + base.toUpperCase(), label, { base }),
    grants: ceiling(base as Base),
  }));
  return {
    seq: 0,
    version: 0,
    pending: [],
    rows: [
      ...roles,
      blank("unit", "VP", "Văn phòng", { level: "Phòng ban" }),
      blank("unit", "CT", "Công trình", { level: "Đội" }),
      blank("unit", "KHO", "Kho / Xưởng", { level: "Bộ phận" }),
      ...[
        ["HN", "Hà Nội"],
        ["DN", "Đà Nẵng"],
        ["HCM", "TP.HCM"],
      ].map(([id, site]) =>
        blank("unit", "SR-" + id, "Showroom " + site, {
          level: "Showroom",
          site,
        }),
      ),
      ...[
        ["HN", "Hà Nội"],
        ["HCM", "TP.HCM"],
      ].map(([id, site]) =>
        blank("warehouse", "KHO-" + id, "Kho " + site, { site, unit: "KHO" }),
      ),
      blank("position", "KD", "Nhân viên kinh doanh", { unit: "VP" }),
      blank("position", "LD", "Kỹ thuật lắp đặt", { unit: "CT" }),
      ...[
        ["QT", "Quản trị mẫu", "ADMIN"],
        ["GD", "Giám đốc mẫu", "DIRECTOR"],
        ["KD", "Kinh doanh mẫu", "SALE"],
        ["KT", "Kế toán mẫu", "FINANCE"],
      ].map(([id, name, key]) => ({
        ...blank("user", "TK-" + id, name, {
          email: id.toLowerCase() + "@example.test",
          unit: "VP",
          state: "Hoạt động",
        }),
        roles: ["VT-" + key],
      })),
      blank("group", "NH-KD", "Đội kinh doanh"),
      blank("supplierGroup", "NCC-VT", "Vật tư công trình"),
      blank("supplier", "NCC-01", "Xưởng phụ kiện mẫu", { parent: "NCC-VT" }),
      blank("customerGroup", "KH-DA", "Khách dự án"),
      blank("materialGroup", "VT-NHOM", "Nhôm định hình"),
    ],
  };
}
export const builtIn = (r: Item) =>
  r.kind === "role" &&
  Object.keys(bases).some((b) => r.id === "VT-" + b.toUpperCase());
export function allowed(actor: Actor, k: Family) {
  if (k === "warehouse") return actor === "director" || actor === "warehouse";
  if (k === "position" || k === "unit")
    return actor === "admin" || actor === "hr";
  if (k === "supplierGroup" || k === "supplier")
    return actor === "director" || actor === "purchasing";
  if (k === "materialGroup")
    return actor === "director" || actor === "technical";
  return ["user", "group", "role", "security", "mail"].includes(k)
    ? actor === "admin"
    : actor === "director";
}
export const active = (rows: Item[], k: Family) =>
  rows.filter((r) => r.kind === k && !r.removed);
export function rolesOf(rows: Item[], user: Item) {
  const groups = active(rows, "group").filter((g) =>
    g.members.includes(user.id),
  );
  const assigned = new Set([...user.roles, ...groups.flatMap((g) => g.roles)]);
  return active(rows, "role").filter((r) => assigned.has(r.id));
}
export function impact(rows: Item[], x: Item) {
  return rows.filter(
    (r) =>
      !r.removed &&
      r.id !== x.id &&
      (r.roles.includes(x.id) ||
        r.members.includes(x.id) ||
        [r.data.parent, r.data.unit, r.data.position, r.data.head].includes(
          x.id,
        ) ||
        (x.kind === "role" &&
          r.kind === "user" &&
          rolesOf(rows, r).some((v) => v.id === x.id)) ||
        (x.kind === "group" && r.kind === "user" && x.members.includes(r.id))),
  );
}

function assert(ok: unknown, reason: string): asserts ok {
  if (!ok) throw Error(reason);
}
export const targetOf: Partial<Record<Family, Family>> = {
  unit: "unit",
  customerGroup: "customerGroup",
  materialGroup: "materialGroup",
  supplierGroup: "supplierGroup",
  supplier: "supplierGroup",
};
export const elevated = (role: Item) =>
  ["director", "manager", "finance", "hr"].includes(role.data.base);
export const keyTax = (s: string) => s.replace(/[.\s-]/g, "").toUpperCase();
export const canonicalName = (s: string) =>
  s.trim().toLocaleLowerCase("vi").normalize("NFC").replace(/\s+/g, " ");
function validate(before: Item[], candidate: Item, editing: boolean) {
  const x = item.safeParse(candidate);
  assert(
    x.success,
    "Nhập tên và mã từ 2 đến 31 ký tự A–Z, 0–9, gạch ngang hoặc gạch dưới.",
  );
  const r = x.data,
    d = r.data;
  const old = before.find((v) => v.id === r.id);
  assert(
    editing ? old?.kind === r.kind : !old,
    "Mã đã dùng hoặc bản ghi đã thay đổi. Kiểm tra cả thùng rác.",
  );
  assert(
    !r.links?.length ||
      (["customerGroup", "materialGroup", "supplier"].includes(r.kind) &&
        new Set(r.links).size === r.links.length),
    "Kiểm tra mã hồ sơ gốc.",
  );
  assert(!builtIn(r), "Không sửa vai trò chuẩn.");
  assert(!old?.removed || !r.removed, "Bản ghi đã lưu trữ.");
  const rows = old
    ? before.map((v) => (v.id === r.id ? r : v))
    : [...before, r];
  if (r.removed) {
    assert(
      old &&
        !old.removed &&
        JSON.stringify({ ...old, removed: true }) === JSON.stringify(r),
      "Hãy lưu thông tin trước khi chuyển vào thùng rác.",
    );
    assert(
      !["warehouse", "security", "general"].includes(r.kind) &&
        !["VP", "CT", "KHO", "SR-HN", "SR-DN", "SR-HCM"].includes(r.id),
      "Giữ nguyên cấu trúc chuẩn.",
    );
    assert(
      !r.links?.length &&
        !impact(before, r).filter(
          (i) => !(r.kind === "group" && i.kind === "user"),
        ).length,
      "Đang có hồ sơ tham chiếu. Gỡ liên kết trước khi lưu trữ.",
    );
  } else {
    assert(
      !d.usage || ["Đang dùng", "Ngừng dùng"].includes(d.usage),
      "Trạng thái sử dụng không hợp lệ.",
    );
    if (d.usage === "Ngừng dùng") {
      assert(
        !["warehouse", "user"].includes(r.kind) &&
          !["VP", "CT", "KHO", "SR-HN", "SR-DN", "SR-HCM"].includes(r.id),
        "Giữ nguyên cấu trúc chuẩn.",
      );
      assert(
        !impact(rows, r).some((v) => v.data.usage !== "Ngừng dùng") &&
          !r.links?.length,
        "Còn liên kết đang dùng. Kiểm tra trước khi ngừng.",
      );
    }
    for (const id of [d.parent, d.unit, d.position])
      if (id && d.usage !== "Ngừng dùng")
        assert(
          !rows.some((x) => x.id === id && x.data.usage === "Ngừng dùng"),
          "Mã tham chiếu đã ngừng dùng.",
        );
    if (r.kind === "position" && old && old.data.unit !== d.unit)
      assert(
        !active(before, "user").some((x) => x.data.position === r.id),
        "Vị trí đang có tài khoản. Cập nhật phân công trước.",
      );
    if (r.kind === "supplier" && r.links?.length) {
      const refs = new Set(r.links);
      assert(
        !active(before, "supplier").some(
          (x) => x.id !== r.id && x.links?.some((k) => refs.has(k)),
        ),
        "Phiếu mua đã gắn với nhà cung cấp khác.",
      );
    }
    const peers = active(rows, r.kind).filter((y) => y.id !== r.id);
    if (r.kind !== "user")
      assert(
        !peers.some((v) => canonicalName(v.name) === canonicalName(r.name)),
        "Tên đã dùng trong danh mục.",
      );
    if (d.email)
      assert(
        /^[^\s@]+@example\.test$/i.test(d.email),
        "Chỉ sử dụng địa chỉ mẫu @example.test.",
      );
    if (d.phone)
      assert(/^[\d ().+-]{7,20}$/.test(d.phone), "Kiểm tra số điện thoại.");
    if (d.tax)
      assert(
        !!keyTax(d.tax) &&
          !peers.some(
            (v) => v.data.tax && keyTax(v.data.tax) === keyTax(d.tax),
          ),
        "Mã số thuế đã tồn tại.",
      );
    if (d.unit)
      assert(
        active(rows, "unit").some((v) => v.id === d.unit),
        "Kiểm tra đơn vị công tác.",
      );
    if (d.position)
      assert(
        active(rows, "position").some(
          (v) => v.id === d.position && v.data.unit === d.unit,
        ),
        "Vị trí phải thuộc đơn vị đã chọn.",
      );
    if (d.head)
      assert(
        active(rows, "user").some((v) => v.id === d.head && v.id !== r.id),
        "Kiểm tra người phụ trách.",
      );
    for (const key of ["parent", "head"]) {
      if (!d[key]) continue;
      const seen = new Set([r.id]);
      let id = d[key];
      while (id) {
        const node = rows.find((v) => v.id === id && !v.removed);
        assert(
          node &&
            node.kind === (key === "parent" ? targetOf[r.kind] : "user") &&
            !seen.has(id),
          "Cấp trên không hợp lệ hoặc tham chiếu vòng.",
        );
        seen.add(id);
        id = node.data[key];
      }
    }
    if (r.kind === "user") {
      assert(
        d.email &&
          ["Hoạt động", "Chờ kích hoạt", "Tạm ngưng"].includes(d.state),
        "Cần email mẫu và trạng thái tài khoản.",
      );
      assert(
        !peers.some(
          (v) =>
            v.data.email.toLowerCase() === d.email.toLowerCase() ||
            (d.person && v.data.person === d.person),
        ),
        "Email hoặc mã nhân viên đã có tài khoản.",
      );
    }
    if (r.kind === "role") {
      assert(
        Object.hasOwn(bases, d.base) && (!old || old.data.base === d.base),
        "Kiểm tra vai trò cơ sở.",
      );
      const max = ceiling(d.base as Base);
      assert(
        r.grants.every(
          (g) => max.includes(g) && r.grants.includes(g.split(".")[0] + ".v"),
        ),
        "Quyền vượt giới hạn hoặc thiếu quyền xem.",
      );
    }
    if (r.kind === "warehouse")
      assert(
        old &&
          ["KHO-HN", "KHO-HCM"].includes(r.id) &&
          d.site === old.data.site &&
          d.unit === old.data.unit,
        "Chỉ dùng kho Hà Nội và TP.HCM.",
      );
    if (r.kind === "unit")
      assert(
        d.level &&
          (old?.data.level === "Showroom"
            ? d.site === old.data.site && d.level === "Showroom"
            : d.level !== "Showroom"),
        "Giữ nguyên ba showroom, chọn cấp tổ chức.",
      );
    if (r.kind === "position") assert(d.unit, "Chọn đơn vị cho vị trí.");
    if (r.kind === "mail") {
      assert(
        d.app &&
          d.email &&
          d.host?.endsWith(".example.test") &&
          /^[a-z0-9.-]+$/i.test(d.host) &&
          Number.isInteger(+d.port) &&
          +d.port >= 1 &&
          +d.port <= 65535 &&
          d.tls,
        "Cần địa chỉ và máy chủ mẫu *.example.test, cổng 1–65535 và bảo mật.",
      );
      assert(
        !peers.some((v) => v.data.app === d.app),
        "Ứng dụng này đã có cấu hình.",
      );
    }
    if (r.kind === "security") {
      assert(
        !peers.length &&
          (!d.minutes || (Number.isInteger(+d.minutes) && +d.minutes > 0)),
        "Thời gian đăng xuất phải là số phút nguyên dương.",
      );
      assert(
        (!d.from && !d.to) || (d.from && d.to && d.from < d.to),
        "Điền đủ khoảng giờ truy cập trong ngày.",
      );
      assert(
        !d.domain || d.domain === "example.test",
        "Chỉ dùng tên miền example.test.",
      );
      if (d.ip)
        assert(
          z.cidrv4().safeParse(d.ip).success,
          "Nhập mạng IPv4 dạng CIDR, ví dụ 192.0.2.0/24.",
        );
    }
    if (r.kind === "general")
      assert(!peers.length && d.source, "Chọn nguồn tồn kho mẫu.");
  }
  for (const g of active(rows, "group"))
    assert(
      g.members.every((id) => active(rows, "user").some((u) => u.id === id)),
      "Có tài khoản không còn hoạt động trong danh sách.",
    );
  for (const v of [...active(rows, "group"), ...active(rows, "user")]) {
    assert(
      v.roles.every((id) =>
        active(rows, "role").some((role) => role.id === id),
      ),
      "Kiểm tra lại vai trò đã gán.",
    );
    const roles =
      v.kind === "group"
        ? active(rows, "role").filter((role) => v.roles.includes(role.id))
        : rolesOf(rows, v);
    assert(
      !roles.some((role) => role.data.base === "admin") ||
        roles.every((role) => role.data.base === "admin"),
      "Tài khoản Quản trị phải tách khỏi vai trò nghiệp vụ, kể cả qua nhóm.",
    );
  }
  assert(
    active(rows, "user").some(
      (u) => u.data.state === "Hoạt động" && u.roles.includes("VT-ADMIN"),
    ),
    "Cần giữ một tài khoản Quản trị mẫu đang hoạt động.",
  );
  return rows;
}
export function plan(reg: Registry, actor: Actor, r: Item, editing: boolean) {
  assert(allowed(actor, r.kind), "Vai trò này không được ghi.");
  const prior = reg.rows.find((v) => v.id === r.id);
  for (const item of [prior, r]) {
    if (!item) continue;
    assert(
      !item.data.operator &&
        !item.data.profile &&
        !item.roles.includes("VT-VH") &&
        !(item.kind === "role" && item.data.tier) &&
        !(item.kind === "user" && item.data.tier === "operator"),
      "Quyền này do Vận hành quản lý.",
    );
  }
  const rows = validate(reg.rows, r, editing);
  const before = reg.rows.find((v) => v.id === r.id);
  assert(JSON.stringify(before) !== JSON.stringify(r), "Chưa có thay đổi.");
  const relevant = (set: Item[], x?: Item) =>
    x &&
    !x.removed &&
    (x.kind === "role"
      ? elevated(x)
      : x.kind === "user"
        ? rolesOf(set, x).some(elevated)
        : x.kind === "group" &&
          active(set, "role").some(
            (v) => x.roles.includes(v.id) && elevated(v),
          ));
  const approval = !!(relevant(rows, r) || relevant(reg.rows, before));
  const affected = [
    ...new Set(
      [...impact(reg.rows, before ?? r), ...impact(rows, r)].map((v) => v.id),
    ),
  ];
  return { rows, approval, affected };
}
function record(
  reg: Registry,
  rows: Item[],
  r: Item,
  actor: Actor,
  at: string,
  operatorId?: string,
) {
  assert(
    actor === "admin" ||
      actor === "director" ||
      (allowed(actor, r.kind) &&
        (actor === "warehouse" ||
          actor === "hr" ||
          actor === "technical" ||
          actor === "purchasing")),
    "Không đủ quyền.",
  );
  const by = actor;
  const version = reg.version + 1;
  return {
    ...reg,
    rows,
    version,
    history: [
      {
        version,
        at,
        by,
        ...(operatorId ? { operatorId } : {}),
        before: reg.rows.find((x) => x.id === r.id),
        after: rows.find((x) => x.id === r.id)!,
      },
      ...(reg.history ?? []),
    ],
  };
}
// Chỉ dùng cho sổ mẫu của Thiết lập. Quy trình submit/resolveRequest vẫn giữ Q138.
export function applyOperatorEntry(
  reg: Registry,
  operatorId: string,
  r: Item,
  editing: boolean,
  at: string,
) {
  const owner = active(reg.rows, "user").find((u) => u.id === operatorId);
  assert(
    owner?.data.state === "Hoạt động" &&
      owner.roles.includes("VT-VH") &&
      active(reg.rows, "role").some(
        (v) => v.id === "VT-VH" && v.data.operator === "root",
      ),
    "Cần tài khoản Vận hành đang hoạt động.",
  );
  assert(
    r.id !== operatorId &&
      r.id !== "TK-VH" &&
      r.id !== "VT-VH" &&
      (r.kind === "user" || r.kind === "role") &&
      !r.removed &&
      !r.data.operator,
    "Không được tự đổi quyền hoặc thay đổi tài khoản Vận hành gốc.",
  );
  assert(
    !reg.pending.some((p) => p.candidate.id === r.id),
    "Đã có phiếu chờ cho mã này.",
  );
  const rows = validate(reg.rows, r, editing);
  assert(
    !rolesOf(rows, owner).some((role) => role.id === r.id),
    "Không tự thay đổi vai trò đang dùng.",
  );
  const saved = rows.find((x) => x.id === r.id)!;
  return record(reg, rows, saved, "admin", at, operatorId);
}
export function submit(
  reg: Registry,
  actor: Actor,
  r: Item,
  editing: boolean,
  at: string,
) {
  const { rows, approval } = plan(reg, actor, r, editing);
  assert(
    !reg.pending.some((p) => p.candidate.id === r.id),
    "Đã có phiếu chờ cho mã này.",
  );
  if (!approval) return record(reg, rows, r, actor, at);
  assert(actor === "admin", "Cần Quản trị đề nghị.");
  const next = {
    candidate: r,
    version: reg.version,
    at,
    by: actor,
    id: reg.seq + 1,
  } as const;
  return { ...reg, pending: [...reg.pending, next], seq: next.id };
}
export function resolveRequest(
  reg: Registry,
  actor: Actor,
  id: number,
  accept: boolean,
  at?: string,
) {
  assert(actor === "director", "Chỉ Giám đốc xác nhận.");
  const p = reg.pending.find((v) => v.id === id);
  assert(
    p && p.by === "admin" && allowed(p.by, p.candidate.kind),
    "Không có phiếu chờ hợp lệ.",
  );
  const pending = reg.pending.filter((v) => v !== p);
  if (!accept) return { ...reg, pending };
  assert(
    reg.version === p.version,
    "Danh mục đã thay đổi. Trả lại để lập phiếu mới.",
  );
  const trial = plan(
    reg,
    p.by,
    p.candidate,
    reg.rows.some((v) => v.id === p.candidate.id),
  );
  assert(trial.approval, "Phiếu sai loại.");
  return record(
    { ...reg, pending },
    trial.rows,
    p.candidate,
    actor,
    at ?? p.at,
  );
}
