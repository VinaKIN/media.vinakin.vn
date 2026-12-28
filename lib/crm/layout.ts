// What one role arranges on this browser: workspace boards, watched items and
// starred reports. Anything unreadable falls back to the built-in layout.
import { z } from "zod";
import { roles, type Role } from "./sales-model";

export const layoutKey = "vk.crm.layout.v1";
export const maxPins = 12;
export type Size = 1 | 2 | 3;
export const sizeNames: Record<Size, string> = {
  1: "Nhỏ",
  2: "Vừa",
  3: "Rộng",
};
type Def = { id: string; name: string; group: string; size: Size };
const def = (id: string, name: string, group: string, size: Size = 1): Def => ({
  id,
  name,
  group,
  size,
});
const watch = def("theo-doi", "Đang theo dõi", "Đang theo dõi", 3);
export const boards = {
  "kinh-doanh": {
    name: "Tình hình kinh doanh",
    blocks: [
      def("thang", "Doanh số và mục tiêu", "Kết quả bán hàng", 2),
      def("tuoi-no", "Tuổi nợ", "Kết quả bán hàng"),
      def("co-hoi", "Cơ hội đang mở", "Cơ hội và nhân viên", 2),
      def("nhan-vien", "Doanh số nhân viên", "Cơ hội và nhân viên"),
      def("luy-ke", "So doanh số với kỳ trước", "Phân tích doanh số", 2),
      def("loai", "Doanh số theo dòng sản phẩm", "Phân tích doanh số"),
      def("hang", "Doanh số theo thương hiệu", "Phân tích doanh số", 2),
      def("du-kien-thu", "Kế hoạch thu tiền 4 tuần", "Phân tích doanh số"),
      def("trang-thai", "Tiến độ đơn hàng", "Đơn hàng, tồn kho, công việc"),
      def("sap-het", "Hàng sắp hết", "Đơn hàng, tồn kho, công việc"),
      def("xu-ly", "Đề nghị và công việc", "Đơn hàng, tồn kho, công việc"),
      def("web-dai-ly", "Web & Đại lý", "Khách từ web và đại lý", 3),
      watch,
    ],
  },
  "viec-can-lam": {
    name: "Việc cần làm",
    blocks: [
      def("viec-dem", "Việc theo nhóm", "Việc hôm nay"),
      def("lich-ngay", "Lịch trong ngày", "Việc hôm nay", 2),
      def("bay-ngay", "Việc 7 ngày tới", "Kế hoạch và tiến độ", 2),
      def("dung-han", "Tỷ lệ hoàn thành đúng hạn", "Kế hoạch và tiến độ"),
      def("viec-ds", "Danh sách việc", "Kế hoạch và tiến độ", 3),
      watch,
    ],
  },
  "khach-hang": {
    name: "Khách hàng 360",
    blocks: [
      def("khach-thang", "Khách mua theo tháng", "Khách mua hàng", 2),
      def("khach-top", "10 khách mua nhiều nhất", "Khách mua hàng"),
      def("khach-nhom", "Theo nhóm khách", "Cơ cấu và chăm sóc"),
      def("khach-nguon", "Theo nguồn khách", "Cơ cấu và chăm sóc"),
      def("khach-tinh", "Theo tỉnh, thành", "Cơ cấu và chăm sóc"),
      def("khach-lau", "Số ngày từ lần mua cuối", "Cơ cấu và chăm sóc", 3),
      watch,
    ],
  },
} satisfies Record<string, { name: string; blocks: Def[] }>;
export type BoardId = keyof typeof boards;
export const boardIds = Object.keys(boards) as BoardId[];

const block = z.object({
  id: z.string().max(40),
  size: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  off: z.boolean().optional(),
});
const pin = z.object({
  type: z.enum(["metric", "record"]),
  // A record code, or "panel~slice?conditions" for a figure.
  id: z.string().min(1).max(300),
  // The value on the day it was pinned; the change is measured from here.
  base: z.number(),
  at: z.iso.date(),
  alert: z.enum(["above", "below"]).optional(),
  level: z.number().optional(),
  // Whether the level is crossed now, and the reminder of that crossing.
  hit: z.boolean().optional(),
  told: z.object({ at: z.iso.date(), value: z.number() }).optional(),
});
const gridView = z.object({
  order: z.array(z.number().int().nonnegative()).max(256).optional(),
  widths: z.record(z.string(), z.number().min(100).max(460)).optional(),
  hidden: z.array(z.number().int().nonnegative()).max(256).optional(),
  metricsOff: z.boolean().optional(),
});
export type GridView = z.infer<typeof gridView>;
const layout = z.object({
  classicCustomer: z.boolean().optional().catch(undefined),
  hiddenCustomerFacts: z
    .array(z.string().max(64))
    .max(40)
    .optional()
    .catch(undefined),
  grids: z.record(z.string(), gridView).optional().catch(undefined),
  board: z.enum(boardIds as [BoardId, ...BoardId[]]).default("kinh-doanh"),
  blocks: z
    .partialRecord(z.enum(boardIds as [BoardId, ...BoardId[]]), z.array(block))
    .default({}),
  pins: z.array(pin).max(maxPins).default([]),
  stars: z.array(z.string().max(120)).max(60).default([]),
  // Reminders already seen, or put off until a day.
  noted: z
    .array(
      z.object({ id: z.string().max(300), until: z.iso.date().optional() }),
    )
    .max(1000)
    .default([]),
  // Which groups of the bell are off, and how many days ahead they speak up.
  remind: z
    .object({
      off: z.array(z.string().max(60)).max(40).default([]),
      ahead: z
        .record(z.string().max(60), z.number().int().min(0).max(60))
        .default({}),
    })
    .default({ off: [], ahead: {} }),
});
export type Block = z.infer<typeof block>;
export type Pin = z.infer<typeof pin>;
export type Layout = z.infer<typeof layout>;
export const freshLayout = (): Layout => layout.parse({});

function record(raw: string | null | undefined): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(raw ?? "{}");
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}
export function readLayout(raw: string | null | undefined, role: Role): Layout {
  const parsed = layout.safeParse(record(raw)[role] ?? {});
  return parsed.success ? parsed.data : freshLayout();
}
// Only this role's part changes; the other roles keep what they saved.
export function writeLayout(
  raw: string | null | undefined,
  role: Role,
  next: Layout,
) {
  const all = record(raw);
  return JSON.stringify({
    ...Object.fromEntries(
      Object.entries(all).filter(([k]) => roles.safeParse(k).success),
    ),
    [role]: layout.parse(next),
  });
}

export type Placed = Def & { off: boolean };
// Saved order first; unknown blocks are dropped and new ones added at the end.
export function arrange(board: BoardId, saved?: Block[]): Placed[] {
  const defs: Def[] = boards[board].blocks,
    seen = new Set<string>(),
    result: Placed[] = [];
  for (const b of saved ?? []) {
    const found = defs.find((d) => d.id === b.id);
    if (!found || seen.has(b.id)) continue;
    seen.add(b.id);
    result.push({ ...found, size: b.size, off: !!b.off });
  }
  for (const d of defs) if (!seen.has(d.id)) result.push({ ...d, off: false });
  return result;
}
export const blocksOf = (placed: Placed[]): Block[] =>
  placed.map(({ id, size, off }) => ({ id, size, ...(off ? { off } : {}) }));
export function moveBlock(placed: Placed[], id: string, to: number) {
  const from = placed.findIndex((b) => b.id === id);
  if (from < 0 || to < 0 || to >= placed.length) return placed;
  const next = placed.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
// Headings only help while the blocks of one group still stand together.
export function sections(placed: Placed[]) {
  const shown = placed.filter((b) => !b.off),
    result: { title: string; blocks: Placed[] }[] = [];
  for (const b of shown) {
    const last = result.at(-1);
    if (last?.title === b.group) last.blocks.push(b);
    else result.push({ title: b.group, blocks: [b] });
  }
  return new Set(result.map((s) => s.title)).size === result.length
    ? result
    : [{ title: "", blocks: shown }];
}

const crossed = (p: Pin, value: number) =>
  p.alert && p.level !== undefined
    ? p.alert === "above"
      ? value > p.level
      : value < p.level
    : false;
// One reminder for each crossing: it is armed again once the value goes back.
export function checkPins(
  pins: Pin[],
  valueOf: (p: Pin) => number | null,
  today: string,
): Pin[] | null {
  let changed = false;
  const next = pins.map((p) => {
    const value = valueOf(p);
    if (value === null) return p;
    const now = crossed(p, value);
    if (now === !!p.hit) return p;
    changed = true;
    return now
      ? { ...p, hit: true, told: { at: today, value } }
      : { ...p, hit: false };
  });
  return changed ? next : null;
}

// Column spans that leave no holes: a row that cannot take the next block
// stretches its last one.
export function pack(sizes: Size[], columns: number) {
  const spans: number[] = [];
  let used = 0;
  sizes.forEach((size, i) => {
    const want = Math.min(size, columns);
    if (used + want > columns) {
      spans[i - 1] += columns - used;
      used = 0;
    }
    spans.push(want);
    used = (used + want) % columns;
  });
  if (used && spans.length) spans[spans.length - 1] += columns - used;
  return spans;
}
