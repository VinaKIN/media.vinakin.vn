import { reps } from "../../../lib/crm/presentation";
import type { Role } from "../../../lib/crm/sales-model";
import { plus } from "../../../lib/crm/sales-calc";
import type { Sheet } from "../../../shared/data/logic/sheet";
import type { Slug } from "../../../config/crm-tags.config";

export const names = {
  category: "Loại hàng hóa",
  product: "Hàng hóa",
  customer: "Khách hàng",
  contact: "Liên hệ",
  lead: "Tiềm năng",
  policy: "Chính sách giá",
  movement: "Tồn kho",
  deal: "Cơ hội",
  quote: "Báo giá",
  order: "Đơn hàng",
  activity: "Lịch chăm sóc",
  route: "Đi tuyến",
};
export type Source = keyof typeof names;
export const kinds = Object.keys(names) as Source[];
export const allow = (role: Role, k: Source) =>
  (role === "director" && !["order", "quote", "movement"].includes(k)) ||
  role === "manager" ||
  (role === "sale" && ["customer", "contact", "lead", "route"].includes(k));
export const targets: Record<Slug, Source> = {
  "crm-workspace": "customer",
  "crm-customers": "customer",
  "crm-contacts": "contact",
  "crm-deals": "deal",
  "crm-quotes": "quote",
  "crm-orders": "order",
  "crm-activities": "route",
  "crm-products": "product",
  "crm-product-categories": "category",
  "crm-pricing-policy": "policy",
  "crm-reports": "order",
  "crm-ai-center": "customer",
  "crm-all": "customer",
  "action-create": "customer",
  "action-import": "customer",
  "action-convert-lead": "lead",
  "action-from-customer": "contact",
  "action-from-deal": "quote",
  "action-filter": "product",
  "action-search": "customer",
  "action-ai-ad-image": "product",
  "action-ai-report": "order",
  "activity-task": "activity",
  "activity-call": "activity",
  "activity-meeting": "activity",
  "activity-route": "route",
  "product-discount-accumulated": "policy",
  "product-discount-order": "policy",
  "product-points": "customer",
  "report-debt": "order",
  "report-pipeline-pool": "deal",
  "report-promotion": "policy",
  "report-inventory": "movement",
  "report-ecommerce": "order",
};
export const headings = {
  id: "Mã",
  name: "Tên",
  group: "Nhóm khách",
  city: "Tỉnh thành",
  address: "Địa chỉ",
  phone: "Điện thoại",
  taxId: "Mã số thuế",
  email: "Email",
  rep: "Phụ trách",
  source: "Nguồn",
  note: "Ghi chú",
  customer: "Mã khách hàng",
  job: "Chức vụ",
  org: "Đơn vị",
  brand: "Thương hiệu",
  parent: "Mã loại hàng",
  unit: "Đơn vị tính",
  price: "Giá bán",
  tax: "VAT",
  sku: "Mã hàng",
  qty: "Số lượng",
  warehouse: "Kho",
  deal: "Mã cơ hội",
  quote: "Mã báo giá",
  order: "Mã đơn hàng",
  contact: "Mã liên hệ",
  until: "Đến ngày",
  from: "Từ ngày",
  due: "Hạn",
  date: "Ngày",
  time: "Giờ",
  type: "Loại việc",
  site: "Điểm ghé",
  discount: "Chiết khấu %",
  minQty: "Số lượng tối thiểu",
  receiver: "Người nhận",
  location: "Địa điểm",
  amount: "Giá trị dự kiến",
  next: "Ngày hẹn lại",
  priority: "Ưu tiên",
  eta: "Ngày giao",
};
export type Field = keyof typeof headings;
export type Cells = Partial<Record<Field, string>>;
export const columns: Record<Source, Field[]> = {
  customer: ["id", "name", "phone", "email", "taxId", "group", "city", "address", "source", "rep", "note"],
  contact: ["id", "name", "customer", "phone", "email", "job", "note"],
  lead: ["id", "name", "phone", "email", "org", "city", "source", "rep", "note"],
  category: ["id", "name", "parent", "note"],
  product: ["id", "name", "parent", "unit", "brand", "price", "tax", "note"],
  policy: ["id", "name", "sku", "parent", "group", "discount", "minQty", "from", "until", "priority"],
  movement: ["id", "sku", "qty", "warehouse", "note"],
  deal: ["id", "name", "customer", "rep", "sku", "qty", "amount", "due", "next", "note"],
  quote: ["id", "name", "customer", "deal", "sku", "qty", "until", "note"],
  order: [
    "id",
    "name",
    "customer",
    "deal",
    "quote",
    "sku",
    "qty",
    "warehouse",
    "due",
    "eta",
    "address",
    "receiver",
    "note",
  ],
  activity: [
    "id",
    "name",
    "type",
    "customer",
    "contact",
    "deal",
    "order",
    "date",
    "time",
    "rep",
    "location",
    "note",
  ],
  route: ["id", "name", "customer", "date", "time", "site"],
};
const aliases: Partial<Record<Field, string>> = {
  id: "code|ma ho so",
  name: "ten ho so|tieu de|noi dung|ho ten",
  group: "nhom|phan loai",
  phone: "sdt|so dien thoai|dien thoai di dong|tel",
  taxId: "mst",
  rep: "nhan vien|nguoi phu trach|sale|nhan vien phu trach",
  parent: "ma nhom|ma loai|ma cha|loai hang|ma nhom hang",
  city: "tinh|tinh thanh pho|thanh pho|khu vuc",
  unit: "dvt",
  tax: "thue vat|thue suat|vat %",
  price: "gia|don gia|gia niem yet",
  customer: "ma kh|khach hang|customer id",
  sku: "ma hang hoa|ma san pham|san pham",
  qty: "sl|so luong dieu chinh",
  warehouse: "ten kho",
  note: "ly do|dien giai",
  site: "ten diem|ten diem ghe|dai ly cong trinh|dia diem|dia chi",
  date: "ngay hen|ngay ghe|ngay di",
  time: "gio hen|gio ghe",
  type: "loai hoat dong|loai",
  until: "hieu luc den|ngay het han|han bao gia",
  from: "ngay bat dau",
  deal: "ma ch|co hoi",
  quote: "ma bg|bao gia",
  order: "ma dh|don hang",
  contact: "ma lh|lien he",
  discount: "chiet khau|phan tram chiet khau",
  due: "han chot|han thu",
  amount: "gia tri|so tien",
};
const nouns: Record<Source, string> = {
  customer: "khach hang|khach|kh|cong ty|doanh nghiep",
  contact: "lien he|lh|nguoi lien he",
  lead: "tiem nang|khach tiem nang",
  product: "hang hoa|hang|san pham|sp|hh",
  category: "loai hang hoa|loai hang|nhom hang|loai",
  policy: "chinh sach gia|chinh sach|cs",
  deal: "co hoi|ch",
  quote: "bao gia|bg",
  order: "don hang|don|dh",
  activity: "lich cham soc|cong viec|hoat dong|nhiem vu|lich hen|cuoc goi",
  route: "di tuyen|tuyen|ke hoach tuan|ke hoach tuyen",
  movement: "ton kho|phieu kho|phieu",
};
export const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
export const sheetKind = (s: string) =>
  kinds.find((k) => [k, names[k], ...nouns[k].split("|")].some((v) => norm(v) === norm(s)));
export function guess(k: Source, header: string[]): (Field | "")[] {
  return header.map((h) => {
    const key = norm(h);
    if (!key) return "";
    if (k === "product" && key === "sku") return "id";
    if (k === "category" && key === "macha") return "parent";
    if (k === "category" && key === "maloaihangcha") return "parent";
    for (const n of nouns[k].split("|")) {
      if (key === "ma" + norm(n)) return "id";
      if (key === "ten" + norm(n)) return "name";
    }
    return (
      columns[k].find((c) => [c, headings[c], ...(aliases[c] ?? "").split("|")].some((v) => norm(v) === key)) ?? ""
    );
  });
}
export type Input = { kind: Source; sheet: Sheet; map: (Field | "")[]; enabled: boolean };
export function prepare(sheet: Sheet, kind: Source, enabled = true): Input {
  return { kind, sheet, map: guess(kind, sheet.rows[0] ?? []), enabled };
}
export function example(k: Source, today: string): Sheet {
  const cells: Cells = {
    id: "TEST-" + k,
    name: names[k] + " mẫu",
    phone: "",
    email: "",
    city: "Hà Nội",
    group: "Đại lý",
    rep: reps[0],
    source: "Khác",
    customer: "TEST-customer",
    parent: "TEST-category",
    sku: "TEST-product",
    price: "150000",
    qty: k === "movement" ? "20" : "2",
    tax: "8",
    brand: "CMECH",
    unit: "Bộ",
    warehouse: "Hà Nội",
    date: today,
    time: "09:00",
    from: today,
    until: plus(today, 7),
    due: plus(today, 7),
    deal: "TEST-deal",
    contact: "TEST-contact",
    type: "Lịch hẹn",
    site: "Đại lý mẫu",
    note: k === "movement" ? "Kiểm kê mẫu" : "",
    discount: "2",
    minQty: "3",
    priority: "1",
  };
  if (k === "category" || k === "policy") delete cells.parent;
  if (k === "lead") cells.phone = "0900000039";
  if (k === "customer") cells.phone = "0900000038";
  if (k === "order") {
    cells.quote = "";
    cells.id = "TEST-ORDER";
  }
  const fields = columns[k];
  return {
    name: names[k],
    rows: [
      fields.map((f) => (k === "category" && f === "parent" ? "Mã loại hàng cha" : headings[f])),
      fields.map((f) => cells[f] ?? ""),
    ],
  };
}
