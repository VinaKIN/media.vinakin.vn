import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildRequest } from "../docs/samples/send.mjs";
import { eventSchema } from "../lib/web/contract";
import { receive } from "../lib/web/intake";

const examples = [
  ...readFileSync("docs/WEB_INTAKE_API.md", "utf8").matchAll(/```json\r?\n([\s\S]*?)\r?\n```/g),
].map((m) => m[1]);

test("ví dụ trong tài liệu đúng hợp đồng", () => {
  assert.equal(examples.length, 4);
  for (const body of examples)
    assert.equal(eventSchema.safeParse(JSON.parse(body)).success, true, body.slice(0, 120));
});

test("mã mẫu Node được đầu nhận chấp nhận", async () => {
  const secret = "GIA-TRI-GIA-khong-dung-that-0000000000";
  const now = Date.parse("2026-12-22T03:00:00Z");
  const res = await receive(
    buildRequest("https://crm.example.test/api/intake/web", { keyId: "r", secret }, examples[2], now),
    {
      keys: [
        {
          id: "r",
          secret,
          source: "romadio",
          tenant: "00000000-0000-4000-8000-000000000001",
          hosts: ["romadio.com"],
        },
      ],
      store: { accept: async () => "stored" },
      allow: async () => true,
      now: () => new Date(now),
    },
  );
  assert.equal(res.status, 202);
});
