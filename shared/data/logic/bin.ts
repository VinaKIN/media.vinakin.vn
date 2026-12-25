// The bin. A record leaves the books only while nothing is written on it.
import {
  type DB,
  type Kind,
  type Row,
  list,
} from "../../../lib/crm/sales-model";

export const binDays = 30;
export const binKinds: Kind[] = [
  "customer",
  "contact",
  "lead",
  "product",
  "quote",
  "order",
];
export const kindNames: Partial<Record<Kind, string>> = {
  customer: "khách hàng",
  contact: "liên hệ",
  lead: "tiềm năng",
  deal: "cơ hội",
  quote: "báo giá",
  order: "đơn hàng",
  product: "hàng hóa",
  activity: "hoạt động",
  policy: "chính sách giá",
  movement: "phiếu kho",
  return: "phiếu trả hàng",
  refund: "phiếu hoàn tiền",
  invoice: "đề nghị hóa đơn",
  warranty: "phiếu bảo hành",
  care: "phiếu chăm sóc",
  stockout: "yêu cầu xuất kho",
  purchase: "yêu cầu mua",
  note: "ghi chú",
  site: "công trình",
  dossier: "hồ sơ web",
  request: "yêu cầu từ web",
  event: "sự kiện web",
  lot: "lô hàng",
};
// Every code a record points at.
export const refsOf = (x: Row) =>
  [
    x.customer,
    x.deal,
    x.quote,
    x.order,
    x.target,
    x.parent,
    x.contact,
    x.sku,
    ...(x.lines ?? []).flatMap((l) => [l.sku, ...l.parts.map((p) => p.sku)]),
    ...(x.parts ?? []).map((l) => l.sku),
    ...(x.cargo ?? []).map((l) => l.sku),
  ].filter((id): id is string => !!id);

// Notes, and the contacts of a customer, have no life of their own.
const follows = (r: Row, x: Row) =>
  (x.kind === "note" && x.target === r.id) ||
  (r.kind === "customer" && x.kind === "contact" && x.customer === r.id);
export const followers = (db: DB, r: Row) => {
  const near = Object.values(db).filter((x) => !x.deleted && follows(r, x));
  return [
    ...near,
    ...Object.values(db).filter(
      (x) =>
        !x.deleted &&
        !near.includes(x) &&
        x.kind === "note" &&
        near.some((n) => n.id === x.target),
    ),
  ];
};
// What still stands on this record; empty means it may go.
export function tiesOf(db: DB, r: Row): Row[] {
  const gone = new Set([r.id, ...followers(db, r).map((x) => x.id)]);
  return Object.values(db).filter(
    (x) =>
      !x.deleted &&
      !gone.has(x.id) &&
      (refsOf(x).some((id) => gone.has(id)) || x.mergedInto === r.id),
  );
}
export function tiesText(ties: Row[]) {
  const by = new Map<string, string[]>();
  for (const x of ties) {
    const name = kindNames[x.kind] ?? "hồ sơ";
    by.set(name, [...(by.get(name) ?? []), x.id]);
  }
  return [...by]
    .map(
      ([name, ids]) =>
        ids.length +
        " " +
        name +
        " (" +
        ids.slice(0, 3).join(", ") +
        (ids.length > 3 ? "…" : "") +
        ")",
    )
    .join(", ");
}
export function whyKept(db: DB, r: Row): string {
  if (!binKinds.includes(r.kind))
    return "Loại hồ sơ này không đưa vào Thùng rác.";
  if (r.mergedInto) return "Hồ sơ đã gộp, phải giữ để đối chiếu.";
  if (["quote", "order"].includes(r.kind) && r.status !== "Nháp")
    return "Chỉ xóa được bản còn Nháp.";
  if (r.kind === "lead" && r.web)
    return "Khách gửi từ web: dùng Xóa dữ liệu cá nhân trong hồ sơ.";
  if (
    r.kind === "contact" &&
    r.main &&
    list(db, "contact").some(
      (x) => x.customer === r.customer && x.id !== r.id && x.active,
    )
  )
    return "Chọn người chính khác trước.";
  // A converted lead is part of the customer's history.
  if (r.kind === "lead" && r.customer) return "Đã chuyển thành khách.";
  const ties = tiesOf(db, r);
  return ties.length
    ? "Đang gắn với " +
        tiesText(ties) +
        ". Chỉ có thể " +
        (r.kind === "product" ? "Ngừng bán." : "Ngừng theo dõi.")
    : "";
}
