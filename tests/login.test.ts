// Đường gọi đăng nhập với Google giả chạy trong tiến trình. Không gọi mạng thật.
import assert from "node:assert/strict";
import { createHash, randomUUID as uuid } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { errors, generateKeyPair, SignJWT, type JWTPayload } from "jose";
import { generateSync } from "otplib";
import * as route from "../app/api/auth/[action]/route";
import { failure, records } from "../lib/crm/records";
import { guarded } from "../lib/crm/guard";
import { hash } from "../lib/crm/security";
import { deviceLabel, dueNote, embedded, home, returnPath } from "../modules/identity/logic";
import { authHandler, checkLogin, type Deps } from "../modules/identity/server/auth";
import { settings } from "../modules/identity/server/config";
import { authorizeUrl, type Provider } from "../modules/identity/server/google";
import { keyService, keyVersion, seal } from "../modules/identity/server/keys";
import { csrf, digest, forged, readCookie, webTransaction } from "../modules/identity/server/session";
import { loginKit } from "./fixtures/login-suite";
import { localDatabase } from "./fixtures/pglite";

const origin = "https://crm.example.test",
  domain = "example.test";
function environment(t: TestContext, extra: Record<string, string | undefined> = {}) {
  const dir = mkdtempSync(join(tmpdir(), "vk-login-"));
  writeFileSync(join(dir, "google"), "bi-mat-gia-dinh\n");
  writeFileSync(join(dir, "key"), Buffer.alloc(32, 7).toString("base64"));
  const env: Record<string, string | undefined> = {
    CRM_GROUP_MODE: "authenticated",
    CRM_WEB_LOGIN: "enabled",
    CRM_ORIGIN: origin,
    CRM_GOOGLE_CLIENT_ID: "client.example",
    CRM_GOOGLE_SECRET_FILE: join(dir, "google"),
    CRM_GOOGLE_DOMAIN: domain,
    CRM_AUTH_DATABASE_URL: "postgres://127.0.0.1:1/x",
    CRM_AUTH_KEY_FILE: join(dir, "key"),
    CRM_REDIS_URL: "redis://127.0.0.1:1",
    CRM_DATABASE_URL: undefined,
    ...extra,
  };
  const before = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  const put = (values: Record<string, string | undefined>) => {
    for (const [k, v] of Object.entries(values)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };
  put(env);
  t.after(() => {
    put(before);
    rmSync(dir, { recursive: true });
  });
  return env;
}

// Google giả: nhớ mã một lần, kiểm PKCE như thật, ký token bằng khóa tự sinh.
async function fakeGoogle(t: TestContext) {
  const pair = await generateKeyPair("RS256"),
    other = await generateKeyPair("RS256");
  const provider: Provider = {
    authorize: "https://accounts.google.test/auth",
    token: "https://oauth2.google.test/token",
    issuer: ["https://accounts.google.test"],
    keys: async () => pair.publicKey,
  };
  const codes = new Map<string, { challenge: string; claims: JWTPayload; forgedKey?: boolean }>();
  const net = { down: false, calls: [] as string[] };
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    net.calls.push(String(url));
    assert.equal(url, provider.token);
    if (net.down) throw new TypeError("fetch failed");
    const form = init.body as URLSearchParams;
    const found = codes.get(form.get("code")!);
    codes.delete(form.get("code")!);
    const challenge = createHash("sha256").update(form.get("code_verifier")!).digest("base64url");
    if (!found || found.challenge !== challenge || form.get("client_secret") !== "bi-mat-gia-dinh" || form.get("redirect_uri") !== origin + "/api/auth/callback")
      return Response.json({ error: "invalid_grant" }, { status: 400 });
    const token = await new SignJWT(found.claims).setProtectedHeader({ alg: "RS256" }).sign((found.forgedKey ? other : pair).privateKey);
    return Response.json({ id_token: token, access_token: "khong-duoc-luu" });
  });
  // Người dùng chọn tài khoản ở Google.
  const choose = (location: string, sub: string, email: string, change: JWTPayload = {}, forgedKey = false) => {
    const q = new URL(location).searchParams;
    const now = Math.floor(Date.now() / 1000);
    const code = uuid();
    codes.set(code, {
      challenge: q.get("code_challenge")!,
      forgedKey,
      claims: { iss: provider.issuer[0], aud: q.get("client_id")!, sub, email, email_verified: true, hd: domain, nonce: q.get("nonce")!, iat: now, exp: now + 300, ...change },
    });
    return `${origin}/api/auth/callback?state=${q.get("state")}&code=${code}`;
  };
  return { provider, choose, net };
}

// Trình duyệt tối giản: giữ cookie, gửi Origin và mã chống giả mạo như trang thật.
function browser(handle: (r: Request) => Promise<Response>) {
  const jar = new Map<string, string>();
  const headers = () => ({ cookie: [...jar].map(([k, v]) => k + "=" + v).join("; "), "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36" });
  async function send(url: string, init: RequestInit = {}) {
    const r = await handle(new Request(url.startsWith("http") ? url : origin + url, { ...init, headers: { ...headers(), ...init.headers } }));
    for (const line of r.headers.getSetCookie()) {
      assert.match(line, /^__Host-vk-(session|login)=[\w-]*; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/);
      const [pair] = line.split("; ");
      const cut = pair.indexOf("=");
      if (/Max-Age=0;/.test(line)) jar.delete(pair.slice(0, cut));
      else jar.set(pair.slice(0, cut), pair.slice(cut + 1));
    }
    assert.equal(r.headers.get("cache-control"), "private, no-store");
    assert.equal(r.headers.get("access-control-allow-origin"), null);
    return r;
  }
  const token = () => jar.get("__Host-vk-session") ?? "";
  const begin = (ve = "/crm/orders", from = origin) =>
    send("/api/auth/start", { method: "POST", headers: { origin: from }, body: new URLSearchParams({ ve }) });
  const post = (action: string, data: unknown, extra: Record<string, string> = {}) =>
    send("/api/auth/" + action, {
      method: "POST",
      headers: { origin, "content-type": "application/json", "x-vk-csrf": token() && csrf(token()), ...extra },
      body: JSON.stringify(data),
    });
  return { jar, send, begin, post, token };
}
const to = (r: Response) => r.headers.get("location");
const code = async (r: Response) => [r.status, (await r.json()).error];

async function site(t: TestContext, firstMail?: Deps['firstMail']) {
  environment(t);
  const log: string[] = [];
  for (const level of ["log", "warn", "error"] as const) t.mock.method(console, level, (...a: unknown[]) => void log.push(a.join(" ")));
  const db = await localDatabase(t);
  const g = await fakeGoogle(t);
  const usage = new Map<string, number>();
  const deps: Deps = {
    firstMail,
    settings: () => settings(),
    provider: () => g.provider,
    pool: () => db.login,
    allow: async (_, who, limit) => (usage.set(who, (usage.get(who) ?? 0) + 1), usage.get(who)! <= limit),
  };
  const handle = authHandler(deps);
  const kit = loginKit(db);
  const tenant = uuid();
  await db.admin.query("select sys.first_admin($1,'admin@example.test','Quản trị giả định')", [tenant]);
  const open = () => browser(handle);
  async function enter(sub: string, email: string, b = open()) {
    const r = await b.send(g.choose(to(await b.begin())!, sub, email));
    return { b, r };
  }
  return { db, g, kit, tenant, handle, open, enter, usage, log };
}

test("đường về chỉ là trang trong CRM", () => {
  for (const ok of ["/crm/orders", "/crm/chat?view=1&panel=details", "/tai-khoan", "/crm"]) assert.equal(returnPath(ok), ok);
  for (const bad of [
    "https://evil.test/crm/orders", "//evil.test/crm", "/\\evil.test/crm", "/crm/../dang-nhap", "/crmx", "/api/auth/logout", "/index.html",
    "crm/orders", "javascript:alert(1)", "/crm/ x", "/crm/\n", "/crm/" + "a".repeat(300), "", null, undefined, 1,
  ])
    assert.equal(returnPath(bad), home, String(bad));
});

test("tên máy dễ nhận ra, và nhận biết khung trình duyệt của Zalo", () => {
  const android = "Mozilla/5.0 (Linux; Android 15; SM-A556E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
  assert.equal(deviceLabel(android), "Chrome trên Android");
  assert.equal(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1"), "Safari trên iPhone, iPad");
  assert.equal(deviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36 Edg/140.0"), "Edge trên Windows");
  assert.equal(deviceLabel(null), "Trình duyệt trên máy khác");
  assert.equal(embedded(android), false);
  assert.equal(embedded(android + " Zalo android/12100"), true);
  assert.equal(embedded("Mozilla/5.0 (Linux; Android 15; SM-A556E; wv) AppleWebKit/537.36"), true);
});

test("cookie sai dạng hoặc gửi hai lần thì bị từ chối, không bị bỏ qua", () => {
  const a = "a".repeat(43), name = "__Host-vk-session";
  assert.equal(readCookie(null, name), undefined);
  assert.equal(readCookie("x=1; " + name + "=" + a, name), a);
  assert.equal(readCookie(`${name}=${a}; ${name}=${"b".repeat(43)}`, name), "");
  assert.equal(readCookie(name + "=ngan", name), "");
  assert.equal(readCookie("x" + name + "=" + a, name), undefined);
});

test("bí mật của mã 6 số: đúng người, đúng khóa mới mở được", async () => {
  const key = Buffer.alloc(32, 1), box = seal(key, "totp:a", "BIMAT");
  assert.ok(!box.includes("BIMAT"));
  assert.equal((await keyService(key).decrypt(box, keyVersion, "totp:a")).toString(), "BIMAT");
  await assert.rejects(keyService(key).decrypt(box, keyVersion, "totp:b"));
  await assert.rejects(keyService(Buffer.alloc(32, 2)).decrypt(box, keyVersion, "totp:a"));
  await assert.rejects(keyService(key).decrypt(box, "khac", "totp:a"));
});

test("mặc định tắt; thiếu cấu hình nào cũng từ chối", async (t) => {
  const env = environment(t);
  assert.ok(settings());
  for (const key of ["CRM_ORIGIN", "CRM_GOOGLE_CLIENT_ID", "CRM_GOOGLE_SECRET_FILE", "CRM_GOOGLE_DOMAIN", "CRM_AUTH_DATABASE_URL", "CRM_REDIS_URL"])
    assert.equal(settings({ ...env, [key]: undefined }), undefined, key);
  for (const bad of ["http://crm.example.test", "https://crm.example.test/", "http://192.168.1.5:3183", "crm"])
    assert.equal(settings({ ...env, CRM_ORIGIN: bad }), undefined, bad);
  assert.equal(settings({ ...env, CRM_AUTH_KEY_FILE: undefined })?.key, undefined);
  const get = () => route.GET(new Request(origin + "/api/auth/me"));
  delete process.env.CRM_GOOGLE_CLIENT_ID;
  assert.deepEqual(await code(await get()), [503, "UNAVAILABLE"]);
  delete process.env.CRM_WEB_LOGIN;
  assert.equal((await get()).status, 404);
  assert.deepEqual(Object.keys(route).sort(), ["GET", "POST"]);
});

test("đăng nhập đúng: PKCE, nonce, cookie, quay về trang đang mở", async (t) => {
  const s = await site(t);
  const b = s.open();
  const sent = await b.begin("/crm/orders?view=1");
  assert.equal(sent.status, 303);
  const url = new URL(to(sent)!);
  assert.equal(url.origin + url.pathname, s.g.provider.authorize);
  const q = Object.fromEntries(url.searchParams);
  assert.deepEqual([q.scope, q.response_type, q.code_challenge_method, q.hd, q.redirect_uri], ["openid email", "code", "S256", domain, origin + "/api/auth/callback"]);
  assert.ok(q.state.length === 43 && q.nonce.length === 43 && q.state !== q.nonce);
  const back = await b.send(s.g.choose(to(sent)!, "g-admin", "admin@example.test"));
  assert.deepEqual([back.status, to(back)], [303, "/crm/orders?view=1"]);
  assert.deepEqual([...b.jar.keys()], ["__Host-vk-session"]);
  const { me, devices } = await (await b.send("/api/auth/me")).json();
  assert.deepEqual(me, { name: "Quản trị giả định", role: "admin", roles: ["admin"], confirmed: false, factor: false, fresh: true });
  assert.deepEqual([devices.length, devices[0].device, devices[0].here], [1, "Chrome trên Windows", true]);
  // Cơ sở dữ liệu không giữ mã phiên, access token hay mã Google.
  const row = await s.kit.one("select s::text x from crm.sessions s where kind='web'");
  assert.ok(!String(row.x).includes(b.token()) && !String(row.x).includes("khong-duoc-luu"));
  // Đăng nhập lại trên cùng trình duyệt thì phiên cũ đóng.
  const old = b.token();
  await b.send(s.g.choose(to(await b.begin())!, "g-admin", "admin@example.test"));
  assert.notEqual(b.token(), old);
  assert.equal(await s.kit.alive(old), false);
});

test("email ngoài công ty, chưa được tạo, đã khóa: cùng một câu trả lời", async (t) => {
  const s = await site(t);
  const refused = "/dang-nhap?loi=khong-duoc";
  const outcomes = async (sub: string, email: string, change: JWTPayload = {}, fake = false) => {
    const b = s.open();
    const r = await b.send(s.g.choose(to(await b.begin())!, sub, email, change, fake));
    assert.equal(b.jar.size, 0);
    return to(r);
  };
  const now = Math.floor(Date.now() / 1000);
  const wrong: [string, JWTPayload, boolean?][] = [
    ["miền khác", { hd: "khac.test" }],
    ["thiếu hd (Gmail cá nhân)", { hd: undefined }],
    ["email miền khác", { email: "admin@khac.test" }],
    ["email chưa xác minh", { email_verified: false }],
    ["nonce khác", { nonce: "n".repeat(43) }],
    ["aud khác", { aud: "ung-dung-khac" }],
    ["azp khác", { azp: "ung-dung-khac" }],
    ["iss khác", { iss: "https://accounts.khac.test" }],
    ["hết hạn", { iat: now - 500, exp: now - 100 }],
    ["cấp đã lâu", { iat: now - 3600, exp: now + 300 }],
    ["thiếu sub", { sub: undefined }],
    ["sai chữ ký", {}, true],
  ];
  for (const [why, change, fake] of wrong) assert.equal(await outcomes("g-admin", "admin@example.test", change, fake), refused, why);
  assert.equal((await s.kit.one("select count(*)::int n from authn.login_events where event='login'")).n, 0);
  assert.equal(await outcomes("g-la", "la@example.test"), refused);
  await s.db.admin.query("update sys.people set status='locked'");
  assert.equal(await outcomes("g-admin", "admin@example.test"), refused);
});

test("lần đăng nhập: một lần, đúng trình duyệt, đúng nơi gửi, không quá nhiều", async (t) => {
  const s = await site(t);
  const b = s.open();
  const url = s.g.choose(to(await b.begin())!, "g-admin", "admin@example.test");
  // Kẻ khác dán liên kết của nạn nhân vào trình duyệt mình, hoặc ngược lại.
  assert.equal(to(await s.open().send(url)), "/dang-nhap?loi=het-han");
  assert.equal(to(await b.send(url)), "/crm/orders");
  assert.equal(to(await b.send(url)), "/dang-nhap?loi=het-han");
  const c = s.open();
  await c.begin();
  assert.equal(to(await c.send("/api/auth/callback?state=khac&code=1")), "/dang-nhap?loi=het-han");
  const d = s.open();
  const state = new URL(to(await d.begin())!).searchParams.get("state");
  assert.equal(to(await d.send(`/api/auth/callback?state=${state}&error=access_denied`)), "/dang-nhap?loi=huy");
  assert.equal((await s.open().begin("/crm", "https://evil.test")).status, 403);
  const e = s.open();
  const elsewhere = s.g.choose(to(await e.begin("https://evil.test/crm"))!, "g-admin", "admin@example.test");
  assert.equal(to(await e.send(elsewhere)), home);
  s.usage.set("login:all", 60);
  assert.equal(to(await s.open().begin()), "/dang-nhap?loi=nhieu");
});

test("Google hoặc cơ sở dữ liệu ngừng: báo lỗi, không cho vào, phiên đang mở vẫn chạy", async (t) => {
  const s = await site(t);
  const { b } = await s.enter("g-admin", "admin@example.test");
  const c = s.open();
  s.g.net.down = true;
  assert.equal(to(await c.send(s.g.choose(to(await c.begin())!, "g-admin", "admin@example.test"))), "/dang-nhap?loi=google");
  s.g.net.down = false;
  const d = s.open();
  const url = s.g.choose(to(await d.begin())!, "g-admin", "admin@example.test");
  const keys = s.g.provider.keys;
  s.g.provider.keys = async () => {
    throw new errors.JWKSTimeout();
  };
  assert.equal(to(await d.send(url)), "/dang-nhap?loi=google");
  s.g.provider.keys = keys;
  assert.equal((await b.send("/api/auth/me")).status, 200);
  const broken = browser(authHandler({ settings: () => settings(), provider: () => s.g.provider, allow: async () => true, pool: () => { throw Error("down"); } }));
  assert.equal(to(await broken.begin()), "/dang-nhap?loi=loi");
  broken.jar.set("__Host-vk-session", b.token());
  assert.deepEqual(await code(await broken.send("/api/auth/me")), [503, "UNAVAILABLE"]);
});

test("lệnh ghi thiếu hoặc sai nơi gửi, mã chống giả mạo: 403, không ghi gì", async (t) => {
  const s = await site(t);
  const { b } = await s.enter("g-admin", "admin@example.test");
  const right = csrf(b.token());
  const wrong: Record<string, string>[] = [{ origin: "https://evil.test" }, { origin: "null" }, { "x-vk-csrf": "" }, { "x-vk-csrf": csrf("khac") }, { "x-vk-csrf": right.slice(1) }];
  for (const extra of wrong)
    assert.deepEqual(await code(await b.post("logout", { all: true }, extra)), [403, "STALE_PAGE"], JSON.stringify(extra));
  const bare = new Request(origin + "/api/auth/logout", { method: "POST", headers: { cookie: "__Host-vk-session=" + b.token(), "x-vk-csrf": right }, body: "{}" });
  assert.equal((await s.handle(bare)).status, 403);
  assert.equal(await s.kit.alive(b.token()), true);
  for (const path of ["logout", "role", "people?op=state", "confirm"]) {
    const r = await b.send("/api/auth/" + path);
    assert.ok([200, 404].includes(r.status), path);
  }
  assert.equal(await s.kit.alive(b.token()), true);
  assert.equal((await s.handle(new Request(origin + "/api/auth/me", { method: "DELETE" }))).status, 404);
  assert.deepEqual(await code(await s.open().send("/api/auth/me")), [401, "NO_SESSION"]);
  assert.equal(forged(new Request(origin, { method: "GET" }), "x", origin), false);
});

test("mã 6 số: cài trong 10 phút đầu, xác nhận, mã dự phòng dùng một lần", async (t) => {
  const s = await site(t);
  const { b } = await s.enter("g-admin", "admin@example.test");
  const step = () => new Promise((r) => setTimeout(r, 30_050 - (Date.now() % 30_000)));
  if (30_000 - (Date.now() % 30_000) < 5_000) await step();
  assert.deepEqual(await code(await b.post("confirm", { code: "123456" })), [400, "CODE"]);
  const made = await (await b.post("factor", {})).json();
  assert.match(made.uri, /^otpauth:\/\/totp\//);
  assert.ok(!String((await s.kit.one("select encode(cipher,'escape') x from authn.factor")).x).includes(made.secret));
  const now = generateSync({ secret: made.secret });
  assert.deepEqual(await code(await b.post("factor-on", { code: now === "000000" ? "111111" : "000000" })), [400, "CODE"]);
  assert.equal((await (await b.send("/api/auth/me")).json()).me.factor, false);
  const old = b.token();
  const on = await b.post("factor-on", { code: now });
  const { recovery } = await on.json();
  assert.equal(new Set(recovery).size, 8);
  assert.notEqual(b.token(), old);
  assert.equal(await s.kit.alive(old), false);
  const { me } = await (await b.send("/api/auth/me")).json();
  assert.deepEqual([me.factor, me.confirmed], [true, true]);
  // Mã vừa dùng không dùng lại được; mã dự phòng dùng đúng một lần.
  assert.deepEqual(await code(await b.post("confirm", { code: now })), [400, "CODE"]);
  await s.db.admin.query("update crm.sessions set confirmed_at=null");
  assert.deepEqual(await code(await b.post("people", { op: "team", name: "Đội A" })), [401, "REAUTH_REQUIRED"]);
  assert.equal((await b.post("confirm", { code: recovery[0] })).status, 200);
  assert.equal((await b.post("people", { op: "team", name: "Đội A" })).status, 200);
  assert.deepEqual(await code(await b.post("confirm", { code: recovery[0] })), [400, "CODE"]);
  assert.deepEqual(await code(await b.post("factor", {})), [403, "FORBIDDEN"]);
  // Sai quá 5 lần thì chờ, kể cả sau đó nhập đúng.
  await s.db.admin.query("update authn.factor set last_step=-1,attempts=0,reset_at=now()+interval '5 minutes'");
  for (let i = 0; i < 5; i++) await b.post("confirm", { code: "abcdef" });
  assert.deepEqual(await code(await b.post("confirm", { code: generateSync({ secret: made.secret }) })), [400, "CODE"]);
});

test("phiên cũ không tự cài được mã 6 số; Sale không cần cài", async (t) => {
  const s = await site(t);
  const { b } = await s.enter("g-admin", "admin@example.test");
  await s.db.admin.query("update crm.sessions set created=created-interval '11 minutes'");
  assert.deepEqual(await code(await b.post("factor", {})), [401, "RELOGIN"]);
  delete process.env.CRM_AUTH_KEY_FILE;
  assert.deepEqual(await code(await b.post("factor", {})), [503, "UNAVAILABLE"]);
});

test("Quản trị tạo người, khóa người; dữ liệu sai bị từ chối; phiên nghiệp vụ dùng được API", async (t) => {
  const s = await site(t);
  const { b } = await s.enter("g-admin", "admin@example.test");
  b.jar.set("__Host-vk-session", await s.kit.confirm(b.token()));
  assert.equal((await b.post("people", { op: "team", name: "Đội A" })).status, 200);
  const list = async () => (await b.send("/api/auth/people")).json();
  const [{ id: team }] = (await list()).teams;
  const sale = { op: "save", id: null, version: null, name: "Sale giả định", email: " Sale@Example.test ", kind: "staff", showroom: "", leaves: null, roles: [{ role: "sale", team }] };
  for (const bad of [{ ...sale, email: "x" }, { ...sale, roles: [] }, { ...sale, roles: [{ role: "dealer", team }] }, { ...sale, them: 1 }, { ...sale, op: "xoa" }, null])
    assert.deepEqual(await code(await b.post("people", bad)), [400, "INVALID"]);
  assert.equal((await b.post("people", sale)).status, 200);
  assert.deepEqual(await code(await b.post("people", sale)), [409, "EMAIL_TAKEN"]);

  const phone = (await s.enter("g-sale", "sale@example.test")).b;
  assert.deepEqual(await code(await phone.send("/api/auth/people")), [403, "FORBIDDEN"]);
  assert.deepEqual(await code(await phone.post("people", { op: "team", name: "X" })), [403, "FORBIDDEN"]);
  const read = (token: string) =>
    webTransaction(s.db.runtime, token, (c, m) => records(new Request(origin + "/api/records"), c, m)).then((r) => r.status, (e) => failure(e).status);
  // Quyền đi theo vai trò (bảng quyền ở migration 016), không cần cấp tay.
  assert.equal(await read(phone.token()), 200);
  assert.equal(await read(b.token()), 403, "Quản trị không vào API nghiệp vụ");

  const p = (await list()).people.find((x: { email: string }) => x.email === "sale@example.test");
  assert.equal((await b.post("people", { op: "state", id: p.id, version: p.version, status: "locked", reason: "Nghỉ việc" })).status, 200);
  assert.equal(await read(phone.token()), 401);
  const out = await phone.send("/api/auth/me");
  assert.deepEqual(await code(out), [401, "NO_SESSION"]);
  // Cookie được giữ: một thẻ khác có thể vừa nhận mã phiên mới.
  assert.equal(phone.jar.size, 1);
});

test("Việc chờ duyệt qua API: Quản trị đề nghị, Giám đốc nhập mã rồi xác nhận; ủy quyền và ngày lễ", async (t) => {
  const s = await site(t);
  const { b } = await s.enter("g-admin", "admin@example.test");
  b.jar.set("__Host-vk-session", await s.kit.confirm(b.token()));
  const add = async (name: string, roles: unknown) =>
    (await b.post("people", { op: "save", id: null, version: null, name, email: name + "@example.test", kind: "staff", showroom: "", leaves: null, roles })).json();
  assert.deepEqual(await add("gd", [{ role: "director", team: null }]), { ok: true, result: "ok" });
  assert.deepEqual(await add("kt", [{ role: "accountant", team: null }]), { ok: true, result: "PENDING" });
  const mine = await (await b.send("/api/auth/approvals")).json();
  assert.deepEqual([mine.role, mine.inbox.length, mine.sent[0].status, mine.sent[0].role], ["admin", 0, "open", "director"]);

  const gd = (await s.enter("g-gd", "gd@example.test")).b;
  const work = async (x = gd) => (await x.send("/api/auth/approvals")).json();
  const { inbox } = await work();
  assert.deepEqual([inbox[0].kind, inbox[0].body.mail, inbox[0].body.roles, inbox[0].body.before], ["people", "kt@example.test", [{ role: "accountant", team: null }], null]);
  assert.deepEqual((await (await gd.send("/api/auth/me")).json()).waiting, [{ role: "director", n: 1 }]);
  const yes = { op: "decide", id: inbox[0].id, step: 1, accept: true, reason: "" };
  assert.deepEqual(await code(await gd.post("approvals", yes)), [401, "REAUTH_REQUIRED"]);
  assert.deepEqual(await code(await b.post("approvals", yes)), [403, "FORBIDDEN"]);
  assert.deepEqual(await code(await gd.post("approvals", yes, { "x-vk-csrf": "sai" })), [403, "STALE_PAGE"]);
  for (const bad of [{ ...yes, step: 0 }, { ...yes, tenant: s.tenant }, { ...yes, op: "duyet" }, {}])
    assert.deepEqual(await code(await gd.post("approvals", bad)), [400, "INVALID"]);
  gd.jar.set("__Host-vk-session", await s.kit.confirm(gd.token()));
  assert.deepEqual(await code(await gd.post("approvals", { ...yes, accept: false })), [400, "REASON"]);
  assert.deepEqual(await (await gd.post("approvals", yes)).json(), { ok: true, result: "approved" });
  assert.deepEqual(await code(await gd.post("approvals", yes)), [409, "CONFLICT"]);

  const kt = (await s.enter("g-kt", "kt@example.test")).b;
  const read = await webTransaction(s.db.runtime, kt.token(), (c, m) => records(new Request(origin + "/api/records"), c, m));
  assert.equal(read.status, 200, "Kế toán vào được API nghiệp vụ");
  const { choices } = await work(gd);
  assert.deepEqual(choices.map((x: { name: string }) => x.name), ["kt"]);
  const give = { op: "delegate", to: choices[0].id, kinds: ["quote"], starts: new Date(Date.now() - 60000).toISOString(), ends: new Date(Date.now() + 3600000).toISOString(), reason: "Đi công tác" };
  assert.equal((await gd.post("approvals", give)).status, 200);
  const [got] = (await work(kt)).delegations;
  assert.deepEqual([got.mine, got.person, got.kinds], [false, "gd", ["quote"]]);
  assert.deepEqual(await code(await kt.post("approvals", { op: "stop", id: got.id })), [404, "NOT_FOUND"]);
  assert.equal((await gd.post("approvals", { op: "stop", id: got.id })).status, 200);

  const day = new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10);
  assert.equal((await b.post("people", { op: "holiday", day, off: true })).status, 200);
  assert.deepEqual((await (await b.send("/api/auth/people")).json()).holidays, [day]);
  assert.deepEqual(await code(await gd.post("people", { op: "holiday", day, off: false })), [403, "FORBIDDEN"]);
  assert.ok(!s.log.some((x) => x.includes("@")));
});

test("lời nhắc hạn: sắp hết trong 4 giờ, quá hạn, và việc của Giám đốc thì đứng yên", () => {
  const now = "2027-03-02T02:00:00.000Z";
  const item = (hours: number, role: "manager" | "director", mode: "own" | "escalated" = "own") => dueNote({ due: new Date(Date.parse(now) + hours * 3600000).toISOString(), role, mode }, now);
  assert.match(item(5, "manager"), /^Hạn /);
  assert.match(item(4, "manager"), /^Sắp hết hạn: 13:00/);
  assert.equal(item(-1, "manager").includes("đứng yên"), false);
  assert.match(item(-1, "director"), /Quá hạn từ .*đứng yên/);
  assert.match(item(-1, "manager", "escalated"), /^Quá hạn từ/);
});

test("đăng xuất; nhật ký máy chủ không có email, mã phiên, mã Google", async (t) => {
  const s = await site(t);
  const { b } = await s.enter("g-admin", "admin@example.test");
  const second = (await s.enter("g-admin", "admin@example.test")).b;
  const { devices } = await (await b.send("/api/auth/me")).json();
  assert.equal(devices.length, 2);
  const there = devices.find((x: { here: boolean }) => !x.here);
  assert.equal((await b.post("logout", { sid: there.sid })).status, 200);
  assert.equal(await s.kit.alive(second.token()), false);
  assert.ok(b.token());
  const token = b.token();
  assert.equal((await b.post("logout", {})).status, 200);
  assert.equal(b.jar.size, 0);
  assert.equal(await s.kit.alive(token), false);
  const c = s.open();
  await c.send(s.g.choose(to(await c.begin())!, "g-la", "la@khac.test"));
  assert.ok(s.log.length > 0);
  assert.doesNotMatch(s.log.join("\n"), new RegExp(`@|${token}|g-admin|bi-mat`));
});

test("cửa API chung: cookie và JWT không đi cùng nhau, đường JWT cũ không đổi", async (t) => {
  environment(t, { CRM_ISSUER: undefined, CRM_AUDIENCE: undefined, CRM_JWKS: undefined, CRM_TRUST_MTLS_PROXY: undefined });
  const token = "a".repeat(43);
  const call = (headers: Record<string, string>, method = "GET") =>
    guarded(new Request(origin + "/api/records", { method, headers }), async () => new Response("vao")).then((r) => r.status);
  const cookie = "__Host-vk-session=" + token;
  assert.equal(await call({ cookie, authorization: "Bearer x" }), 401);
  assert.equal(await call({ cookie: "__Host-vk-session=sai" }), 401);
  assert.equal(await call({ cookie }), 503, "chưa có CRM_DATABASE_URL");
  process.env.CRM_DATABASE_URL = "postgres://127.0.0.1:1/x";
  assert.equal(await call({ cookie, origin }, "POST"), 403);
  assert.equal(await call({ cookie, "x-vk-csrf": csrf(token) }, "POST"), 403);
  assert.equal(await call({}), 401);
  assert.equal(await call({ authorization: "Bearer x" }), 503);
  // Tắt công tắc: cookie không có ý nghĩa gì.
  delete process.env.CRM_WEB_LOGIN;
  assert.equal(await call({ cookie }), 401);
  assert.equal(await call({ cookie, authorization: "Bearer x" }), 503);
  assert.deepEqual(digest("x"), hash("x"));
  assert.ok(authorizeUrl({ authorize: "https://a.test", token: "", issuer: [], keys: async () => new Uint8Array() }, { origin, clientId: "c", secret: "s", domain, database: "", redis: "" }, "s", "n", "v").startsWith("https://a.test/?client_id=c"));
});

test("nội dung gửi nhỏ giọt không giữ kết nối; quá lớn thì bị từ chối dù không khai độ dài", async (t) => {
  const s = await site(t);
  const { b } = await s.enter("g-admin", "admin@example.test");
  let borrowed = 0;
  const handle = authHandler({
    settings: () => settings(),
    provider: () => s.g.provider,
    pool: () => (borrowed++, s.db.login),
    allow: async () => true,
  });
  const send = (body: ReadableStream<Uint8Array>) =>
    handle(
      new Request(origin + "/api/auth/logout", {
        method: "POST",
        headers: { origin, cookie: "__Host-vk-session=" + b.token(), "x-vk-csrf": csrf(b.token()) },
        body,
        duplex: "half",
      } as RequestInit),
    );
  let release = () => {};
  const slow = send(new ReadableStream({ start: (c) => void (release = () => (c.enqueue(new TextEncoder().encode("{}")), c.close())) }));
  await new Promise((done) => setTimeout(done, 50));
  assert.equal(borrowed, 0);
  const big = await send(new ReadableStream({ pull: (c) => c.enqueue(new Uint8Array(8000).fill(32)) }));
  assert.deepEqual([big.status, borrowed], [400, 0]);
  release();
  assert.deepEqual([(await slow).status, borrowed], [200, 1]);
});

test("đặt nhầm tài khoản cơ sở dữ liệu cho phần đăng nhập thì từ chối chạy", async (t) => {
  const db = await localDatabase(t);
  await checkLogin(db.login as never);
  await assert.rejects(checkLogin(db.runtime as never), /Unsafe/);
  await assert.rejects(checkLogin(db.admin as never), /Unsafe/);
  await db.admin.query("grant crm_runtime to crm_login");
  await assert.rejects(checkLogin(db.login as never), /Unsafe/);
});

test("cửa API chung: nội dung quá lớn bị từ chối trước khi chạm cơ sở dữ liệu", async (t) => {
  environment(t, { CRM_DATABASE_URL: "postgres://127.0.0.1:1/x" });
  const token = "a".repeat(43);
  const call = (size: number) =>
    guarded(
      new Request(origin + "/api/group", {
        method: "POST",
        headers: { origin, cookie: "__Host-vk-session=" + token, "x-vk-csrf": csrf(token) },
        body: new Uint8Array(size),
      }),
      records,
    );
  assert.equal((await call(2_000_001)).status, 413);
  await assert.rejects(call(1_800_000), /ECONNREFUSED/);
});

test("mời sau khi cấp, chỉ tạo phiên sau Google và mã hợp lệ, mã chỉ dùng một lần", async (t) => {
  const mailbox: string[] = [];
  const { db, g, kit, handle, open, enter } = await site(t, () => async (letter) => {
    mailbox.push(letter.text);
    return true;
  });
  const admin = await kit.confirm((await kit.signIn("first-ad","admin@example.test"))!);
  await db.admin.query("insert into authn.first_policy values(true)");
  const email = "moi@example.test";
  assert.equal(await kit.save(admin, { email, roles: [{role:"warehouse"}] }), "ok");
  const sender = open();
  sender.jar.set("__Host-vk-session", admin);
  const list = (await (await sender.send("/api/auth/people")).json()).people;
  const p = list.find((row: {email: string})=>row.email===email);
  assert.equal(p.invitation,"queued");
  const { sendNextInvitation, firstTransport } = await import("../modules/identity/server/first-access");
  assert.equal(firstTransport({ ...process.env, CRM_FIRST_ACCESS_MAIL:"" }), undefined);
  assert.equal(await sendNextInvitation(db.login, settings()!, undefined), false);
  assert.equal(await sendNextInvitation(db.login, settings()!, async m=>{mailbox.push(m.text);return true}), true);
  assert.equal(mailbox.length,1);
  assert.ok(mailbox[0].includes("/dang-nhap"));
  assert.equal((await sender.post("people",{op:"invite",id:p.id,version:p.version})).status,429);
  const b = open();
  const callback = g.choose(to(await b.begin())!,"first-sub",email);
  const answer = await handle(new Request(callback,{headers:{cookie:"__Host-vk-login="+b.jar.get("__Host-vk-login")}}));
  assert.equal(to(answer),"/dang-nhap?xacnhan=sent");
  assert.equal(mailbox.length,2);
  const cookies = answer.headers.getSetCookie();
  assert.equal(cookies.some(v=>v.startsWith("__Host-vk-session=")),false);
  const initial = cookies.find(v=>v.startsWith("__Host-vk-first="))!.split(";")[0].split("=")[1];
  assert.ok(initial);
  const send = (action:string,data:unknown,header=csrf(initial)) => handle(new Request(origin+"/api/auth/first-"+action,{
    method:"POST",headers:{cookie:"__Host-vk-first="+initial,origin,"x-vk-csrf":header,"content-type":"application/json"},
    body:JSON.stringify(data)
  }));
  const current = ()=>mailbox.at(-1)!.match(/[0-9]{6}/)![0];
  const first=current();
  assert.equal((await send("verify",{code:first},"")).status,403);
  assert.equal((await (await send("send",{})).json()).result,"wait");
  assert.equal((await (await send("verify",{code:first==="000000"?"100000":"000000"})).json()).result,"wrong");
  await db.admin.query("update authn.first_access set issued=clock_timestamp()-interval '5 minutes'");
  assert.equal((await (await send("verify",{code:first})).json()).result,"expired");
  assert.equal((await (await send("send",{})).json()).result,"sent");
  assert.equal((await (await send("verify",{code:first})).json()).result,"wrong");
  const good=await send("verify",{code:current()});
  assert.equal((await good.json()).back,"/crm/orders");
  assert.ok(good.headers.getSetCookie().some(v=>v.startsWith("__Host-vk-session=")));
  assert.equal((await (await send("verify",{code:current()})).json()).result,"expired");
  assert.ok((await enter("first-sub",email)).b.token());
  assert.equal(mailbox.length,3);
  const other="test-lock@example.test";
  assert.equal(await kit.save(admin, { email:other, roles:[{role:"warehouse"}] }),"ok");
  const q=(await kit.people(admin)).find(row=>row.email===other)!;
  const handleKey=digest(uuid());
  await db.login.query("select authn.first_begin($1,$2,$3,$4)", ["other-sub",other,handleKey,"/crm/orders"]);
  await db.login.query("select authn.first_code($1,$2)",[handleKey,digest("trial")]);
  await db.login.query("select authn.first_delivered($1,$2,true)",[handleKey,digest("trial")]);
  assert.equal(await kit.state(admin,q.id as string,q.version as number,"locked","Kiểm tra thu hồi"),"ok");
  const locked=await db.login.query("select authn.first_verify($1,$2,$3,$4) result",[handleKey,digest("trial"),digest(uuid()),"Chrome"]);
  assert.equal(locked.rows[0].result,"expired");
});
