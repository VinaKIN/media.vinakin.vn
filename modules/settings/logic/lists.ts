// Shared pick lists. A record keeps the words it was saved with; the list only
// says what the forms offer.
export const listNames = {
  source: "Nguồn khách",
  city: "Tỉnh, thành",
  industry: "Ngành nghề",
  scale: "Quy mô doanh thu",
  terms: "Điều khoản thanh toán",
  job: "Vai trò liên hệ",
  channel: "Kênh ưu tiên",
  brand: "Thương hiệu",
  unit: "Đơn vị tính",
  color: "Màu",
  origin: "Xuất xứ",
  legal: "Loại hình",
  title: "Chức danh",
  lose: "Lý do thua",
  back: "Lý do trả hàng",
  call: "Kết quả cuộc gọi",
  doc: "Loại tài liệu",
  tag: "Thẻ",
} as const;
export type ListKey = keyof typeof listNames;
export type ListItem = { name: string; off?: boolean };
export type Lists = Partial<Record<ListKey, ListItem[]>>;
export const listKeys = Object.keys(listNames) as ListKey[];

// 34 đơn vị hành chính cấp tỉnh từ 01/07/2025, Nghị quyết 202/2025/QH15.
export const provinces = [
  "Hà Nội",
  "TP.HCM",
  "Hải Phòng",
  "Đà Nẵng",
  "Cần Thơ",
  "Huế",
  "An Giang",
  "Bắc Ninh",
  "Cà Mau",
  "Cao Bằng",
  "Đắk Lắk",
  "Điện Biên",
  "Đồng Nai",
  "Đồng Tháp",
  "Gia Lai",
  "Hà Tĩnh",
  "Hưng Yên",
  "Khánh Hòa",
  "Lai Châu",
  "Lạng Sơn",
  "Lào Cai",
  "Lâm Đồng",
  "Nghệ An",
  "Ninh Bình",
  "Phú Thọ",
  "Quảng Ngãi",
  "Quảng Ninh",
  "Quảng Trị",
  "Sơn La",
  "Tây Ninh",
  "Thái Nguyên",
  "Thanh Hóa",
  "Tuyên Quang",
  "Vĩnh Long",
];
const names = (v: readonly string[]) => v.map((name) => ({ name }));
export const defaultLists: Record<ListKey, ListItem[]> = {
  source: names([
    "Website",
    "Facebook",
    "Zalo",
    "TikTok",
    "Hội thảo",
    "Giới thiệu",
    "Showroom",
    "Gọi đến",
    "Web Gertio",
    "Web Romadio",
  ]),
  city: names(provinces),
  industry: names([
    "Phân phối cửa và phụ kiện",
    "Thi công nhôm kính",
    "Xây dựng",
    "Thiết kế nội thất",
    "Bất động sản",
    "Khác",
  ]),
  scale: names([
    "Dưới 3 tỷ/năm",
    "3 đến 50 tỷ/năm",
    "50 đến 200 tỷ/năm",
    "Trên 200 tỷ/năm",
  ]),
  terms: names([
    "Thanh toán trước khi giao",
    "Đặt cọc 30%, còn lại khi giao",
    "Trả sau khi giao, theo số ngày nợ",
  ]),
  job: names([
    "Người quyết định",
    "Giám đốc",
    "Giám đốc dự án",
    "Quản lý cửa hàng",
    "Chỉ huy trưởng",
    "Thiết kế trưởng",
    "Trưởng phòng mua hàng",
    "Phụ trách mua hàng",
    "Kế toán trưởng",
    "Kỹ thuật",
    "Mua hàng",
    "Kế toán",
    "Khác",
  ]),
  channel: names(["Điện thoại", "Email", "Zalo", "Trực tiếp"]),
  brand: names(["CMECH", "ROMADIO", "GERTIO", "CIVRO", "WINBOSS"]),
  unit: names([
    "bộ",
    "cái",
    "m²",
    "mét",
    "cây",
    "thanh",
    "cuộn",
    "lần",
    "chuyến",
  ]),
  color: names([
    "Tiêu chuẩn",
    "Đen",
    "Trắng",
    "Xám",
    "Graphite",
    "Champagne",
    "Đồng nâu",
    "Bạc xước",
  ]),
  origin: names(["Việt Nam", "Trung Quốc", "Đức", "Ý"]),
  legal: names(["Công ty", "Hộ kinh doanh", "Cá nhân"]),
  title: names([
    "Giám đốc",
    "Phó giám đốc",
    "Trưởng phòng",
    "Quản lý dự án",
    "Nhân viên mua hàng",
    "Kế toán",
    "Kỹ sư",
    "Kiến trúc sư",
    "Chủ nhà",
  ]),
  lose: names([
    "Giá",
    "Tồn kho/tiến độ",
    "Kỹ thuật",
    "Đối thủ",
    "Khách dừng",
    "Khác",
  ]),
  back: names([
    "Sai kích thước",
    "Trầy xước khi giao",
    "Sai mẫu",
    "Lỗi sản xuất",
    "Khách đổi ý",
    "Khác",
  ]),
  call: names(["Đã nghe", "Không nghe máy", "Hẹn gọi lại", "Sai số"]),
  doc: names(["Bản vẽ", "Hợp đồng", "Báo giá", "Ảnh công trình", "Khác"]),
  tag: names(["Đỏ", "Vàng", "Xanh lá", "Xanh dương"]),
};
export const listOf = (lists: Lists | undefined, key: ListKey) =>
  lists?.[key] ?? defaultLists[key];
export const offered = (lists: Lists | undefined, key: ListKey) =>
  listOf(lists, key)
    .filter((x) => !x.off)
    .map((x) => x.name);
export const sameWord = (a: string, b: string) => wordKey(a) === wordKey(b);
export const wordKey = (v: string) =>
  v
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d")
    .replace(/\s+/g, " ")
    .trim();
// Which records carry a list's words, for counting and for renaming.
export const listFields: Record<ListKey, { kinds: string[]; field: string }> = {
  source: { kinds: ["customer", "lead", "deal"], field: "source" },
  city: { kinds: ["customer", "lead"], field: "city" },
  industry: { kinds: ["customer"], field: "industry" },
  scale: { kinds: ["customer"], field: "scale" },
  terms: { kinds: ["customer"], field: "terms" },
  job: { kinds: ["contact"], field: "job" },
  channel: { kinds: ["contact"], field: "channel" },
  brand: { kinds: ["product"], field: "brand" },
  unit: { kinds: ["product"], field: "unit" },
  color: { kinds: ["product"], field: "color" },
  origin: { kinds: ["product"], field: "origin" },
  legal: { kinds: ["customer"], field: "legal" },
  title: { kinds: ["contact", "lead"], field: "position" },
  lose: { kinds: ["deal"], field: "reason" },
  back: { kinds: ["return"], field: "reason" },
  call: { kinds: ["activity"], field: "outcome" },
  doc: { kinds: ["note"], field: "docType" },
  tag: {
    kinds: ["customer", "lead", "contact", "deal", "order"],
    field: "tags",
  },
};
// A lost deal keeps its reason in the same field a moved deal keeps its note.
export const carries = (key: ListKey, r: { kind: string; status?: string }) =>
  listFields[key].kinds.includes(r.kind) &&
  (key !== "lose" || r.status === "Thua");
export function wordsOf(key: ListKey, r: object): string[] {
  const v: unknown = Reflect.get(r, listFields[key].field);
  return Array.isArray(v)
    ? v.filter((x): x is string => typeof x === "string")
    : typeof v === "string" && v
      ? [v]
      : [];
}
// The formulas read these words, so renaming one would change a calculation.
export const lockedWords: Partial<Record<ListKey, string[]>> = {
  source: ["Web Gertio", "Web Romadio"],
  unit: ["m²"],
  brand: ["CMECH", "ROMADIO", "GERTIO", "CIVRO", "WINBOSS"],
  legal: ["Công ty", "Cá nhân"],
  tag: ["Đỏ", "Vàng", "Xanh lá", "Xanh dương"],
};
