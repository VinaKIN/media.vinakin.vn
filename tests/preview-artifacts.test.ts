import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { permissionURL } from "../modules/settings/preview/ReleaseInfo";

const pages = ["settings.html", "v5/permissions.html"];

test("Đóng gói đủ tên miền và các trang quản trị dùng để kiểm tra CRM", () => {
  const files = ["CNAME", ...pages];
  // Check the allowlist on the host, and the actual files both on the host
  // and inside the build stage where Docker omits the packaging files.
  if (existsSync("Dockerfile")) {
    const rules = readFileSync(".dockerignore", "utf8").split(/\r?\n/);
    for (const file of files) {
      assert.ok(rules.includes("!" + file), "Thiếu trong .dockerignore · " + file);
    }
  }
  for (const file of files) assert.ok(existsSync(file), "Thiếu tệp · " + file);
  assert.equal(new URL(permissionURL).hostname, readFileSync("CNAME", "utf8").trim());
});

test("Trang xuất có đúng một mã phiên bản, ngày hợp lệ và liên kết V5 đúng đích", () => {
  const ids = new Set<string>();
  for (const file of pages) {
    const html = readFileSync(file, "utf8");
    assert.equal(html.match(/<meta name="vk-release"/g)?.length, 1, file);
    const tag = html.match(/<meta name="vk-release" content="([a-f0-9]{12})\|(\d{4}-\d{2}-\d{2})">/);
    assert.ok(tag, file);
    assert.equal(new Date(tag[2]).toISOString().slice(0, 10), tag[2], file);
    ids.add(tag[1]);
    if (file === "v5/permissions.html") assert.ok(html.includes(permissionURL));
  }
  assert.equal(ids.size, pages.length, "Mã của CRM mẫu và V5 phải phân biệt được");
});
