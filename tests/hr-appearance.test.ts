import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (file: string) => readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const hr = read("hr.html");

test("Hai bản tĩnh Nhân sự và Kinh doanh dùng chung giao diện và tùy chọn hiển thị", () => {
  const business = read("business.html");
  for (const html of [business, hr]) {
    assert.ok(html.includes('href="assets/crm/navigation.css"'));
    for (const key of ["vk-cc-theme", "vk.crm.mini"]) assert.ok(html.includes(key), key);
    for (const file of ["app/style.css", "app/group.css", "app/light.css", "app/phone.css"]) {
      const css = read(file).replace('@import "../assets/crm/navigation.css";', "").replaceAll('url("/', 'url("');
      assert.ok(html.includes(css.trim()), file);
    }
  }
});

test("Nhân sự lưu sẵn phông, logo và cả hai chế độ chuyển động khi dùng ngoại tuyến", () => {
  const worker = read("hr-sw.js");
  const css = hr.split("<style>")[1].split("</style>")[0];
  const assets = new Set(
    Array.from(css.matchAll(/url\("((?:assets\/(?:logo|mascot2)|fonts)\/[^"]+)"\)/g), (m) => m[1]),
  );
  assert.ok([...assets].some((path) => path.endsWith(".gif")));
  assert.ok([...assets].some((path) => path.endsWith(".webp")));
  for (const file of ["assets/crm/navigation.css", ...assets]) {
    assert.ok(existsSync(file), file);
    assert.ok(worker.includes(JSON.stringify(file)), file);
  }
});
