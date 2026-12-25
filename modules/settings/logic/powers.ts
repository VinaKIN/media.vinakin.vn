// The table of rights, read from the code that enforces them: each row tries a
// real command on the sample books and notes who was let through.
import {
  type DB,
  type Role,
  type Row,
  empty,
  list,
} from "../../../lib/crm/sales-model";
import {
  execute,
  nextCode,
  visible,
  type Command,
} from "../../../lib/crm/sales-store";
import { approvals } from "../../../lib/crm/sales-calc";
import { accountant } from "../../../lib/crm/sales-links";
import { serviceDays } from "../../../lib/crm/sales-after";
import { reps } from "../../../lib/crm/presentation";
import { titles } from "../../../lib/group/model";
import { binKinds, whyKept } from "../../../shared/data/logic/bin";
import {
  importKinds,
  leaderOnly,
  type ImportKind,
} from "../../../shared/data/logic/import-plan";

export const staff = ["director", "manager", "sale"] as const;
type Staff = (typeof staff)[number];
export type Power = { name: string; cells: Record<Staff, string> };

export function powerTable(db: DB, now: string): Power[] {
  const passes = (role: Role, ...commands: Command[]) => {
    try {
      const last = commands.at(-1)!;
      const before = commands
        .slice(0, -1)
        .reduce((d, c) => execute(db, d, "director", c, now), empty());
      execute(db, before, role, last, now);
      return true;
    } catch {
      return false;
    }
  };
  const each = (cell: (role: Staff) => string): Power["cells"] => ({
    director: cell("director"),
    manager: cell("manager"),
    sale: cell("sale"),
  });
  const can = (name: string, ...commands: (Command | undefined)[]): Power => {
    const real = commands.filter((c) => !!c);
    return {
      name,
      cells: each((role) =>
        real.length && passes(role, ...real) ? "Có" : "Không",
      ),
    };
  };
  const rows = Object.values(db),
    find = (kind: Row["kind"], ok: (r: Row) => boolean = () => true) =>
      list(db, kind).find((r) => r.active && ok(r)),
    mine = find("customer", (r) => r.rep === reps[0] && !!r.phone),
    other = find("customer", (r) => !!r.rep && r.rep !== reps[0]),
    product = find("product", (r) => r.nature === "Hàng hóa"),
    policy = find("policy"),
    loose = rows.find(
      (r) => binKinds.includes(r.kind) && r.rep === reps[0] && !whyKept(db, r),
    );
  const edit = (r?: Row): Command | undefined =>
    r && { id: r.id, action: "save", data: { kind: r.kind, note: "Thử" } };
  const config = (data: Partial<Row>): Command => ({
    id: "settings",
    action: "save",
    data,
  });
  const seen = (kind: Row["kind"], name: string): Power => {
    const all = list(db, kind);
    return {
      name: "Xem " + name,
      cells: each((role) => {
        const n = all.filter((r) => visible(r, role, db)).length;
        return n === all.length ? "Toàn bộ" : n ? "Của mình" : "Không";
      }),
    };
  };
  const judge = (name: string, rate: number): Power => {
    const queue = approvals(rate, db.settings.limits!) as readonly string[];
    return {
      name,
      cells: each((role) => (queue.includes(role) ? "Có" : "Không")),
    };
  };
  const books = (name: string): Power => ({
    name,
    cells: each((role) => (role === accountant ? "Có, thay Kế toán" : "Không")),
  });
  return [
    seen("customer", "khách hàng, liên hệ"),
    seen("deal", "cơ hội"),
    seen("order", "báo giá, đơn hàng"),
    seen("product", "hàng hóa, tồn kho"),
    can("Sửa hồ sơ mình phụ trách", edit(mine)),
    can("Sửa hồ sơ của người khác", edit(other)),
    can(
      "Giao người phụ trách, bàn giao",
      other && {
        id: other.id,
        action: "handoff",
        rep: reps[0],
        reason: "Thử",
        include: [],
      },
    ),
    can("Sửa hàng hóa", edit(product)),
    can(
      "Sửa chính sách giá",
      policy && {
        id: policy.id,
        action: "save",
        data: { kind: "policy", name: policy.name },
      },
    ),
    can(
      "Lập phiếu kho",
      product && {
        id: nextCode(db, "movement"),
        action: "save",
        data: {
          kind: "movement",
          name: "Nhập kho",
          sku: product.id,
          warehouse: "Hà Nội",
          qty: 1,
          note: "Thử",
        },
      },
    ),
    judge("Duyệt chiết khấu cấp đầu", 0.01),
    judge("Duyệt chiết khấu cấp cuối", 100),
    books("Xác nhận khoản thu"),
    books("Duyệt xuất kho"),
    can("Danh mục, chia khách, chấm điểm", config({ lists: {} })),
    can("Hạn chăm sóc", config({ service: serviceDays })),
    can("Ngưỡng duyệt, mục tiêu, bước bán, mẫu in", config({ idle: 30 })),
    can(
      "Đưa hồ sơ chưa có chứng từ vào Thùng rác",
      loose && { id: loose.id, action: "trash" },
    ),
    can(
      "Xóa vĩnh viễn",
      loose && { id: loose.id, action: "trash" },
      loose && { id: loose.id, action: "purge" },
    ),
    {
      name: "Nhập từ Excel",
      cells: each((role) =>
        role === "sale"
          ? (Object.keys(importKinds) as ImportKind[])
              .filter((k) => !leaderOnly.includes(k))
              .map((k) => importKinds[k])
              .join(", ")
          : "Mọi loại",
      ),
    },
    {
      name: "Xuất CSV, in mẫu",
      cells: each(() => "Hồ sơ đang xem được"),
    },
  ];
}
export const powerNote =
  "Đại lý không vào CRM Kinh doanh, chỉ dùng Cổng đại lý. " +
  titles.sale +
  " chỉ thao tác trên hồ sơ mình phụ trách. Người lập không tự duyệt phiếu của mình.";
