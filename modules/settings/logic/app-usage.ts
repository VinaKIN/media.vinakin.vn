import { z } from "zod";
import type { Registry } from "./registry";
import type { Tier } from "./levels";
import { accounts, type Choice } from "./preview-identity";

export const labels = {
  sales: "CRM Kinh doanh",
  marketing: "CRM Marketing",
  people: "Thông tin nhân sự",
  hr: "Chấm công",
  payroll: "Bảng lương",
  workflow: "Workflow",
  settings: "Thiết lập",
  goal: "Goal",
  chat: "VINAKIN Chat",
  mail: "Mail",
  home: "Bàn làm việc",
} as const;
export const files: Record<string, keyof typeof labels> = {
  "business.html": "sales",
  "marketing.html": "marketing",
  "marketing-v10.html": "marketing",
  "people.html": "people",
  "hr.html": "hr",
  "payroll.html": "payroll",
  "workflow.html": "workflow",
  "settings.html": "settings",
  "goal.html": "goal",
  "chat.html": "chat",
  "mail.html": "mail",
  "home.html": "home",
};
export const operations = {
  customer: "Lưu khách hàng",
  import: "Nhập dữ liệu",
  create: "Thêm hồ sơ",
  edit: "Chỉnh sửa",
  approve: "Phê duyệt",
  submit: "Trình duyệt",
  save: "Lưu nghiệp vụ",
  open: "Mở ứng dụng",
  update: "Cập nhật thiết lập",
  company: "Cập nhật doanh nghiệp",
  catalog: "Điều chỉnh danh mục",
  org: "Cập nhật tổ chức",
  links: "Cập nhật kết nối",
  audit: "Cập nhật bảo mật",
  sales: "Cập nhật chính sách",
  flow: "Cập nhật quy trình",
  prints: "Cập nhật biểu mẫu",
  data: "Xử lý dữ liệu",
  download: "Xuất tệp",
} as const;
const id = z.string().regex(/^[A-Z0-9][A-Z0-9_-]{1,30}$/);
export const usage = z.object({
  id,
  unit: id,
  head: z.union([id, z.literal("")]),
  tier: z.enum(["operator", "board", "department", "employee"]),
  base: z.enum(
    Object.keys(accounts) as [
      keyof typeof accounts,
      ...(keyof typeof accounts)[],
    ],
  ),
  app: z.enum(
    Object.keys(labels) as [keyof typeof labels, ...(keyof typeof labels)[]],
  ),
  op: z.enum(
    Object.keys(operations) as [
      keyof typeof operations,
      ...(keyof typeof operations)[],
    ],
  ),
  at: z.string().datetime(),
});
export type Usage = z.infer<typeof usage>;
export type Viewer = Omit<Usage, "at" | "app" | "op">;
export function profileOwner(
  reg: Registry | undefined,
  code: string,
  base: Choice["actor"],
): Viewer | null {
  if (!reg || !code || base === "admin" || accounts[base]?.[0] !== code)
    return null;
  const matches = reg.rows.filter(
    (u) => u.kind === "user" && !u.removed && u.data.profile === code,
  );
  const u = matches[0];
  if (
    matches.length !== 1 ||
    u.data.state !== "Hoạt động" ||
    u.roles.length !== 1
  )
    return null;
  const role = reg.rows.find(
    (x) => x.kind === "role" && !x.removed && x.id === u.roles[0],
  );
  const tier = u.data.tier as Tier;
  if (
    !role ||
    role.data.base !== base ||
    !["board", "department", "employee"].includes(tier) ||
    (tier === "board" && base !== "director") ||
    (role.data.tier && role.data.tier !== tier) ||
    !reg.rows.some(
      (x) =>
        x.kind === "unit" &&
        x.id === u.data.unit &&
        !x.removed &&
        x.data.usage !== "Ngừng dùng",
    )
  )
    return null;
  return { id: u.id, unit: u.data.unit, head: u.data.head || "", tier, base };
}

export function visibleUsage(events: Usage[], viewer: Viewer | null) {
  const permitted = events.filter(
    (e) =>
      viewer &&
      ((viewer.tier === "operator" &&
        viewer.id === "TK-VH" &&
        viewer.base === "admin") ||
        (viewer.tier === "board" && viewer.base === "director") ||
        viewer.id === e.id ||
        (viewer.tier === "department" &&
          viewer.base !== "admin" &&
          viewer.base !== "sale" &&
          viewer.id === e.head &&
          viewer.unit === e.unit &&
          e.tier !== "operator" &&
          e.tier !== "board")),
  );
  const totals = new Map<
    string,
    Pick<Usage, "app" | "tier" | "op"> & { count: number }
  >();
  for (const { tier, app, op } of permitted) {
    const key = tier + "." + app + "." + op;
    const line = totals.get(key) ?? { tier, app, op, count: 0 };
    line.count++;
    totals.set(key, line);
  }
  return {
    totals: [...totals.values()],
    details: viewer?.tier === "board" ? [] : permitted,
  };
}
