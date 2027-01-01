import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { permissionURL, previewEnvironment } from "../modules/settings/preview/ReleaseInfo";
import { releaseTag } from "../scripts/preview-release";

test("Q146 · nút sao chép và QR mở đúng trợ giúp CRM V5", () => {
  const help = readFileSync("modules/settings/preview/SystemPanels.tsx", "utf8");
  assert.ok(!help.includes("media.vinakin.vn/v5/"));
  assert.match(help, /qr\(url\)/);
  assert.match(help, /writeText\(url\)/);
  assert.equal(readFileSync("CNAME","utf8").trim(), "crm.vinakin.vn");
  assert.equal(permissionURL, "https://crm.vinakin.vn/v5/permissions.html#3.10");
});
test("Bản CRM phân biệt đúng máy, web mẫu và nơi phát triển", () => {
  assert.equal(previewEnvironment("file:", ""), "CRM mẫu trên máy");
  assert.equal(previewEnvironment("https:", "crm.vinakin.vn"), "CRM mẫu");
  assert.match(previewEnvironment("http:", "localhost:3000"), /Phát triển/);
  assert.match(previewEnvironment("https:", "media.vinakin.vn"), /Phát triển/);
});
test("Mã bản dựng ổn định khi chạy lại và đổi ngày theo giờ Việt Nam khi nội dung thay đổi", () => {
  const start = new Date("2027-01-01T17:30:00Z");
  const later = new Date("2027-01-08T17:30:00Z");
  const original = releaseTag([["a","x\r\ny"]], undefined, start);
  assert.match(original, /[0-9a-f]{12}\|2027-01-02/);
  assert.equal(releaseTag([["a",original + "x\ny"]],original,later), original);
  const next = releaseTag([["a","b"]],original,later);
  assert.notEqual(next.split("|")[0], original.split("|")[0]);
  assert.match(next, /2027-01-09/);
});
