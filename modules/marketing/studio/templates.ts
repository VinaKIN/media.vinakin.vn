import { z } from "zod";
export const brands = {
  CMECH: "#1660C8",
  ROMADIO: "#B94A12",
  GERTIO: "#0F7C8C",
  PONZIO: "#183B60",
  "VinaKIN DOOR": "#174795",
  CIVRO: "#5A4FC4",
  WINBOSS: "#1B7A47",
};
export const blockKinds = [
  "Ảnh mở đầu",
  "Đoạn văn",
  "Điểm nổi bật",
  "Nút bấm",
  "Bộ ảnh",
  "Lời khách",
  "Form đăng ký",
  "Chân trang",
] as const;
export const block = z.strictObject({
  kind: z.enum(blockKinds),
  text: z.string().max(12000),
  url: z.string().max(2048),
  align: z.enum(["left", "center", "right"]),
  size: z.int().min(12).max(56),
});
export type Block = z.infer<typeof block>;
export const documentSchema = z.strictObject({
  type: z.enum(["email", "landing"]),
  title: z.string().max(160),
  brand: z.enum([
    "CMECH",
    "ROMADIO",
    "GERTIO",
    "CIVRO",
    "WINBOSS",
    "PONZIO",
    "VinaKIN DOOR",
  ]),
  layout: z.int().min(0).max(11),
  slug: z.string().max(80),
  description: z.string().max(200),
  deadline: z.string().max(20),
  blocks: z.array(block).max(60),
});
export type Doc = z.infer<typeof documentSchema>;
export type Template = {
  type: Doc["type"];
  title: string;
  category: string;
  layout: number;
};
const catalogue = [
  [
    "Biệt thự hoàng hôn",
    "Ra mắt sản phẩm",
    "Ra mắt hệ cửa",
    "Ra mắt",
    "Đón nắng vào từng không gian",
  ],
  [
    "Bản vẽ kỹ thuật",
    "Ra mắt sản phẩm",
    "Phiếu ưu đãi đại lý",
    "Khuyến mãi",
    "Khám phá bộ giải pháp cho đối tác",
  ],
  [
    "Khảo sát tận nhà",
    "Thu lead",
    "Nhắc lịch khảo sát",
    "Giao dịch",
    "Cùng chuẩn bị cho buổi khảo sát",
  ],
  [
    "Đếm ngược Tết",
    "Khuyến mãi",
    "Thiệp chúc Tết",
    "Dịp lễ",
    "Khai xuân trong ngôi nhà mới",
  ],
  [
    "Tuyển đại lý",
    "Đại lý",
    "Bản tin tháng",
    "Bản tin",
    "Đồng hành cùng hệ thống đại lý",
  ],
  [
    "So sánh hệ cửa",
    "Tư vấn",
    "Câu chuyện khách",
    "Thương hiệu",
    "Chọn hệ cửa theo nhu cầu",
  ],
  [
    "Tạp chí công trình",
    "Thương hiệu",
    "Hướng dẫn 4 bước",
    "Kiến thức",
    "Từ bản phác thảo đến ngày bàn giao",
  ],
  [
    "Tải catalogue",
    "Thu lead",
    "Báo giá sẵn sàng",
    "Giao dịch",
    "Tài liệu cho công trình của bạn",
  ],
  [
    "Poster triển lãm",
    "Sự kiện",
    "Thư mời triển lãm",
    "Sự kiện",
    "Hẹn nhau tại triển lãm kiến trúc",
  ],
  [
    "Mặt dựng cao tầng",
    "Dự án",
    "Chăm sóc sau lắp đặt",
    "Chăm sóc",
    "Giữ vẻ đẹp bền lâu",
  ],
  [
    "Trước và sau",
    "Thương hiệu",
    "Thư tay ngắn",
    "Nuôi dưỡng",
    "Thay khung cửa, đổi góc nhìn",
  ],
  [
    "Dành cho kiến trúc sư",
    "Dự án",
    "Khảo sát hài lòng",
    "Chăm sóc",
    "Chia sẻ trải nghiệm của bạn",
  ],
];
export const templates: Template[] = catalogue.flatMap(
  ([a, b, c, d], layout): Template[] => [
    { type: "landing", title: a, category: b, layout },
    { type: "email", title: c, category: d, layout },
  ],
);
export function makeBlock(i: number, text?: string): Block {
  return {
    kind: blockKinds[i],
    text:
      text ??
      [
        "Không gian mở",
        "Kính gửi {ten} tại {khu_vuc}, {phu_trach} sẵn sàng tư vấn giải pháp phù hợp.",
        "Thiết kế · Vật liệu · Lắp đặt",
        "Đăng ký tư vấn",
        "Bộ sưu tập",
        "Nhập trích dẫn đã được đồng ý",
        "Nhận thông tin",
        "VinaKIN Group · Quản lý nhận tin",
      ][i],
    url: "",
    size: i === 0 ? 30 : 16,
    align: i === 1 ? "left" : "center",
  };
}
export function createDoc(t: Template, brand: Doc["brand"]): Doc {
  const patterns = [
    [0, 1, 2, 3],
    [0, 2, 1, 3],
    [0, 1, 3],
    [0, 1, 2, 3],
    [0, 4, 1, 3],
    [0, 2, 5, 3],
    [0, 4, 2, 1, 3],
    [0, 1, 2, 3],
    [0, 2, 3, 1],
    [0, 4, 1, 3],
    [0, 1, 3],
    [0, 1, 5, 3],
  ];
  const blocks = patterns[t.layout].map((i) =>
    makeBlock(i, i === 0 ? catalogue[t.layout][4] : undefined),
  );
  if (t.type === "landing") blocks.push(makeBlock(6));
  blocks.push(makeBlock(7));
  return {
    title: t.title,
    type: t.type,
    brand,
    layout: t.layout,
    slug: brand.toLowerCase() + "-" + (t.layout + 1),
    description: catalogue[t.layout][4],
    deadline: "",
    blocks,
  };
}
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export function safeUrl(s: string) {
  if (!/^https:\/\/[^\s]+$/i.test(s)) return "";
  try {
    const url = new URL(s);
    return url.hostname && !url.username && !url.password ? escape(s) : "";
  } catch {
    return "";
  }
}
export function renderDoc(
  input: Doc,
  values = { ten: "", khu_vuc: "", phu_trach: "" },
) {
  const d = documentSchema.parse(input),
    color = brands[d.brand],
    lines: string[] = [d.brand];
  const rows = d.blocks
    .map((b) => {
      const txt = b.text
        .replaceAll("{ten}", () => values.ten || "Quý khách")
        .replaceAll(
          "{khu_vuc}",
          () => values.khu_vuc || "khu vực của quý khách",
        )
        .replaceAll("{phu_trach}", () => values.phu_trach || "đội ngũ VinaKIN");
      const href = safeUrl(b.url);
      lines.push(txt + (href ? " " + b.url : ""));
      const hero = b.kind === "Ảnh mở đầu",
        button = b.kind === "Nút bấm",
        form = b.kind === "Form đăng ký";
      if (form && d.type === "email")
        throw Error("Email cần dùng liên kết đến biểu mẫu.");
      const body = escape(txt).replaceAll("\n", "<br>");
      return (
        '<tr><td style="padding:20px;text-align:' +
        b.align +
        ";font: " +
        b.size +
        "px/1.5 Arial;color:" +
        (hero ? "white;background:" + color : "#0F2747") +
        '">' +
        (href && (hero || b.kind === "Bộ ảnh")
          ? '<img alt="" width="540" style="width:100%;height:auto" src="' +
            href +
            '"><br>'
          : "") +
        (button && href
          ? '<a style="display:inline-block;background:' +
            color +
            ';padding:12px 20px;color:white" href="' +
            href +
            '">' +
            body +
            "</a>"
          : form
            ? "<button disabled>" + body + "</button>"
            : body) +
        "</td></tr>"
      );
    })
    .join("");
  const html =
    '<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    escape(d.title) +
    '</title><meta name="description" content="' +
    escape(d.description) +
    '"><body><table role="presentation" width="' +
    (d.type === "email" ? "600" : "100%") +
    '" style="width:100%;max-width:' +
    (d.type === "email" ? 600 : 1100) +
    'px;margin:auto"><tr><td style="padding:18px;color:' +
    color +
    '"><b>' +
    d.brand +
    "</b></td></tr>" +
    rows +
    "</table></body></html>";
  if (d.type === "email" && new TextEncoder().encode(html).length >= 100000)
    throw Error("Email phải nhỏ hơn 100 KB.");
  return { html, text: lines.join("\n\n") };
}
