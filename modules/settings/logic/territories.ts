import { z } from "zod";
import type { Actor } from "./control";
import { active, rolesOf, type Registry } from "./registry";
import { provinces } from "./lists";
import { reps } from "../../../lib/crm/presentation";
import { debt, saleValue } from "../../../lib/crm/sales-calc";
import { openOrder } from "../../../lib/crm/sales-links";
import type { Row } from "../../../lib/crm/sales-model";

export const regions = ["Bắc", "Trung", "Nam"] as const;
export type Region = (typeof regions)[number];
// Phân đội minh họa giữ nguyên người bán trên chứng từ, độc lập nơi đến của công trình.
export const sellers = reps.map((name, i) => ({
  name,
  team: ["B1", "T1", "N1", "B2"][i],
  zone: regions[i % 3],
}));
const region = z.enum(regions);
const city = z.string().refine((s) => provinces.some((p) => p === s));
const owner = z.string().refine((s) => sellers.some((p) => p.name === s));
const territory = z.object({
  city,
  ward: z.string().trim().max(90),
  zone: region,
  owner: owner.or(z.literal("")),
});
export type Area = z.infer<typeof territory>;
const fold = (s: string) =>
  s.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
export function wardKey(s: string) {
  return fold(s).replace(/^(phường|xã|thị trấn)(?:\s+|$)|^(p|x)\.\s*/u, "");
}
export const sameArea = (a: Area, b: Pick<Area, "city" | "ward">) =>
  a.city === b.city && wardKey(a.ward) === wardKey(b.ward);
const metrics = ["clients", "deals", "orders", "sales", "debt"] as const;
export type Metric = (typeof metrics)[number];
export const titles: Record<Metric, string> = {
  clients: "Khách hàng",
  deals: "Cơ hội mở",
  orders: "Đơn đang mở",
  sales: "Doanh số đã ghi",
  debt: "Còn phải thu",
};
const needs: Record<Metric, string> = {
  clients: "contacts.v",
  deals: "deals.v",
  orders: "quote.v",
  sales: "quote.v",
  debt: "debt.v",
};
const permit = z.object({
  user: z.string(),
  role: z.string(),
  stamp: z.number(),
  team: z.string(),
  zone: region,
  metrics: z.array(z.enum(metrics)),
  by: z.literal("admin"),
  id: z.number().int().positive(),
});
export type Permit = z.infer<typeof permit>;
const visit = z.object({
  id: z.number(),
  city,
  ward: z.string().trim().max(90),
  source: owner,
  destination: owner,
  customer: z.string().min(1),
  job: z.enum(["Khảo sát", "Đo đạc", "Lắp đặt", "Bảo hành"]),
  day: z.iso.date(),
  stage: z.enum(["Chờ duyệt", "Đã duyệt", "Từ chối"]),
});
export const territoryBook = z.object({
  version: z.number().int().nonnegative(),
  areas: z.array(territory).max(5000),
  pending: z.array(permit),
  applied: z.array(permit),
  visits: z.array(visit),
});
export type TerritoryBook = z.infer<typeof territoryBook>;
const north = new Set<string>([
  "Hà Nội",
  "Hải Phòng",
  "Bắc Ninh",
  "Quảng Ninh",
  "Hưng Yên",
  "Ninh Bình",
  "Phú Thọ",
  "Thái Nguyên",
  "Lạng Sơn",
  "Lào Cai",
  "Tuyên Quang",
  "Sơn La",
  "Cao Bằng",
  "Điện Biên",
  "Lai Châu",
]);
const central = new Set<string>([
  "Đà Nẵng",
  "Huế",
  "Quảng Trị",
  "Quảng Ngãi",
  "Thanh Hóa",
  "Nghệ An",
  "Hà Tĩnh",
  "Gia Lai",
  "Đắk Lắk",
  "Khánh Hòa",
  "Lâm Đồng",
]);
export function territoryStart(): TerritoryBook {
  return {
    version: 0,
    areas: provinces.map((city, i) => {
      const zone: Region = north.has(city)
        ? "Bắc"
        : central.has(city)
          ? "Trung"
          : "Nam";
      const team = sellers.filter((s) => s.zone === zone);
      return {
        city,
        zone,
        ward: "",
        owner: ["Lai Châu", "Gia Lai", "Cà Mau"].includes(city)
          ? ""
          : team[i % team.length].name,
      };
    }),
    pending: [],
    applied: [],
    visits: [],
  };
}
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw Error(message);
}
export function findArea(areas: Area[], city: string, ward = "") {
  const matches = areas.filter((a) => a.city === city);
  return (
    matches.find((a) => sameArea(a, { city, ward })) ??
    matches.find((a) => !a.ward)
  );
}
export function assign(
  state: TerritoryBook,
  actor: Actor,
  next: Area,
  version: number,
) {
  check(actor === "director", "Chỉ Giám đốc có thể điều chỉnh địa bàn mẫu.");
  check(
    version === state.version,
    "Địa bàn đã đổi. Đóng và mở lại để kiểm tra.",
  );
  const valid = territory.safeParse(next);
  check(valid.success, "Kiểm tra tỉnh, xã/phường và người nhận.");
  const x = valid.data;
  check(!x.ward || wardKey(x.ward), "Nhập tên xã hoặc phường.");
  const old = state.areas.find((a) => sameArea(a, x));
  check(old || x.ward, "Thiếu tỉnh gốc.");
  check(
    !x.owner || sellers.some((s) => s.name === x.owner && s.zone === x.zone),
    "Sale phải thuộc miền được giao.",
  );
  check(old?.owner !== x.owner || old.zone !== x.zone, "Chưa có thay đổi.");
  return {
    ...state,
    version: version + 1,
    areas: old
      ? state.areas.map((a) => (a === old ? x : a))
      : [...state.areas, x],
  };
}
export function managers(reg: Registry) {
  return active(reg.rows, "user")
    .filter((u) => u.data.state === "Hoạt động")
    .flatMap((u) =>
      rolesOf(reg.rows, u)
        .filter((r) => r.data.base === "manager")
        .map((r) => {
          const stamp =
            reg.history?.find(
              (h) =>
                h.after.id === u.id ||
                h.after.id === r.id ||
                [h.before, h.after].some(
                  (v) => v?.kind === "group" && v.members.includes(u.id),
                ),
            )?.version ?? 0;
          return {
            key: u.id + "/" + r.id,
            user: u.id,
            role: r.id,
            stamp,
            label: u.name + " · " + u.id + " · " + r.name,
            available: metrics.filter((m) => r.grants.includes(needs[m])),
          };
        }),
    );
}
export type Manager = ReturnType<typeof managers>[number];
export function validPermit(reg: Registry, p: Permit) {
  const m = managers(reg).find(
    (v) => v.user === p.user && v.role === p.role && v.stamp === p.stamp,
  );
  return (
    !!m &&
    p.metrics.every((k) => m.available.includes(k)) &&
    sellers.some((s) => s.team === p.team)
  );
}
export function requestPermit(
  state: TerritoryBook,
  actor: Actor,
  reg: Registry,
  p: Omit<Permit, "id" | "by">,
) {
  check(actor === "admin", "Chỉ Quản trị được đề xuất.");
  const proposal = permit.parse({ ...p, id: state.version + 1, by: "admin" });
  check(
    validPermit(reg, proposal),
    "Tài khoản hoặc quyền chức năng không còn phù hợp.",
  );
  check(
    !state.pending.some((v) => v.user === p.user && v.zone === p.zone),
    "Miền này đã có đề nghị đang chờ.",
  );
  check(
    ![...state.applied, ...state.pending].some(
      (v) => v.user === p.user && v.team !== p.team && validPermit(reg, v),
    ),
    "Một quản lý chỉ có một đội chi tiết.",
  );
  check(
    p.metrics.length ||
      state.applied.some((v) => v.user === p.user && v.zone === p.zone),
    "Chọn ít nhất một chỉ số.",
  );
  return {
    ...state,
    version: proposal.id,
    pending: [proposal, ...state.pending],
  };
}
export function decidePermit(
  state: TerritoryBook,
  actor: Actor,
  reg: Registry,
  id: number,
  ok: boolean,
) {
  check(actor === "director", "Chỉ Giám đốc duyệt quyền xem miền.");
  const p = state.pending.find((row) => row.id === id);
  check(p && p.by === "admin", "Không còn phiếu chờ.");
  check(
    !ok || validPermit(reg, p),
    "Quyền đã thay đổi. Trả lại để lập phiếu mới.",
  );
  const rest = state.applied.filter(
    (v) => v.user !== p.user || v.zone !== p.zone,
  );
  return {
    ...state,
    version: state.version + 1,
    pending: state.pending.filter((v) => v !== p),
    applied: !ok ? state.applied : p.metrics.length ? [p, ...rest] : rest,
  };
}
export function regionalStats(
  rows: Row[],
  state: TerritoryBook,
  reg: Registry,
  actor: Actor,
  zone: Region,
  key: string,
) {
  // Bản thử chưa có phiên đăng nhập để phân biệt nhiều người quản lý.
  if (actor === "manager" && (managers(reg).length !== 1 || !key)) return {};
  const p = state.applied.find(
    (v) =>
      v.zone === zone && v.user + "/" + v.role === key && validPermit(reg, v),
  );
  const keys =
    actor === "director" && !key
      ? metrics
      : actor === "manager" || actor === "director"
        ? (p?.metrics ?? [])
        : [];
  const reps = new Set(
    sellers.filter((s) => s.zone === zone).map((s) => s.name),
  );
  const visible = rows.filter((row) => !row.deleted && reps.has(row.rep));
  return aggregate(visible, keys);
}
export function personalStats(rows: Row[]) {
  return aggregate(
    rows.filter((r) => !r.deleted && r.rep === sellers[0].name),
    metrics,
  );
}
function aggregate(visible: Row[], keys: readonly Metric[]) {
  const orders = visible.filter((r) => r.kind === "order");
  const result: Partial<Record<Metric, number>> = {};
  for (const k of keys) {
    if (k === "clients")
      result[k] = visible.filter(
        (r) => r.kind === "customer" && r.active && !r.mergedInto,
      ).length;
    if (k === "deals")
      result[k] = visible.filter(
        (r) => r.kind === "deal" && r.status === "Đang mở",
      ).length;
    if (k === "orders") result[k] = orders.filter(openOrder).length;
    if (k === "sales") result[k] = orders.reduce((a, r) => a + saleValue(r), 0);
    if (k === "debt") result[k] = orders.reduce((a, r) => a + debt(r), 0);
  }
  return result;
}
export type Visit = z.infer<typeof visit>;
export function proposeVisit(
  state: TerritoryBook,
  actor: Actor,
  customer: Row,
  input: Pick<Visit, "city" | "ward" | "job" | "day">,
) {
  check(
    actor === "sale" &&
      customer.kind === "customer" &&
      customer.rep === reps[0] &&
      customer.active &&
      !customer.mergedInto &&
      !customer.deleted,
    "Chỉ Sale phụ trách lập yêu cầu.",
  );
  check(!input.ward.trim() || wardKey(input.ward), "Nhập tên xã hoặc phường.");
  const area = findArea(state.areas, input.city, input.ward);
  check(
    area?.owner && area.owner !== customer.rep,
    "Cần địa bàn đã có người phụ trách khác.",
  );
  check(
    !state.visits.some(
      (v) =>
        v.customer === customer.id &&
        v.day === input.day &&
        v.city === input.city &&
        wardKey(v.ward) === wardKey(input.ward) &&
        v.job === input.job &&
        v.stage !== "Từ chối",
    ),
    "Đã có yêu cầu cho điểm này.",
  );
  const v = visit.parse({
    ...input,
    id: state.version + 1,
    customer: customer.id,
    source: customer.rep,
    destination: area.owner,
    stage: "Chờ duyệt",
  });
  return { ...state, version: v.id, visits: [v, ...state.visits] };
}
export function decideVisit(
  state: TerritoryBook,
  actor: Actor,
  id: number,
  ok: boolean,
  customer?: Row,
) {
  check(actor === "director", "Chỉ Giám đốc duyệt phiếu liên vùng mẫu.");
  const v = state.visits.find((x) => x.id === id);
  check(v?.stage === "Chờ duyệt", "Phiếu không còn chờ.");
  check(
    !ok ||
      (customer?.id === v.customer &&
        customer.kind === "customer" &&
        customer.active &&
        !customer.mergedInto &&
        !customer.deleted &&
        customer.rep === v.source &&
        findArea(state.areas, v.city, v.ward)?.owner === v.destination),
    "Đã đổi địa bàn hoặc chủ hồ sơ. Trả lại phiếu.",
  );
  const stage: Visit["stage"] = ok ? "Đã duyệt" : "Từ chối";
  return {
    ...state,
    version: state.version + 1,
    visits: state.visits.map((x) => (x === v ? { ...x, stage } : x)),
  };
}
export function workFor(state: TerritoryBook, name: string) {
  return state.visits
    .filter((v) => v.stage === "Đã duyệt" && v.destination === name)
    .map(({ id, job, city, ward, day }) => ({ id, job, city, ward, day }));
}
