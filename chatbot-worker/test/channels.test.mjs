// Chạy: node --test test/   Không gọi mạng thật: Messenger Graph, Zalo, Telegram, Gemini, Supabase đều được giả lập.
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, createHash } from "node:crypto";
import worker, { RateLimiter, ChannelState } from "../src/index.js";

const SECRETS = {
  GEMINI_API_KEY: "test-gemini-key-0002", PAGE_ACCESS_TOKEN: "test-page-token-0004", META_APP_SECRET: "test-meta-secret-0005",
  MESSENGER_VERIFY_TOKEN: "test-verify-0006", META_APP_ID: "111222333", TELEGRAM_BOT_TOKEN: "123456:test-telegram-0007", TELEGRAM_CHAT_ID: "-100999",
  ZALO_APP_ID: "zapp1", ZALO_APP_SECRET: "test-zalo-app-secret-0008", ZALO_OA_SECRET: "test-zalo-oa-secret-0009", ZALO_ACCESS_TOKEN: "test-zalo-access-0010",
  ZALO_REFRESH_TOKEN: "test-zalo-refresh-0011", ADMIN_TOKEN: "test-admin-0012",
  SUPABASE_URL: "https://x.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
};
const SITE = "https://vinakin.vn";

function makeNs(Cls) {
  const objs = new Map();
  return {
    idFromName: (n) => n,
    get(id) {
      if (!objs.has(id)) {
        const store = new Map();
        const state = { storage: { get: async (k) => store.get(k), put: async (k, v) => void store.set(k, v), setAlarm: async () => {}, deleteAll: async () => store.clear() } };
        objs.set(id, new Cls(state));
      }
      const o = objs.get(id);
      return { fetch: (url, init) => o.fetch(new Request(url, init)) };
    },
  };
}
const makeEnv = (extra = {}) => ({ ...SECRETS, CHANNELS_ENABLED: "messenger,zalo", RATE_LIMITER: makeNs(RateLimiter), CHANNEL_STATE: makeNs(ChannelState), ALLOWED_ORIGINS: "https://media.vinakin.vn", WIDGET_SITES: `${SITE},https://www.vinakin.vn`, ...extra });
const pending = [];
const ctx = { waitUntil: (p) => void pending.push(p) };
const settle = async () => { while (pending.length) await pending.shift(); };

const realFetch = globalThis.fetch;
let calls = [], answer, zaloSendBehavior;
function mock() {
  calls = [];
  answer = () => "Dạ, dòng L có các mã LD16OU, LD16ST ạ.";
  zaloSendBehavior = () => ({ error: 0, message: "Success" });
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const h = Object.fromEntries(new Headers(init.headers || {}));
    const raw = init.body ? String(init.body) : "";
    const kind = u.includes("graph.facebook.com") ? "graph" : u.includes("openapi.zalo.me") ? "zalosend" : u.includes("oauth.zaloapp.com") ? "zalotoken" : u.includes("api.telegram.org") ? "telegram"
      : u.includes("embedContent") ? "embed" : u.includes("supabase.co") ? "supabase" : u.includes("googleapis") ? "gemini" : null;
    assert.ok(kind, "yêu cầu ra ngoài tới địa chỉ lạ: " + u);
    let body = raw;
    try { body = kind === "zalotoken" ? Object.fromEntries(new URLSearchParams(raw)) : JSON.parse(raw); } catch {}
    calls.push({ kind, url: u, headers: h, body });
    const ok = (b) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
    switch (kind) {
      case "graph": return ok({ message_id: "m1" });
      case "telegram": return ok({ ok: true });
      case "zalosend": return ok(zaloSendBehavior(calls.filter((c) => c.kind === "zalosend").length));
      case "zalotoken": return ok({ access_token: "new-zalo-access-0013", refresh_token: "new-zalo-refresh-0014", expires_in: 90000 });
      case "embed": return ok({ embedding: { values: Array.from({ length: 16 }, (_, i) => i / 16) } });
      case "supabase": return ok([{ id: 1, content: "LD16OU cửa đi mở quay vào trong, cánh dày 16mm", metadata: { loc: { pageNumber: 3 } }, similarity: 0.8 }]);
      case "gemini": return ok({ candidates: [{ content: { parts: [{ text: answer() }] } }] });
    }
  };
}
test.beforeEach(mock);
test.after(() => { globalThis.fetch = realFetch; });
const of = (k) => calls.filter((c) => c.kind === k);

const sign = (body, secret = SECRETS.META_APP_SECRET) => "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
function messengerEvent(text, psid = "psid-1", extra = {}) {
  return { object: "page", entry: [{ id: "page1", messaging: [{ sender: { id: psid }, recipient: { id: "page1" }, message: { mid: "x", text }, ...extra }] }] };
}
async function postMessenger(env, payload, { signature, bad } = {}) {
  const raw = JSON.stringify(payload);
  const r = await worker.fetch(new Request("https://w.example/webhook/messenger", { method: "POST", headers: { "Content-Type": "application/json", "X-Hub-Signature-256": bad ? "sha256=deadbeef" : (signature ?? sign(raw)) }, body: raw }), env, ctx);
  await settle();
  return r;
}
const sentText = () => of("graph").map((c) => c.body.message.text);

// ── Messenger: xác minh webhook và chữ ký ──
test("GET xác minh webhook: đúng mã trả challenge, sai mã 403, thiếu cấu hình 503", async () => {
  const q = (t) => `https://w.example/webhook/messenger?hub.mode=subscribe&hub.verify_token=${t}&hub.challenge=abc123`;
  const ok = await worker.fetch(new Request(q(SECRETS.MESSENGER_VERIFY_TOKEN)), makeEnv(), ctx);
  assert.equal(ok.status, 200); assert.equal(await ok.text(), "abc123");
  assert.equal((await worker.fetch(new Request(q("sai")), makeEnv(), ctx)).status, 403);
  assert.equal((await worker.fetch(new Request(q("x")), makeEnv({ MESSENGER_VERIFY_TOKEN: "" }), ctx)).status, 503);
});
test("POST sai chữ ký hoặc thiếu META_APP_SECRET: từ chối, không gọi gì ra ngoài", async () => {
  assert.equal((await postMessenger(makeEnv(), messengerEvent("xin chào"), { bad: true })).status, 401);
  assert.equal((await postMessenger(makeEnv({ META_APP_SECRET: "" }), messengerEvent("xin chào"))).status, 503);
  assert.equal(calls.length, 0);
});
test("công tắc CHANNELS_ENABLED trống: nhận tin đúng chữ ký nhưng không trả lời, không gọi AI", async () => {
  const r = await postMessenger(makeEnv({ CHANNELS_ENABLED: "" }), messengerEvent("Cửa Slim dòng L có mã nào?"));
  assert.equal(r.status, 200);
  assert.equal(calls.length, 0);
});

// ── Messenger: hội thoại ──
test("trả lời có catalog: câu đầu có câu 'em là trợ lý AI', gửi bằng Bearer, câu sau có lịch sử và không lặp câu mở đầu", async () => {
  const env = makeEnv();
  await postMessenger(env, messengerEvent("Cửa Slim dòng L có mã nào?"));
  assert.equal(of("gemini").length, 1);
  assert.match(sentText()[0], /^Em là trợ lý AI của VinaKIN DOOR\./);
  assert.match(sentText()[0], /LD16OU/);
  assert.equal(of("graph")[0].headers.authorization, "Bearer " + SECRETS.PAGE_ACCESS_TOKEN);
  assert.equal(of("graph")[0].body.recipient.id, "psid-1");
  await postMessenger(env, messengerEvent("Còn mã nào cửa trượt?"));
  assert.doesNotMatch(sentText()[1], /^Em là trợ lý AI/);
  const g2 = of("gemini")[1].body.contents.map((c) => c.parts[0].text).join("|");
  assert.match(g2, /Cửa Slim dòng L có mã nào/);
});
test("khách để số điện thoại hoặc email: không gọi AI, không lưu, báo Telegram không kèm số, bot dừng ở luồng đó", async () => {
  const env = makeEnv();
  await postMessenger(env, messengerEvent("Gọi cho tôi số 0912 345 678 nhé"));
  assert.equal(of("gemini").length + of("embed").length + of("supabase").length, 0);
  assert.match(sentText()[0], /tư vấn viên/);
  const tg = of("telegram");
  assert.equal(tg.length, 1);
  assert.doesNotMatch(JSON.stringify(tg[0].body), /0912|345 678/);
  await postMessenger(env, messengerEvent("Cửa Slim dòng L có mã nào?")); // đang dừng
  assert.equal(of("gemini").length, 0); assert.equal(sentText().length, 1);
  const log = await worker.fetch(new Request("https://w.example/admin/unanswered", { headers: { Authorization: "Bearer " + SECRETS.ADMIN_TOKEN } }), env, ctx);
  assert.doesNotMatch(await log.text(), /0912/);
  await postMessenger(makeEnv(), messengerEvent("email là abc@gmail.com", "psid-2"));
  assert.equal(of("gemini").length, 0);
});
test("khách muốn gặp người: trả lời chuyển người, báo Telegram, ghi câu hỏi, dừng bot", async () => {
  const env = makeEnv();
  await postMessenger(env, messengerEvent("Cho mình gặp nhân viên tư vấn"));
  assert.equal(of("gemini").length, 0);
  assert.match(sentText()[0], /đã báo tư vấn viên/);
  assert.match(of("telegram")[0].body.text, /muốn gặp tư vấn viên/);
  const log = await (await worker.fetch(new Request("https://w.example/admin/unanswered", { headers: { Authorization: "Bearer " + SECRETS.ADMIN_TOKEN } }), env, ctx)).json();
  assert.equal(log.rows.length, 1); assert.equal(log.rows[0].ch, "messenger");
});
test("AI trả lời có giá hoặc bị lọc: gửi câu chuyển tư vấn viên, ghi câu hỏi, báo Telegram", async () => {
  answer = () => "Dạ giá khoảng 5 triệu một mét vuông ạ.";
  const env = makeEnv();
  await postMessenger(env, messengerEvent("Giá cửa bao nhiêu?"));
  assert.doesNotMatch(sentText()[0], /triệu/);
  assert.match(sentText()[0], /tư vấn viên/);
  assert.equal(of("telegram").length, 1);
  assert.match(of("telegram")[0].body.text, /Giá cửa bao nhiêu/);
});
test("nhân viên trả lời tay (echo) thì bot dừng; echo của chính ứng dụng thì không dừng", async () => {
  const env = makeEnv();
  await postMessenger(env, { object: "page", entry: [{ id: "page1", messaging: [{ sender: { id: "page1" }, recipient: { id: "psid-3" }, message: { is_echo: true, app_id: "999", text: "Em chào anh" } }] }] });
  await postMessenger(env, messengerEvent("Cửa Slim dòng L có mã nào?", "psid-3"));
  assert.equal(of("gemini").length, 0, "đang dừng vì nhân viên đã trả lời");
  await postMessenger(env, { object: "page", entry: [{ id: "page1", messaging: [{ sender: { id: "page1" }, recipient: { id: "psid-4" }, message: { is_echo: true, app_id: SECRETS.META_APP_ID, text: "bot" } }] }] });
  await postMessenger(env, messengerEvent("Cửa Slim dòng L có mã nào?", "psid-4"));
  assert.equal(of("gemini").length, 1, "echo của chính ứng dụng không làm dừng");
});
test("tin không phải chữ (ảnh, nhãn dán): trả lời mời gõ chữ, không gọi AI", async () => {
  await postMessenger(makeEnv(), { object: "page", entry: [{ id: "p", messaging: [{ sender: { id: "psid-5" }, message: { attachments: [{ type: "image" }] } }] }] });
  assert.equal(of("gemini").length, 0);
  assert.match(sentText()[0], /tin nhắn chữ/);
});
test("giới hạn 30 tin mỗi giờ mỗi người: tin thứ 31 bị bỏ qua", async () => {
  const env = makeEnv();
  for (let i = 0; i < 31; i++) await postMessenger(env, messengerEvent("Cửa Slim dòng L có mã nào?"));
  assert.equal(of("gemini").length, 30);
});

// ── Zalo ──
const zsign = (raw, ts, appId = SECRETS.ZALO_APP_ID, oa = SECRETS.ZALO_OA_SECRET) => "mac=" + createHash("sha256").update(appId + raw + ts + oa).digest("hex");
async function postZalo(env, payload, { sig, bad } = {}) {
  const raw = JSON.stringify(payload);
  const r = await worker.fetch(new Request("https://w.example/webhook/zalo", { method: "POST", headers: { "Content-Type": "application/json", "X-ZEvent-Signature": bad ? "mac=00" : (sig ?? zsign(raw, payload.timestamp)) }, body: raw }), env, ctx);
  await settle();
  return r;
}
const zEvent = (text, uid = "zuser-1") => ({ app_id: "zapp1", event_name: "user_send_text", sender: { id: uid }, message: { text }, timestamp: "1700000000000" });
test("Zalo: sai chữ ký 401, thiếu cấu hình 503; đúng chữ ký thì trả lời bằng access_token trong tiêu đề", async () => {
  assert.equal((await postZalo(makeEnv(), zEvent("xin chào"), { bad: true })).status, 401);
  assert.equal((await postZalo(makeEnv({ ZALO_OA_SECRET: "" }), zEvent("xin chào"))).status, 503);
  assert.equal(calls.length, 0);
  const r = await postZalo(makeEnv(), zEvent("Cửa Slim dòng L có mã nào?"));
  assert.equal(r.status, 200);
  const s = of("zalosend")[0];
  assert.equal(s.headers.access_token, SECRETS.ZALO_ACCESS_TOKEN);
  assert.equal(s.body.recipient.user_id, "zuser-1");
  assert.match(s.body.message.text, /^Em là trợ lý AI/);
});
test("Zalo: công tắc trống không trả lời; sự kiện khác (không phải tin chữ của khách) bị bỏ qua", async () => {
  await postZalo(makeEnv({ CHANNELS_ENABLED: "messenger" }), zEvent("xin chào"));
  await postZalo(makeEnv(), { ...zEvent("xin chào"), event_name: "follow" });
  assert.equal(calls.length, 0);
});
test("Zalo: token hết hạn (-216) thì làm mới một lần rồi gửi lại; token mới được lưu và dùng ở lần sau", async () => {
  zaloSendBehavior = (n) => (n === 1 ? { error: -216, message: "Access token is invalid" } : { error: 0 });
  const env = makeEnv();
  await postZalo(env, zEvent("Cửa Slim dòng L có mã nào?"));
  const sends = of("zalosend");
  assert.equal(sends.length, 2);
  assert.equal(of("zalotoken").length, 1);
  assert.equal(of("zalotoken")[0].headers.secret_key, SECRETS.ZALO_APP_SECRET);
  assert.equal(of("zalotoken")[0].body.grant_type, "refresh_token");
  assert.equal(sends[1].headers.access_token, "new-zalo-access-0013");
  zaloSendBehavior = () => ({ error: 0 });
  await postZalo(env, zEvent("Còn mã nào?", "zuser-2"));
  assert.equal(of("zalosend").at(-1).headers.access_token, "new-zalo-access-0013");
});

// ── widget, sức khỏe, quản trị ──
test("widget.js: tắt thì 404; bật thì trả mã JS có địa chỉ Worker, không chứa khóa, cho phép nhúng từ mọi nơi", async () => {
  assert.equal((await worker.fetch(new Request("https://w.example/widget.js"), makeEnv({ CHANNELS_ENABLED: "messenger" }), ctx)).status, 404);
  const r = await worker.fetch(new Request("https://w.example/widget.js"), makeEnv({ CHANNELS_ENABLED: "web" }), ctx);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("Content-Type"), /javascript/);
  const js = await r.text();
  assert.match(js, /https:\/\/w\.example/);
  for (const v of Object.values(SECRETS)) assert.ok(!js.includes(v), "widget không được chứa bí mật");
  assert.doesNotThrow(() => new Function(js), "mã widget phải hợp lệ");
});
test("website VinaKIN chỉ gọi được /chat khi công tắc web bật", async () => {
  const chat = (env, origin) => worker.fetch(new Request("https://w.example/chat", { method: "POST", headers: { "Content-Type": "application/json", Origin: origin, "CF-Connecting-IP": "1.2.3.4" }, body: JSON.stringify({ message: "xin chào", provider: "gemini" }) }), env, ctx);
  assert.equal((await chat(makeEnv({ CHANNELS_ENABLED: "messenger" }), SITE)).status, 403);
  assert.equal((await chat(makeEnv({ CHANNELS_ENABLED: "web" }), SITE)).status, 200);
  assert.equal((await chat(makeEnv({ CHANNELS_ENABLED: "web" }), "https://vinakin.vn.evil.com")).status, 403);
});
test("/health chỉ trả đúng/sai, không lộ khóa; /admin/unanswered cần Bearer đúng và không tồn tại khi chưa đặt ADMIN_TOKEN", async () => {
  const h = await worker.fetch(new Request("https://w.example/health"), makeEnv(), ctx);
  const t = await h.text();
  for (const v of Object.values(SECRETS)) assert.ok(!t.includes(v), "health không được lộ bí mật");
  const j = JSON.parse(t);
  assert.deepEqual(j.configured, { messenger: true, zalo: true, telegram: true });
  assert.deepEqual(j.enabled.sort(), ["messenger", "zalo"]);
  const empty = await (await worker.fetch(new Request("https://w.example/health"), makeEnv({ PAGE_ACCESS_TOKEN: "", TELEGRAM_BOT_TOKEN: "" }), ctx)).json();
  assert.equal(empty.configured.messenger, false); assert.equal(empty.configured.telegram, false);
  assert.equal((await worker.fetch(new Request("https://w.example/admin/unanswered"), makeEnv(), ctx)).status, 401);
  assert.equal((await worker.fetch(new Request("https://w.example/admin/unanswered", { headers: { Authorization: "Bearer sai" } }), makeEnv(), ctx)).status, 401);
  assert.equal((await worker.fetch(new Request("https://w.example/admin/unanswered"), makeEnv({ ADMIN_TOKEN: "" }), ctx)).status, 404);
});
test("không lộ bí mật ra ngoài: nội dung gửi Telegram và phản hồi webhook không chứa khóa nào", async () => {
  const env = makeEnv();
  const r = await postMessenger(env, messengerEvent("Cho mình gặp nhân viên"));
  const all = (await r.text()) + JSON.stringify(of("telegram").map((c) => c.body));
  // Mã nhóm Telegram là nơi nhận (bắt buộc có trong nội dung gửi), ID ứng dụng Meta và địa chỉ Supabase không phải khóa: chỉ kiểm các khóa thật.
  const keys = Object.entries(SECRETS).filter(([k]) => !["TELEGRAM_CHAT_ID", "META_APP_ID", "SUPABASE_URL", "ZALO_APP_ID"].includes(k)).map(([, v]) => v);
  for (const v of keys) assert.ok(!all.includes(v), "rò rỉ: " + v.slice(0, 6));
});
