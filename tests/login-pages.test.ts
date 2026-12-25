// Lớp bảo vệ trang khi có đăng nhập thật, và bản công khai không đổi khi chưa bật.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { type TestContext } from "node:test";
import { NextRequest } from "next/server";
import { GET as legacy } from "../app/[...legacy]/route";
import { config, proxy } from "../proxy";

function live(t: TestContext) {
  const names = ["CRM_WEB_LOGIN", "CRM_GROUP_MODE"] as const;
  const old = names.map((n) => process.env[n]);
  process.env.CRM_WEB_LOGIN = "enabled";
  process.env.CRM_GROUP_MODE = "authenticated";
  t.after(() => names.forEach((n, i) => (old[i] === undefined ? delete process.env[n] : (process.env[n] = old[i]))));
}
const page = () => proxy(new NextRequest("https://crm.example.test/crm/workspace"));

test("chưa bật đăng nhập thì trang chạy như cũ", async () => {
  assert.equal(page().headers.get("Content-Security-Policy"), null);
  const r = await legacy(new Request("https://crm.example.test/index.html"), { params: Promise.resolve({ legacy: ["index.html"] }) });
  assert.equal(r.status, 200);
  await r.body?.cancel();
});
test("đã bật: chỉ chạy mã của mình, không bị nhúng, mỗi lần tải một mã nonce", (t) => {
  live(t);
  const [a, b] = [page(), page()];
  const policy = a.headers.get("Content-Security-Policy")!;
  const nonce = /script-src 'self' 'nonce-([\w=+/-]+)' 'strict-dynamic';/.exec(policy)?.[1];
  assert.ok(nonce);
  assert.notEqual(policy, b.headers.get("Content-Security-Policy"));
  assert.ok(!/script-src[^;]*unsafe/.test(policy));
  for (const part of ["object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "connect-src 'self'"]) assert.ok(policy.includes(part), part);
  // no-referrer làm trình duyệt gửi Origin: null, biểu mẫu đăng nhập sẽ bị từ chối.
  assert.notEqual(a.headers.get("Referrer-Policy"), "no-referrer");
  assert.match(a.headers.get("Cache-Control")!, /no-store/);
  assert.deepEqual(config.matcher, ["/crm/:path*", "/hr/:path*", "/dang-nhap", "/tai-khoan/:path*"]);
});
test("đã bật: trang Marketing mô phỏng không còn ở cùng địa chỉ", async (t) => {
  live(t);
  const r = await legacy(new Request("https://crm.example.test/index.html"), { params: Promise.resolve({ legacy: ["index.html"] }) });
  assert.equal(r.status, 404);
});
test("mọi trang CRM và Chat thật đều kiểm phiên; bản công khai không gọi phần đăng nhập", () => {
  for (const file of ["app/crm/[...path]/page.tsx", "app/crm/chat/page.tsx", "app/tai-khoan/page.tsx", "app/tai-khoan/nguoi-dung/page.tsx", "app/tai-khoan/duyet/page.tsx"])
    assert.match(readFileSync(file, "utf8"), /await visitor\(/, file);
  // Nhân sự chưa mở cho phiên thật. Khi mở thì phải kiểm phiên như các trang khác.
  assert.match(readFileSync("app/hr/[[...section]]/page.tsx", "utf8"), /=== "authenticated"\)\s+return[^;]+chưa được mở|await visitor\(/);
  // Để tĩnh thì trang đóng cứng theo công tắc lúc build.
  for (const file of ["app/dang-nhap/page.tsx", "app/tai-khoan/page.tsx", "app/tai-khoan/nguoi-dung/page.tsx", "app/tai-khoan/duyet/page.tsx"])
    assert.match(readFileSync(file, "utf8"), /export const dynamic = "force-dynamic"/, file);
  for (const file of ["business.html", "chat.html", "hr.html", "index.html"])
    assert.ok(!/api\/auth|dang-nhap|tai-khoan\/(nguoi-dung|duyet)/.test(readFileSync(file, "utf8")), file);
});
