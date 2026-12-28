import assert from "node:assert/strict";
import test from "node:test";
import { drain, type Consumer } from "../intake-worker/drain";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import {
  generateKeyPairSync,
  createHmac,
  randomBytes,
  privateDecrypt,
  createDecipheriv,
} from "node:crypto";
import {
  handle,
  pullSignature,
  zaloSignature,
  type QueueDatabase,
  type Bindings,
} from "../intake-worker/worker";
import { sign } from "../lib/web/signature";
const now = 1797908400;
const sample =
  '{"schema":"1","event_id":"0b7c1f5e-6c1d-4a53-9d0e-2f5a6f0c1a01","type":"consent.changed","occurred_at":"2026-12-22T03:00:00Z","data":{"submission_id":"GT-DEMO-0001","purpose":"marketing","granted":false}}';
const social =
  '{"object":"page","entry":[{"id":"1000001","time":1797908400,"changes":[{"field":"leadgen","value":{"leadgen_id":"9000001","page_id":"1000001","form_id":"7000001","created_time":1797908400}}]}]}';
const zalo =
  '{"app_id":"3000001","event_name":"user_send_text","timestamp":"1797908400000","sender":{"id":"U-DEMO-1"},"recipient":{"id":"OA-DEMO-1"},"message":{"text":"Xin chao","msg_id":"M-DEMO-1"}}';
test("Bốn vectơ chữ ký theo hợp đồng nội bộ", () => {
  assert.equal(
    sign("demo-secret-khong-dung-that", String(now), sample),
    "52ac38f7bc11fabe8a986baaef3fc89277d061600b46e9da919d46a94e47893e",
  );
  assert.equal(
    createHmac("sha256", "demo-app-secret").update(social).digest("hex"),
    "913ee281c20600df8efba2145f384d359bb4f5c0bf43c6781fa8bb344c5aa377",
  );
  assert.equal(
    zaloSignature("3000001", "demo-oa-secret", now + "000", Buffer.from(zalo)),
    "a56b1a438d2273fed810296f7b2def6ea1b02959e518a07ef8019df9446bedd4",
  );
  assert.equal(
    pullSignature(
      "demo-pull-key",
      "/pull",
      String(now),
      Buffer.from('{"limit":50}'),
    ),
    "e49491f2c92fd40346202cace5e2616c4993d835c030454884a482d474c56922",
  );
});
const secret = () => randomBytes(32).toString("hex");
const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
const cfg = {
  publicKey: keys.publicKey.export({ format: "pem", type: "spki" }).toString(),
  keyVersion: "test",
  pullKey: secret(),
  web: [
    { account: "web-a", keyId: "k1", secret: secret() },
    { account: "web-a", keyId: "k2", secret: secret() },
  ],
  meta: { secret: secret(), verify: secret(), pages: ["1000001"] },
  zalo: { secret: secret(), app: "3000001", accounts: ["OA-DEMO-1"] },
};
function context() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("intake-worker/schema.sql", "utf8"));
  const store: QueueDatabase = {
    prepare(sql) {
      const q = db.prepare(sql);
      let args: (string | number)[] = [];
      return {
        bind(...values) {
          args = values;
          return this;
        },
        async all() {
          return { results: q.all(...args) };
        },
        async run() {
          q.run(...args);
          return { success: true };
        },
      };
    },
    async batch(commands) {
      db.exec("BEGIN");
      try {
        const result = await Promise.all(commands.map((x) => x.run()));
        db.exec("COMMIT");
        return result;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
  const env: Bindings = {
    CONFIG: JSON.stringify(cfg),
    ENABLED: "yes",
    QUEUE: store,
    LIMITER: { limit: async () => ({ success: true }) },
  };
  return { db, env };
}
const post = (path: string, body: string, headers: Record<string, string>) =>
  new Request("https://trial.invalid" + path, {
    method: "POST",
    body,
    headers,
  });
function web(body = sample, key = cfg.web[0]) {
  return post("/in/web", body, {
    "x-vk-key-id": key.keyId,
    "x-vk-timestamp": String(now),
    "x-vk-signature": "v1=" + sign(key.secret, String(now), body),
  });
}
function internal(path: string, fields: object, at = now) {
  const body = JSON.stringify(fields);
  return post(path, body, {
    "x-vk-timestamp": String(at),
    "x-vk-signature":
      "v1=" + pullSignature(cfg.pullKey, path, String(at), Buffer.from(body)),
  });
}
test("34A: tắt mặc định, từ chối chữ ký sai, quá hạn, quá cỡ, quá nhanh và lỗi lưu", async () => {
  const { db, env } = context();
  assert.equal((await handle(web(), {}, now)).status, 503);
  assert.equal(
    (await handle(post("/in/tiktok", "{}", {}), env, now)).status,
    503,
  );
  assert.equal((await handle(post("/in/web", "{", {}), env, now)).status, 401);
  assert.equal((await handle(web(), env, now + 301)).status, 401);
  assert.equal((await handle(web("a".repeat(524289)), env, now)).status, 413);
  assert.equal(
    (
      await handle(
        web(),
        { ...env, LIMITER: { limit: async () => ({ success: false }) } },
        now,
      )
    ).status,
    429,
  );
  db.close();
  assert.equal((await handle(web(), env, now)).status, 500);
});
test("34A: hai khóa, một sự kiện, xung đột dữ liệu, mã hóa, thuê 5 phút và ACK", async () => {
  const { db, env } = context();
  for (const key of cfg.web)
    assert.equal((await handle(web(sample, key), env, now)).status, 200);
  assert.equal(
    (await handle(web(sample.replace("false", "true")), env, now)).status,
    409,
  );
  const pull = async (at: number) =>
    (await handle(internal("/pull", { limit: 50 }, at), env, at)).json();
  const first = await pull(now);
  assert.equal(first.items.length, 1);
  assert.ok(!JSON.stringify(first).includes("GT-DEMO"));
  const { sealed, id } = first.items[0];
  const k = JSON.parse(sealed);
  const key = privateDecrypt(
    { key: keys.privateKey, oaepHash: "sha256" },
    Buffer.from(k.key, "base64"),
  );
  const dec = createDecipheriv("aes-256-gcm", key, Buffer.from(k.iv, "base64"));
  dec.setAAD(Buffer.from(id));
  dec.setAuthTag(Buffer.from(k.tag, "base64"));
  assert.equal(
    JSON.parse(
      Buffer.concat([
        dec.update(Buffer.from(k.data, "base64")),
        dec.final(),
      ]).toString(),
    ).content.event_id,
    JSON.parse(sample).event_id,
  );
  assert.equal((await pull(now + 299)).items.length, 0);
  const second = await pull(now + 300);
  assert.equal(second.items.length, 1);
  const ack = async (lease: string) =>
    (
      await handle(
        internal("/ack", { ids: [id], lease }, now + 300),
        env,
        now + 300,
      )
    ).json();
  assert.equal((await ack(first.lease)).acknowledged, 0);
  assert.equal((await ack(second.lease)).acknowledged, 1);
  assert.equal((await pull(now + 601)).items.length, 0);
  db.close();
});
test("34A: Meta tách sự kiện theo trang, Zalo đúng OA, chặn trang ngoài phạm vi", async () => {
  const { db, env } = context();
  const meta = (payload: string) =>
    post("/in/meta", payload, {
      "x-hub-signature-256":
        "sha256=" +
        createHmac("sha256", cfg.meta.secret).update(payload).digest("hex"),
    });
  assert.equal(
    (await handle(meta(social.replaceAll("1000001", "1000002")), env, now))
      .status,
    403,
  );
  const batch = social.replace(
    '"changes":',
    '"messaging":[{"message":{"mid":"msg1"}}],"changes":',
  );
  for (let i = 0; i < 2; i++)
    assert.equal((await handle(meta(batch), env, now)).status, 200);
  assert.equal(
    (
      await handle(
        post("/in/zalo", zalo, {
          "x-zevent-signature":
            "mac=" +
            zaloSignature(
              cfg.zalo.app,
              cfg.zalo.secret,
              now + "000",
              Buffer.from(zalo),
            ),
        }),
        env,
        now,
      )
    ).status,
    200,
  );
  assert.equal(db.prepare("SELECT count(*) AS n FROM intake").get()?.n, 3);
  db.close();
});
test("34A: nhận về CRM, lỗi kho lưu không ACK, hết thuê chạy lại, chỉ xác nhận sau khi lưu", async () => {
  const { env, db } = context();
  const processor: Consumer = {
    enabled: true,
    origin: "https://trial.invalid",
    tenant: "ef394810-2275-42dc-9250-1414c6dc2470",
    keys: new Map([["test", keys.privateKey]]),
    pullKey: cfg.pullKey,
    web: new Map([["web-a", "gertio"]]),
    store: {
      async accept() {
        throw Error("storage unavailable");
      },
    },
  };
  let clock = now;
  const run = () =>
    drain(
      processor,
      (input, init) => handle(new Request(input, init), env, clock),
      () => clock * 1000,
    );
  await handle(web(), env, now);
  assert.deepEqual(await run(), { pulled: 1, acknowledged: 0, remaining: 1 });
  clock += 300;
  processor.store.accept = async (incoming) => {
    assert.equal(incoming.source, "gertio");
    assert.equal(incoming.event.type, "consent.changed");
    return "stored";
  };
  assert.deepEqual(await run(), { pulled: 1, acknowledged: 1, remaining: 0 });
  assert.equal((await run()).pulled, 0);
  db.close();
});
