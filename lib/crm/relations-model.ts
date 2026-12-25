import { z } from "zod";
import {
  changes,
  entity,
  lineSchema,
  type Row,
  type DB,
  type Line,
} from "./sales-model";
import { ensure, reprice, total } from "./sales-calc";
import { stoppedSku, activeOrder } from "./sales-links";

const code = z.string().trim().min(1).max(60);
const extension = {
  source_deal_id: code.optional(),
  referenceQuote: code.optional(),
  previousDeal: code.optional(),
  supplementary: z.boolean().optional(),
  conversionKey: z.string().max(100).optional(),
  segment: z.string().trim().max(100).optional(),
  brandSnapshot: z.array(z.string().max(160)).optional(),
  mediaLock: z.literal("MEDIA_LOCK_OLD").optional(),
};
export type RelatedRow = Row & z.infer<z.ZodObject<typeof extension>>;
export const related = (r: RelatedRow) => r;
export const relationalEntity = entity
  .extend(extension)
  .refine(
    (r) =>
      !r.source_deal_id || (r.kind === "order" && r.source_deal_id === r.deal),
  );
export const relationalChanges = changes.extend({
  rows: z.record(z.string(), relationalEntity),
});
export const isDirect = (r: RelatedRow) =>
  r.kind === "order" && !!r.source_deal_id && !r.quote;

const input = z.strictObject({
  key: z.string().regex(/^[a-zA-Z0-9_-]{8,100}$/),
  quote: code.optional(),
  additional: z.boolean(),
  lines: z
    .array(lineSchema.pick({ qty: true, vat: true, sku: true }).strict())
    .min(1),
  warehouse: z.string().trim().max(100),
  receiver: z.string().trim().max(160),
  address: z.string().trim().max(500),
  due: z.iso.date().optional(),
  eta: z.iso.date().optional(),
  note: z.string().max(1000),
  intent: z.enum(["draft", "submit", "confirm"]),
  advance: z.boolean(),
});
export type Conversion = z.infer<typeof input>;
export const readConversion = (value: unknown) => input.parse(value);
export const quickSource = "crm_deals_quick_create";
export const segments = [
  "Đại lý",
  "Thầu nhôm kính",
  "Kiến trúc sư",
  "Chủ đầu tư / Chủ nhà",
] as const;
export const priceGroup = (s: string) =>
  s === segments[1] ? "Nhà thầu" : s === segments[3] ? "Chủ đầu tư" : s;
export const brandsOf = (db: DB, lines: Line[] = []) => [
  ...new Set(
    lines
      .flatMap((l) => [l.sku, ...l.parts.map((p) => p.sku)])
      .map((id) => db[id]?.brand?.trim().toUpperCase())
      .filter((s): s is string => !!s),
  ),
];

export function lockedSku(db: DB, lines: Line[] = []) {
  return lines
    .flatMap((l) => [l.sku, ...l.parts.map((p) => p.sku)])
    .find((id) => {
      const p: RelatedRow | undefined = db[id];
      return (
        id === "MEDIA_LOCK_OLD" ||
        p?.mediaLock === "MEDIA_LOCK_OLD" ||
        p?.status === "MEDIA_LOCK_OLD" ||
        p?.tags?.includes("MEDIA_LOCK_OLD")
      );
    });
}

// Only include explicitly supported sales fields. base/list are selling tariffs.
export function stripCostFields(line: Line): Line {
  const {
    sku,
    price,
    list,
    base,
    qty,
    vat,
    discount,
    width,
    height,
    minimum,
    policy,
    why,
    parts,
    gift,
    note,
    bar,
  } = line;
  return lineSchema.parse({
    sku,
    price,
    list,
    base,
    qty,
    vat,
    discount,
    width,
    height,
    minimum,
    policy,
    why,
    delivered: 0,
    parts: parts.map(({ sku, qty }) => ({ sku, qty })),
    ...(gift && { gift }),
    ...(note && { note }),
    ...(bar && { bar }),
  });
}
export function checkGoods(db: DB, lines: Line[] = []) {
  ensure(lines.length, "Cần ít nhất một dòng hàng. Bấm Sửa để bổ sung.");
  const locked = lockedSku(db, lines);
  ensure(!locked, "MEDIA_LOCK_OLD · Mã hàng bị khóa: " + locked);
  const stopped = stoppedSku(db, lines);
  ensure(!stopped, "Mã " + stopped + " đã ngừng bán hoặc không còn tồn tại.");
  for (const l of lines)
    ensure(
      db[l.sku]?.kind === "product" &&
        l.qty > 0 &&
        ((!l.width && !l.height) ||
          (l.width > 0 && l.height > 0 && Number.isInteger(l.qty))),
      "Kiểm tra dòng hàng và kích thước.",
    );
}
export function quoteEligible(db: DB, q: Row, d: Row, day: string) {
  return (
    q.kind === "quote" &&
    q.deal === d.id &&
    q.customer === d.customer &&
    q.status === "Đồng ý" &&
    (!q.until || q.until >= day) &&
    !activeOrder(db, q) &&
    !Object.values(db).some(
      (x) =>
        x.kind === "quote" &&
        x.series === q.series &&
        x.sent &&
        (x.version ?? 1) > (q.version ?? 1),
    )
  );
}
export function prepareLines(
  db: DB,
  d: Row,
  day: string,
  q: Row | undefined,
  edits: Conversion["lines"],
) {
  checkGoods(db, d.lines);
  if (q)
    ensure(
      quoteEligible(db, q, d, day),
      "Báo giá đã thay đổi, đã sử dụng hoặc hết hiệu lực.",
    );
  const source = (q ?? d).lines ?? [];
  checkGoods(db, source);
  ensure(
    edits.length === source.length &&
      edits.every((e, i) => e.sku === source[i].sku),
    "Hàng hóa đã thay đổi. Vui lòng mở lại.",
  );
  const bound =
    !!q &&
    edits.every((e, i) => e.qty === source[i].qty && e.vat === source[i].vat);
  const clean = source.map((l, i) =>
    stripCostFields({ ...l, qty: edits[i].qty, vat: edits[i].vat }),
  );
  const lines = bound
    ? clean
    : reprice(db, clean, d.customer!, day).map(stripCostFields);
  checkGoods(db, lines);
  const discount = (q ?? d).discount ?? 0;
  ensure(total({ ...d, lines, discount }) > 0, "Giá trị phải lớn hơn 0.");
  return { lines, discount, bound };
}

// Technical audit records deliberately omit customer fields and free text.
export function auditView(r: RelatedRow | undefined) {
  if (!r) return "null";
  const {
    id,
    kind,
    customer,
    deal,
    quote,
    order,
    status,
    step,
    source_deal_id,
    referenceQuote,
    previousDeal,
    supplementary,
  } = r;
  return JSON.stringify({
    id,
    kind,
    customer,
    deal,
    quote,
    order,
    status,
    step,
    source_deal_id,
    referenceQuote,
    previousDeal,
    supplementary,
  });
}
