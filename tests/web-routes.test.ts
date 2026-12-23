import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as intakeRoute from "../app/api/intake/web/route";
import * as webRoute from "../app/api/web/route";
import Catalog from "../components/crm/Catalog";
import { LiveWeb } from "../components/crm/web/Live";
import { sign } from "../lib/web/signature";

const secret = "gia-tri-gia-khong-dung-that-0000000000000";
const full = {
  CRM_INTAKE: "enabled",
  CRM_INTAKE_KEYS: JSON.stringify([
    {
      id: "k1",
      secret,
      source: "gertio",
      tenant: "00000000-0000-4000-8000-000000000001",
      hosts: ["gertio.com"],
    },
  ]),
  // Cổng 1 không có dịch vụ nào: cấu hình đủ mà dịch vụ chết cũng phải là 503.
  CRM_INTAKE_DATABASE_URL: "postgres://nobody@127.0.0.1:1/none",
  CRM_REDIS_URL: "redis://127.0.0.1:1",
};
function signed() {
  const body = JSON.stringify({
    schema: "1",
    event_id: "0b7c1f5e-6c1d-4a53-9d0e-2f5a6f0c1a01",
    type: "consent.changed",
    occurred_at: new Date().toISOString(),
    data: { submission_id: "GT-1", purpose: "contact", granted: false },
  });
  const at = String(Math.floor(Date.now() / 1000));
  return new Request("https://crm.example.test/api/intake/web", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-vk-key-id": "k1",
      "x-vk-timestamp": at,
      "x-vk-signature": "v1=" + sign(secret, at, body),
    },
    body,
  });
}
async function withEnv<T>(env: Record<string, string | undefined>, run: () => Promise<T>) {
  const old = Object.keys(full).map((k) => [k, process.env[k]] as const);
  const apply = (entries: Iterable<readonly [string, string | undefined]>) => {
    for (const [k, v] of entries)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  };
  try {
    apply(Object.keys(full).map((k) => [k, env[k]] as const));
    return await run();
  } finally {
    apply(old);
  }
}

test("W6 đầu nhận mặc định tắt; thiếu bất kỳ cấu hình nào đều trả 503", async (t) => {
  const lines: string[] = [];
  t.mock.method(console, "warn", (...a: unknown[]) => lines.push(a.join(" ")));
  const post = (env: Record<string, string | undefined>) =>
    withEnv(env, async () => {
      const r = await intakeRoute.POST(signed());
      return [r.status, (await r.json()).code];
    });
  assert.deepEqual(await post({}), [503, "not_configured"]);
  for (const key of Object.keys(full))
    assert.deepEqual(await post({ ...full, [key]: undefined }), [503, "not_configured"], key);
  assert.deepEqual(await post({ ...full, CRM_INTAKE: "true" }), [503, "not_configured"]);
  assert.deepEqual(await post({ ...full, CRM_INTAKE_KEYS: "[]" }), [503, "not_configured"]);
  assert.deepEqual(await post({ ...full, CRM_INTAKE_KEYS: "{" }), [503, "not_configured"]);
  assert.deepEqual(await post(full), [503, "unavailable"]);
  assert.ok(!lines.join().includes(secret));
});

test("hai route mới: chỉ đúng phương thức, không CORS, không phiên thì từ chối", async () => {
  assert.deepEqual(Object.keys(intakeRoute), ["POST"]);
  assert.deepEqual(Object.keys(webRoute).sort(), ["GET", "POST"]);
  const read = await webRoute.GET(new Request("https://crm.example.test/api/web?view=leads"));
  assert.equal(read.status, 401);
  assert.equal(read.headers.get("access-control-allow-origin"), null);
  const write = await webRoute.POST(
    new Request("https://crm.example.test/api/web", { method: "POST", body: "{}" }),
  );
  assert.equal(write.status, 401);
});

test("màn live chỉ hiện khi trang truyền vào, không có dữ liệu mẫu, bản công khai không chứa", () => {
  const page = { slug: "crm-customers", path: "/crm/customers", live: true } as const;
  const on = renderToStaticMarkup(createElement(Catalog, { ...page, customers: createElement(LiveWeb) })),
    off = renderToStaticMarkup(createElement(Catalog, page));
  assert.match(on, /Đang tải…/);
  assert.match(on, /href="\/crm\/customers"/);
  assert.doesNotMatch(on, /Phân hệ chưa kết nối|Dữ liệu giả định|KH-0|Vai trò/);
  assert.match(off, /Phân hệ chưa kết nối/);
  for (const file of ["business.html", "chat.html", "index.html"])
    assert.doesNotMatch(readFileSync(file, "utf8"), /\/api\/web["'`?]|\/api\/intake|CRM_INTAKE/, file);
});
