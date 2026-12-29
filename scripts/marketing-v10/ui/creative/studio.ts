import { categories, brands, preview } from "./logic";

export const surfaces = ["Landing page", "Form", "Banner", "CTA"] as const;
export type Surface = (typeof surfaces)[number] | "Email";
export const kinds = {
  logo: "Logo",
  hero: "Ảnh bìa",
  heading: "Tiêu đề",
  text: "Văn bản",
  button: "Nút bấm",
  picture: "Hình ảnh",
  divider: "Đường kẻ",
  form: "Biểu mẫu",
};
export type Kind = keyof typeof kinds;
export type Block = {
  kind: Kind;
  text: string;
  url: string;
  image?: string;
  size: number;
  font: string;
  color: string;
  bg: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  align: "left" | "center" | "right";
  spacing: [number, number, number, number];
  radius: number;
  columns: boolean;
};
export type Art = {
  surface: Surface;
  blocks: Block[];
  name: string;
  interest: string;
  brand: string;
  thank: string;
  requirePhone: boolean;
  requireMail: boolean;
};
export function block(kind: Kind): Block {
  const text = {
    logo: "VinaKIN",
    hero: "Không gian mở\nTầm nhìn mới",
    heading: "Khám phá bộ sưu tập",
    text: "Đón ánh sáng tự nhiên cùng hệ cửa nhôm kính dành cho không gian hiện đại.",
    picture: "Vật liệu kiến trúc",
    button: "Khám phá ngay",
    form: "Đăng ký tư vấn",
    divider: "",
  }[kind];
  return {
    kind,
    text,
    url: kind === "button" ? "https://example.test/showroom" : "",
    size:
      kind === "hero"
        ? 32
        : kind === "heading"
          ? 24
          : kind === "logo"
            ? 21
            : 15,
    font: "Arial",
    color: ["button", "hero"].includes(kind) ? "#ffffff" : "#112d51",
    bg: kind === "button" ? "#125bca" : kind === "hero" ? "#0e3158" : "#ffffff",
    bold: kind !== "text",
    italic: false,
    underline: false,
    align: kind === "hero" ? "left" : "center",
    spacing: [14, 24, 14, 24],
    radius: 8,
    columns: false,
  };
}
export function design(surface: Surface): Art {
  const arrangement: Record<Surface, Kind[]> = {
    Email: ["logo", "heading", "text", "button"],
    "Landing page": ["logo", "hero", "heading", "text", "form"],
    Banner: ["hero", "button"],
    Form: ["heading", "text", "form"],
    CTA: ["button"],
  };
  const blocks = arrangement[surface].map(block);
  return {
    surface,
    blocks,
    name: surface + " · Showroom",
    interest: categories[0],
    brand: brands[0],
    thank: "Cảm ơn bạn đã đăng ký tư vấn.",
    requirePhone: false,
    requireMail: false,
  };
}
export function safeUrl(value: string) {
  try {
    const u = new URL(value);
    return (
      value === value.trim() &&
      /^https:\/\//i.test(value) &&
      !/\s/.test(value) &&
      !!u.hostname &&
      !u.username &&
      !u.password
    );
  } catch {
    return false;
  }
}
export function designError(a: Art) {
  if (!a.name.trim()) return "Cần tên bản thiết kế.";
  if (!a.blocks.length) return "Thêm ít nhất một khối.";
  const formCount = a.blocks.filter((b) => b.kind === "form").length;
  if (
    formCount !== Number(a.surface === "Landing page" || a.surface === "Form")
  )
    return "Trang đích và Form cần đúng một biểu mẫu.";
  if (formCount && !a.thank.trim()) return "Cần lời cảm ơn.";
  if (
    ["Banner", "CTA"].includes(a.surface) &&
    !a.blocks.some((b) => b.kind === "button")
  )
    return "Bổ sung nút hành động.";
  if (a.surface === "Email" && !a.blocks.some((b) => b.kind === "text"))
    return "Bổ sung khối văn bản cho thư.";
  for (const [i, b] of a.blocks.entries()) {
    const prefix = "Khối " + (i + 1) + " · ";
    if (b.kind === "picture" && !b.image) return prefix + "Chọn tệp ảnh.";
    if (b.kind !== "divider" && !b.text.trim())
      return prefix + "Điền nội dung.";
    if (/[{}]/.test(preview(b.text))) return prefix + "Biến chưa được hỗ trợ.";
    if (b.kind === "button" && !safeUrl(b.url))
      return prefix + "Cần liên kết HTTPS hợp lệ.";
  }
  return "";
}
export function moveBlock(a: Art, from: number, to: number) {
  const blocks = [...a.blocks];
  if (!blocks[from] || !blocks[to]) return a;
  blocks.splice(to, 0, ...blocks.splice(from, 1));
  return { ...a, blocks };
}
