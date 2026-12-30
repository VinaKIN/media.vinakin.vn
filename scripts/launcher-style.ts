import { readFileSync } from "node:fs";
import { transformSync } from "esbuild";

// Mail và hai bản Marketing tự chứa CSS. Chỉ nhúng phần menu của CRM,
// tránh các biến toàn trang, hình nền và tài nguyên ngoài của thanh điều hướng.
export function launcherCss() {
  const source = readFileSync("assets/crm/navigation.css", "utf8");
  const start = source.indexOf("/* Application switcher shared");
  if (start === -1) throw Error("Thiếu kiểu hiển thị menu ứng dụng");
  return transformSync(source.slice(start), { loader: "css", minify: true }).code;
}
