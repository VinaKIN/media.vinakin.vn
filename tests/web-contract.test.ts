import assert from "node:assert/strict";
import test from "node:test";
import { eventSchema, normalizePhone } from "../lib/web/contract";
import { receive, type Incoming, type IntakeStore } from "../lib/web/intake";
import { intakeKeys, sign, verifySignature, type IntakeKey } from "../lib/web/signature";

const vector =
  '{"schema":"1","event_id":"0b7c1f5e-6c1d-4a53-9d0e-2f5a6f0c1a01","type":"consent.changed","occurred_at":"2026-12-22T03:00:00Z","data":{"submission_id":"GT-DEMO-0001","purpose":"marketing","granted":false}}';
const secret = "demo-secret-khong-dung-that";
const hex = "52ac38f7bc11fabe8a986baaef3fc89277d061600b46e9da919d46a94e47893e";
const ts = 1797908400;

test("W1 vectơ chữ ký, sửa 1 byte, sai khóa, quá hạn", () => {
  const body = Buffer.from(vector);
  assert.equal(body.length, 204);
  assert.equal(sign(secret, String(ts), body), hex);
  const ok = (s: string, b: Buffer, now = ts) => verifySignature(s, String(ts), b, "v1=" + hex, now);
  assert.equal(ok(secret, body), true);
  assert.equal(ok(secret, body, ts + 300), true);
  assert.equal(ok(secret, body, ts + 301), false);
  assert.equal(ok(secret, body, ts - 301), false);
  assert.equal(ok("khac", body), false);
  const changed = Buffer.from(body);
  changed[10] ^= 1;
  assert.equal(ok(secret, changed), false);
});

const tenant = "00000000-0000-4000-8000-000000000001";
const long = (name: string) => (name + "-demo-secret-khong-dung-that-000000").slice(0, 40);
const keys: IntakeKey[] = [
  { id: "g1", secret: long("g1"), source: "gertio", tenant, hosts: ["gertio.com"] },
  { id: "g2", secret: long("g2"), source: "gertio", tenant, hosts: ["gertio.com"] },
  { id: "r1", secret: long("r1"), source: "romadio", tenant, hosts: ["romadio.com"] },
];

function memory() {
  const seen = new Map<string, Incoming>();
  const store: IntakeStore = {
    async accept(i) {
      const k = i.source + ":" + i.event.event_id;
      const old = seen.get(k);
      if (old) return old.contentHash === i.contentHash ? "duplicate" : "conflict";
      seen.set(k, i);
      return "stored";
    },
  };
  return { seen, store };
}

const now = () => new Date(ts * 1000);
function request(body: string, key = keys[0], headers: Record<string, string> = {}) {
  return new Request("https://crm.example.test/api/intake/web", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-vk-key-id": key.id,
      "x-vk-timestamp": String(ts),
      "x-vk-signature": "v1=" + sign(key.secret, String(ts), body),
      ...headers,
    },
    body,
  });
}
const send = async (
  body: string,
  store = memory().store,
  key = keys[0],
  headers: Record<string, string> = {},
) =>
  (await receive(request(body, key, headers), { keys, store, allow: async () => true, now })).status;

const dossier = (over: Record<string, unknown> = {}) => ({
  schema: "1",
  event_id: "0b7c1f5e-6c1d-4a53-9d0e-2f5a6f0c1a02",
  type: "dossier.upserted",
  occurred_at: "2026-12-22T10:00:00+07:00",
  data: {
    dossier_code: "HS-1",
    dealer_ref: "D1",
    stage: "quoting",
    est_value_vnd: null,
    updated_at: "2026-12-22T10:00:00+07:00",
    revision: 1,
    dossier_url: "https://romadio.com/khu-vuc-dai-ly/?hs=1",
    ...over,
  },
});

test("W1 hai khóa cùng hoạt động khi đổi khóa", async () => {
  assert.equal(await send(vector, memory().store, keys[0]), 202);
  assert.equal(await send(vector, memory().store, keys[1]), 202);
});

test("W2 gửi lại trả 200, khác nội dung trả 409", async () => {
  const m = memory();
  const all = await Promise.all(Array.from({ length: 10 }, () => send(vector, m.store)));
  assert.deepEqual(all.sort(), [...Array(9).fill(200), 202]);
  assert.equal(m.seen.size, 1);
  assert.equal(await send(vector.replace("false", "true"), m.store), 409);
});

test("W3 kho lỗi: không trả 202, gửi lại vẫn nhận", async () => {
  const m = memory();
  const broken: IntakeStore = {
    accept: async () => {
      throw Error("0900 000 001");
    },
  };
  assert.equal(await send(vector, broken), 503);
  assert.equal(await send(vector, m.store), 202);
});

test("W7 nguồn lấy từ khóa; tên miền và trường lạ bị từ chối", async () => {
  const m = memory();
  assert.equal(await send(JSON.stringify(dossier()), m.store, keys[2]), 202);
  assert.equal([...m.seen.values()][0].source, "romadio");
  // Khóa Gertio không nhận liên kết Romadio.
  assert.equal(await send(JSON.stringify(dossier()), memory().store, keys[0]), 400);
  for (const extra of [{ owner_phone: "0900000001" }, { owner_name: "Giả định" }])
    assert.equal(await send(JSON.stringify(dossier(extra)), memory().store, keys[2]), 400);
  assert.equal(
    await send(JSON.stringify({ ...dossier(), source: "gertio" }), memory().store, keys[2]),
    400,
  );
  assert.equal(
    await send(JSON.stringify({ ...dossier(), tenant }), memory().store, keys[2]),
    400,
  );
  assert.equal(await send(JSON.stringify(dossier({ stage: "la" })), memory().store, keys[2]), 202);
});

test("đầu nhận: 503, 401, 400, 413, 429 và lỗi không lộ dữ liệu", async () => {
  const deps = { keys, store: memory().store, allow: async () => false, now };
  assert.equal((await receive(request(vector), { ...deps, keys: null })).status, 503);
  assert.equal((await receive(request(vector), deps)).status, 429);
  assert.equal(await send(vector, undefined, keys[0], { "x-vk-signature": "v1=" + "0".repeat(64) }), 401);
  assert.equal(await send(vector, undefined, keys[0], { "content-type": "text/plain" }), 400);
  assert.equal(await send(vector, undefined, keys[0], { origin: "https://gertio.com" }), 401);
  assert.equal(await send("x".repeat(33 * 1024)), 413);
  const res = await receive(request('{"name":"Nguyễn Giả Định"}'), {
    ...deps,
    allow: async () => true,
  });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { code: "invalid_event" });
});

test("cấu hình khóa: thiếu bất kỳ phần nào là tắt", () => {
  const json = JSON.stringify(keys);
  assert.equal(intakeKeys({ CRM_INTAKE_KEYS: json }), null);
  assert.equal(intakeKeys({ CRM_INTAKE: "enabled" }), null);
  assert.equal(intakeKeys({ CRM_INTAKE: "enabled", CRM_INTAKE_KEYS: "[]" }), null);
  assert.equal(intakeKeys({ CRM_INTAKE: "enabled", CRM_INTAKE_KEYS: json })?.length, 3);
});

test("hợp đồng khách tiềm năng", () => {
  const event = (over: Record<string, unknown>) => ({
    schema: "1",
    event_id: "0b7c1f5e-6c1d-4a53-9d0e-2f5a6f0c1a03",
    type: "lead.submitted",
    occurred_at: "2026-12-22T03:00:00Z",
    data: {
      submission_id: "GT-DEMO-0002",
      form: "footer",
      name: "Khách Giả Định",
      phone: "+84 900 000 002",
      page: "https://gertio.com/lien-he?phone=0900000002#x",
      consent: {
        purpose: "contact",
        granted: true,
        at: "2026-12-22T03:00:00Z",
        policy_version: "1",
        notice_id: "n1",
      },
      ...over,
    },
  });
  const ok = eventSchema.parse(event({}));
  assert.equal(ok.type === "lead.submitted" && ok.data.page, "https://gertio.com/lien-he");
  assert.equal(eventSchema.safeParse(event({ form: "showroom" })).success, false);
  assert.equal(eventSchema.safeParse(event({ budget: 1 })).success, false);
  assert.equal(
    eventSchema.safeParse(
      event({ consent: { ...event({}).data.consent, purpose: "marketing" } }),
    ).success,
    false,
  );
  assert.equal(normalizePhone("+84 900.000.002"), "0900000002");
  assert.equal(normalizePhone("0900 000 002"), "0900000002");
});

test("chữ mà cơ sở dữ liệu không lưu được thì làm sạch trước khi ghi, không trả lỗi mãi", async () => {
  const m = memory();
  const body = JSON.stringify({
    schema: "1",
    event_id: "0b7c1f5e-6c1d-4a53-9d0e-2f5a6f0c1a03",
    type: "lead.submitted",
    occurred_at: "2026-12-22T03:00:00Z",
    data: {
      submission_id: "GT-DEMO-0002",
      form: "contact",
      name: "Khách\u0000 Giả Định 😀",
      phone: "+84 (0) 900 000 001",
      message: "Cửa đẹp \ud83d",
      consent: { purpose: "contact", granted: true, at: "2026-12-22T03:00:00Z", policy_version: "2026-01", notice_id: "n1" },
    },
  });
  assert.equal(await send(body, m.store), 202);
  const { data } = [...m.seen.values()][0].event;
  assert.ok("name" in data && "message" in data);
  assert.deepEqual([data.name, data.message], ["Khách Giả Định 😀", "Cửa đẹp \uFFFD"]);
  // Năm ngoài khoảng cơ sở dữ liệu nhận được thì từ chối, web không gửi lại vô ích.
  const odd = body.replace('"occurred_at":"2026', '"occurred_at":"0000');
  assert.equal(await send(odd, memory().store), 400);
});

test("số điện thoại viết thừa số 0 sau mã nước vẫn khớp với số trong nước", () => {
  for (const p of ["+84 (0) 900 000 001", "+840900000001", "0084 0900 000 001", "+84 900 000 001", "0900.000.001"])
    assert.equal(normalizePhone(p), "0900000001", p);
});

test("cấu hình máy chủ sai: trả 503, không lộ địa chỉ kết nối", async (t) => {
  const { handleIntake } = await import("../lib/web/server");
  const lines: string[] = [];
  for (const level of ["log", "warn", "error"] as const)
    t.mock.method(console, level, (...args: unknown[]) => void lines.push(args.map(String).join(" ")));
  const names = ["CRM_INTAKE", "CRM_INTAKE_KEYS", "CRM_INTAKE_DATABASE_URL", "CRM_REDIS_URL"] as const;
  const before = names.map((n) => process.env[n]);
  t.after(() => names.forEach((n, i) => (before[i] === undefined ? delete process.env[n] : (process.env[n] = before[i]))));
  Object.assign(process.env, {
    CRM_INTAKE: "enabled",
    CRM_INTAKE_KEYS: JSON.stringify([keys[0]]),
    CRM_INTAKE_DATABASE_URL: "postgres://127.0.0.1:1/x",
    CRM_REDIS_URL: "bi-mat-gia@127.0.0.1:6379",
  });
  const reply = await handleIntake(request(vector));
  assert.equal(reply.status, 503);
  assert.ok(!(lines.join("\n") + (await reply.text())).includes("bi-mat-gia"));
});
