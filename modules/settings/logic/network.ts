import { z } from "zod";
import type { Actor } from "./control";
import { sites } from "./overview";

const coord = z.number().int();
const site = z
  .strictObject({
    id: z.string().regex(/^(hn|dn|hcm|point-[1-9]\d*)$/),
    name: z.string().trim().min(1).max(38),
    address: z.string().trim().max(150),
    x: coord.min(8).max(166),
    y: coord.min(8).max(204),
    unit: z.string().max(31),
    showroom: z.boolean(),
    warehouse: z.boolean(),
  })
  .refine(
    (s) =>
      s.showroom === sites.some((a) => a.id === s.id) &&
      s.warehouse === sites.some((a) => a.id === s.id && a.warehouse),
  );
const change = z.strictObject({
  rev: z.number().int().positive(),
  at: z.iso.datetime(),
  before: site.optional(),
  after: site,
});
export const network = z
  .strictObject({
    version: z.number().int().nonnegative(),
    sites: z.array(site).min(3),
    pending: z.array(change),
    history: z
      .array(
        change.extend({
          by: z.enum(["director", "admin"]),
          action: z.enum(["Lưu", "Đề xuất", "Duyệt", "Từ chối"]),
        }),
      )
      .max(30),
  })
  .refine(
    (n) =>
      sites.every((s) => n.sites.some((x) => x.id === s.id)) &&
      new Set(n.sites.map((x) => x.id)).size === n.sites.length,
  );
export type Place = z.infer<typeof site>;
export type Network = z.infer<typeof network>;
const positions = [
  [76, 40],
  [109, 113],
  [85, 176],
];
export function emptyNetwork(): Network {
  return {
    version: 0,
    pending: [],
    history: [],
    sites: sites.map((s, i) => ({
      ...s,
      x: positions[i][0],
      y: positions[i][1],
      address: "",
      showroom: true,
      unit: "",
    })),
  };
}
export function visibleSites(data?: Network) {
  return (data ?? emptyNetwork()).sites;
}
export function selectedSite(data?: Network, id?: string) {
  const rows = visibleSites(data);
  return rows.find((s) => s.id === id) ?? rows[0];
}
export function requiresApproval(old: Place | undefined, next: Place) {
  return !old || old.unit !== next.unit;
}
export function differences(old: Place | undefined, next: Place) {
  const result: string[] = [];
  if (!old || old.name !== next.name) result.push("Tên điểm");
  if (old?.address !== next.address) result.push("Địa chỉ");
  if (!old || old.x !== next.x || old.y !== next.y) result.push("Vị trí");
  if (old?.unit !== next.unit) result.push("Đơn vị");
  return result;
}
function validate(state: Network, candidate: Place, units: string[]) {
  const test = site.safeParse(candidate);
  if (!test.success)
    throw Error("Kiểm tra tên, địa chỉ, tọa độ trên sơ đồ và loại địa điểm.");
  const v = test.data;
  if (v.unit && !units.includes(v.unit))
    throw Error("Đơn vị không còn hoạt động. Vui lòng chọn lại.");
  const others = [...state.sites, ...state.pending.map((p) => p.after)].filter(
    (s) => s.id !== v.id,
  );
  const fold = (s: string) =>
    s.normalize("NFC").toLocaleLowerCase("vi").replace(/\s+/g, " ");
  if (others.some((s) => fold(s.name) === fold(v.name)))
    throw Error("Tên điểm đã có hoặc đang chờ duyệt.");
  if (others.some((s) => Math.hypot(s.x - v.x, s.y - v.y) < 23))
    throw Error("Hai điểm quá gần. Kéo chấm ra xa để có thể chọn riêng.");
  return v;
}
function checkVersion(state: Network, expected: number) {
  if (state.version !== expected)
    throw Error("Danh sách địa điểm đã thay đổi. Hãy mở lại bản mới.");
}
function apply(
  state: Network,
  item: z.infer<typeof change>,
  by: "admin" | "director",
  action: Network["history"][number]["action"],
) {
  const { after, before } = item;
  const replace = action === "Lưu" || action === "Duyệt";
  return network.parse({
    version: item.rev,
    sites: !replace
      ? state.sites
      : before
        ? state.sites.map((s) => (s.id === after.id ? after : s))
        : [...state.sites, after],
    pending:
      action === "Đề xuất"
        ? [item, ...state.pending]
        : state.pending.filter((r) => r.after.id !== after.id),
    history: [{ ...item, by, action }, ...state.history].slice(0, 30),
  });
}
export function saveSite(
  state: Network,
  draft: Place,
  actor: Actor,
  expected: number,
  at: string,
  units: string[],
) {
  if (actor !== "admin") throw Error("Chỉ Quản trị hệ thống được chỉnh sơ đồ.");
  checkVersion(state, expected);
  const before = state.sites.find((s) => s.id === draft.id);
  if (draft.id && !before) throw Error("Không tìm thấy địa điểm.");
  if (state.pending.some((p) => p.after.id === draft.id))
    throw Error("Điểm này đã có đề nghị chờ duyệt.");
  const rev = expected + 1;
  const after = validate(
    state,
    { ...draft, id: draft.id || "point-" + rev },
    units,
  );
  if (!differences(before, after).length) throw Error("Chưa có thay đổi.");
  return apply(
    state,
    { before, after, at, rev },
    actor,
    requiresApproval(before, after) ? "Đề xuất" : "Lưu",
  );
}
export function reviewSite(
  state: Network,
  rev: number,
  actor: Actor,
  expected: number,
  approve: boolean,
  at: string,
  units: string[],
) {
  if (actor !== "director") throw Error("Chỉ Giám đốc được duyệt địa điểm.");
  checkVersion(state, expected);
  const item = state.pending.find((p) => p.rev === rev);
  if (!item) throw Error("Đề nghị không còn chờ duyệt.");
  if (approve) validate(state, item.after, units);
  return apply(
    state,
    { ...item, rev: expected + 1, at },
    actor,
    approve ? "Duyệt" : "Từ chối",
  );
}
export function restoreSite(
  state: Network,
  rev: number,
  actor: Actor,
  expected: number,
  at: string,
  units: string[],
) {
  const record = state.history.find(
    (x) => x.rev === rev && ["Lưu", "Duyệt"].includes(x.action),
  );
  if (!record?.before) throw Error("Không có bản trước để khôi phục.");
  return saveSite(state, record.before, actor, expected, at, units);
}
