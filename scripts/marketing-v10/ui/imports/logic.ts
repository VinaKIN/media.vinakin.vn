export const fields = [
  ["prefix", "Xưng hô", "aim_xung_ho", "danh xung"],
  ["last", "Họ và đệm", "last_name", "ho dem", "ho va ten dem", "ho"],
  [
    "name",
    "Tên",
    "first_name",
    "ho ten",
    "ho va ten",
    "ten khach hang",
    "ten lien he",
  ],
  ["office", "Phòng ban", "department"],
  ["job", "Chức danh", "job_title", "chuc vu"],
  ["company", "Công ty", "company", "doanh nghiep", "to chuc", "ten cong ty"],
  [
    "email",
    "Email",
    "email",
    "e mail",
    "dia chi email",
    "email ca nhan",
    "email co quan",
  ],
  [
    "phone",
    "Số điện thoại",
    "phone",
    "dien thoai",
    "sdt",
    "mobile",
    "di dong",
    "dien thoai di dong",
    "so di dong",
  ],
  [
    "interest",
    "Loại hàng hóa quan tâm",
    "interest",
    "loai hang hoa",
    "nhom hang",
    "loai hang quan tam",
    "nhu cau",
    "loai hang hoa quan tam bat buoc",
  ],
  ["product", "Hàng hóa", "product", "san pham", "san pham quan tam"],
  ["brand", "Thương hiệu", "brand", "nhan hang"],
  ["source", "Nguồn Marketing", "source", "nguon", "kenh"],
  [
    "opt",
    "Đồng ý Email",
    "email_opt_in",
    "dong y nhan email",
    "dong y nhan email marketing",
  ],
  ["proof", "Căn cứ đồng ý", "consent_ref", "ma xac nhan"],
  ["region", "Tỉnh / thành", "region", "province", "tinh", "thanh pho", "tinh thanh pho", "dia ban", "city"],
] as const;
export type Key = (typeof fields)[number][0];
export type Mapping = (Key | "")[];
export const categories = [
  "Cửa nhôm kính",
  "Phụ kiện cửa",
  "Mặt dựng",
  "Nội thất",
  "Giải pháp tổng thể",
];
export const brands = ["GERTIO", "Romadio", "Cmech", "Ponzio", "VinaKIN DOOR"];
export const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export function guess(head: string[]): Mapping {
  return head.map(
    (h) =>
      fields.find((f) => f.slice(1).some((t) => norm(h) === norm(t)))?.[0] ??
      "",
  );
}
export function mappingError(m: Mapping) {
  const keys = m.filter(Boolean);
  if (new Set(keys).size !== keys.length)
    return "Một thuộc tính đang được ghép nhiều lần. Bỏ chọn cột thừa.";
  if (!m.includes("interest") || (!m.includes("phone") && !m.includes("email")))
    return "Cần ghép Loại hàng hóa quan tâm và ít nhất một cột Email hoặc Số điện thoại.";
  return "";
}
export function checkSheet(rows: string[][]) {
  if (rows.length < 2)
    throw Error("Cần hàng tiêu đề và ít nhất một dòng dữ liệu.");
  if (rows.length > 12001)
    throw Error("Vượt 12.000 dòng dữ liệu. Hãy chia nhỏ tệp.");
  if (
    rows.some(
      (r) =>
        r.length > rows[0].length &&
        r.slice(rows[0].length).some((v) => v.trim()),
    )
  )
    throw Error("Có dữ liệu ngoài các cột tiêu đề. Kiểm tra dòng đầu tiên.");
}
export function sample(n = 6, broken = false) {
  return [
    fields.map((f) => String(f[1])),
    ...Array.from({ length: n }, (_, i) => [
      "Anh",
      "Minh",
      "Khách " + (i + 1),
      "Dự án",
      "Phụ trách",
      "Hồ sơ " + (i + 1),
      "lienhe" + (i + 1) + "@example.test",
      i % 3 === 1 ? "" : "0900" + String(i).padStart(6, "0"),
      broken ? "" : categories[i % 5],
      "",
      brands[i % 5],
      "Showroom",
      i % 3 === 2 ? "Không" : "Có",
      i % 3 === 2 ? "" : "DX-" + (i + 1),
    ]),
  ];
}
export type Lead = Record<Exclude<Key, "region">, string> & {
  region?: string;
  segments?: string[];

  profile?: "Liên hệ" | "Lead";
  blockedTopics?: Topic[];
  row: number;
  consent: boolean;
  issues: string[];
  duplicate: boolean;
};
export const phoneKey = (v: string) =>
  v.replace(/[ ().-]/g, "").replace(/^\+?84(?=\d{9,10}$)/, "0");
export const goodPhone = (s: string) =>
  /^0(?:[35789]\d{8}|2\d{9})$/.test(phoneKey(s));
export const goodEmail = (s: string) =>
  /^[^@\s,;]+@[^@\s,;.]+(?:\.[^@\s,;.]+)+$/.test(s);
export function starter() {
  const rows = sample(30);
  for (let i = 1; i < rows.length; i++) {
    rows[i][2] = "Liên hệ " + i;
    rows[i][6] = "showroom" + i + "@example.test";
    if (rows[i][7]) rows[i][7] = "0900000" + String(500 + i);
  }
  return inspectRows(rows, guess(rows[0]), new Map());
}
export const clean = (v: string) =>
  ["", "---", "–", "-", "—", "- - -"].includes(v.trim()) ? "" : v.trim();
export function inspectRows(
  rows: string[][],
  m: Mapping,
  choices: Map<string, string>,
  existing: Lead[] = [],
) {
  checkSheet(rows);
  const err = mappingError(m);
  if (err) throw Error(err);
  const used = new Set<string>();
  const keys = (l: Lead) => [l.email.trim().toLowerCase(), phoneKey(l.phone)].filter(Boolean);
  for (const l of existing) for (const k of keys(l)) used.add(k);
  const incoming: Lead[] = [];
  for (let i = 1; i < rows.length; i++) {
    const l: Lead = {
      prefix: "",
      last: "",
      name: "",
      office: "",
      job: "",
      company: "",
      email: "",
      phone: "",
      interest: "",
      product: "",
      brand: "",
      source: "",
      opt: "",
      proof: "",
      row: i + 1,
      consent: false,
      issues: [],
      duplicate: false,
    };
    m.forEach((k, j) => {
      if (k) l[k] = clean(rows[i][j] || "");
    });
    l.email = l.email.toLowerCase();
    l.phone = phoneKey(l.phone);
    const target = choices.get(l.interest) ?? l.interest;
    const found = categories.find((c) => norm(c) === norm(target));
    if (!found)
      l.issues.push(
        !l.interest ? "Thiếu loại hàng quan tâm" : "Chưa khớp loại hàng",
      );
    else l.interest = found;
    if (!l.phone && !l.email) l.issues.push("Thiếu email hoặc điện thoại");
    if (l.phone && !goodPhone(l.phone)) l.issues.push("Điện thoại chưa hợp lệ");
    if (l.email && !goodEmail(l.email)) l.issues.push("Email chưa hợp lệ");
    if (!l.issues.length) {
      l.duplicate = keys(l).some((k) => used.has(k));
      if (l.duplicate)
        l.issues.push("Trùng email hoặc số điện thoại, cần đối chiếu");
      else for (const key of keys(l)) used.add(key);
    }
    // A spreadsheet alone is not an authorization to send. This flag only
    // controls the rehearsal audience and requires an explicit reference.
    l.consent =
      !!l.email &&
      ["1", "yes", "co", "dong y", "true"].includes(norm(l.opt)) &&
      !!l.proof;
    incoming.push(l);
  }
  return incoming;
}
export const crmReady = (l: Lead) =>
  !l.issues.length &&
  (goodPhone(l.phone) || goodEmail(l.email)) &&
  !!l.interest;
export function group(list: Lead[], filter: string) {
  return list.filter(
    (l) =>
      filter === "Tất cả" ||
      l.brand === filter ||
      l.interest === filter ||
      l.segments?.includes(filter),
  );
}
export function allowed(l: Lead) {
  return (
    goodEmail(l.email) &&
    l.consent &&
    !!l.proof.trim() &&
    !l.issues.length &&
    topics.some((t) => !l.blockedTopics?.includes(t))
  );
}
export const topics = [
  "Tài liệu và catalogue",
  "Sự kiện và showroom",
  "Sản phẩm mới và ưu đãi",
] as const;
export type Topic = (typeof topics)[number];
