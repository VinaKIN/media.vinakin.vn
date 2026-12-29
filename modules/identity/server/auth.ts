// Mọi đường gọi dưới /api/auth. Kiểm theo thứ tự: công tắc, cấu hình, cookie, nơi gửi, dữ liệu, rồi mới mở giao dịch.
import { firstProof, issueFirstCode, sendNextInvitation, firstTransport, type Transport } from "./first-access";
import { randomBytes } from "node:crypto";
import { generateSecret, generateURI } from "otplib";
import { Pool, type PoolClient } from "pg";
import { z } from "zod";
import { hash, recover, totp } from "../../../lib/crm/security";
import { deviceLabel, returnPath } from "../logic";
import { device, me, peopleCommand, person, positions, team, waiting, work, workCommand, type Me } from "../types";
import { readBody } from "./body";
import { settings, webLogin, type Settings } from "./config";
import { authorizeUrl, exchange, google, ProviderDown, type Provider } from "./google";
import { keyService, keyVersion, seal } from "./keys";
import { bound, cookieNames, csrf, digest, forged, isWrite, newToken, readCookie, setCookie } from "./session";

export type Deps = {
  firstMail?: () => Transport | undefined;
  settings: () => Settings | undefined;
  provider: () => Provider;
  pool: (s: Settings) => Pool;
  // false: quá giới hạn trong 60 giây.
  allow: (s: Settings, who: string, limit: number) => Promise<boolean>;
};
const initialCookie = "__Host-vk-first";
const week = 7 * 86400;
const base = { "Cache-Control": "private, no-store", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };
function reply(data: unknown, status = 200, cookies: string[] = []) {
  const headers = new Headers(base);
  for (const c of cookies) headers.append("Set-Cookie", c);
  return Response.json(data, { status, headers });
}
const status: Record<string, number> = {
  NO_SESSION: 401,
  REAUTH_REQUIRED: 401,
  RELOGIN: 401,
  FORBIDDEN: 403,
  STALE_PAGE: 403,
  SELF: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  NO_NEXT: 409,
  EMAIL_TAKEN: 409,
  NAME_TAKEN: 409,
  RATE_LIMITED: 429,
  UNAVAILABLE: 503,
};
const refuse = (code: string, cookies: string[] = []) => reply({ error: code }, status[code] ?? 400, cookies);
function go(location: string, cookies: string[] = []) {
  const headers = new Headers({ ...base, Location: location, "Referrer-Policy": "no-referrer" });
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 303, headers });
}
const drop = (name: string) => setCookie(name, "", 0);
const keep = (token: string) => setCookie(cookieNames.session, token, week);
const failed = (why: string) => go("/dang-nhap?loi=" + why, [drop(cookieNames.login)]);

export async function readMe(db: PoolClient): Promise<Me & { actor: string }> {
  const { rows } = await db.query("select * from authn.me()");
  return me.extend({ actor: z.uuid() }).parse(rows[0]);
}
// Số việc chờ ở từng vai trò của người này, để nút đổi vai trò hiện được (Q133).
export const readWaiting = async (db: PoolClient) => waiting.parse((await db.query("select role,n from sys.waiting()")).rows);
const text = async (req: Request) => (await readBody(req, 20000))?.toString("utf8") ?? "";

async function start(req: Request, d: Deps, s: Settings) {
  if (req.headers.get("origin") !== s.origin) return refuse("STALE_PAGE");
  // Cả văn phòng chung một địa chỉ mạng nên giới hạn rộng. Chỉ tin địa chỉ do cổng vào đặt.
  const ip = (s.ipHeader && req.headers.get(s.ipHeader)) || "all";
  if (!(await d.allow(s, "login:" + ip, 60))) return go("/dang-nhap?loi=nhieu");
  const form = new URLSearchParams(await text(req));
  const [state, browser, nonce, verifier] = [newToken(), newToken(), newToken(), newToken()];
  await d.pool(s).query("select authn.login_begin($1,$2,$3,$4,$5)", [
    digest(state),
    digest(browser),
    nonce,
    verifier,
    returnPath(form.get("ve")),
  ]);
  return go(authorizeUrl(d.provider(), s, state, nonce, verifier), [setCookie(cookieNames.login, browser, 600)]);
}

async function finish(req: Request, d: Deps, s: Settings) {
  const query = new URL(req.url).searchParams;
  const state = query.get("state") ?? "",
    code = query.get("code") ?? "",
    browser = readCookie(req.headers.get("cookie"), cookieNames.login);
  if (!state || !browser) return failed("het-han");
  const taken = await d.pool(s).query("select * from authn.login_take($1,$2)", [digest(state), digest(browser)]);
  const login = taken.rows[0];
  if (!login) return failed("het-han");
  if (query.get("error") === "access_denied") return failed("huy");
  if (query.has("error") || !code || code.length > 2000) return failed("khong-duoc");
  let who;
  try {
    who = await exchange(d.provider(), s, code, login.verifier, login.nonce);
  } catch (e) {
    if (!(e instanceof ProviderDown)) throw e;
    console.warn("crm.login_provider_unavailable");
    return failed("google");
  }
  if (!who) {
    console.warn("crm.login_token_rejected");
    return failed("khong-duoc");
  }
  const initial = newToken();
  const pending = (await d.pool(s).query("select authn.first_begin($1,$2,$3,$4) result", [
    who.sub, who.email, digest(initial), returnPath(login.back),
  ])).rows[0]?.result;
  if (pending === "pending") {
    const result = await issueFirstCode(d.pool(s), s, initial, d.firstMail?.());
    return go("/dang-nhap?xacnhan=" + result, [drop(cookieNames.login), setCookie(initialCookie, initial, 600)]);
  }
  if (pending !== "regular") return failed("khong-duoc");
  const token = newToken();
  const made = await d.pool(s).query("select authn.login_finish($1,$2,$3,$4) ok", [
    who.sub,
    who.email,
    digest(token),
    deviceLabel(req.headers.get("user-agent")),
  ]);
  if (!made.rows[0]?.ok) return failed("khong-duoc");
  // Trình duyệt chỉ giữ một phiên: đóng phiên cũ đang nằm trong cookie, nếu còn sống.
  const old = readCookie(req.headers.get("cookie"), cookieNames.session);
  if (old) await bound(d.pool(s), old, (db) => db.query("select authn.sign_out(null,false)")).catch(() => undefined);
  return go(returnPath(login.back), [drop(cookieNames.login), keep(token)]);
}

const code = z.strictObject({ code: z.string().trim().min(6).max(80) });
const inputs = {
  logout: z.strictObject({ sid: z.uuid().optional(), all: z.boolean().optional() }).refine((c) => !c.sid || !c.all),
  role: z.strictObject({ role: z.enum(positions) }),
  factor: z.strictObject({}),
  "factor-on": code,
  confirm: code,
  people: peopleCommand,
  approvals: workCommand,
};
type Action = keyof typeof inputs;
type Command = { [A in Action]: { action: A; data: z.infer<(typeof inputs)[A]> } }[Action];
async function command(req: Request, action: Action) {
  let raw: unknown;
  try {
    raw = JSON.parse(await text(req));
  } catch {
    return;
  }
  const { data } = inputs[action].safeParse(raw);
  return data && ({ action, data } as Command);
}

async function view(db: PoolClient, action: string) {
  if (action === "me") {
    const { rows } = await db.query("select * from authn.sessions()");
    const mine = me.parse(await readMe(db));
    return reply({ me: mine, devices: z.array(device).parse(rows), waiting: await readWaiting(db) });
  }
  if (action === "approvals") {
    const rows = async (sql: string) => (await db.query(sql)).rows;
    return reply(
      work.parse({
        role: (await readMe(db)).role,
        now: (await rows("select clock_timestamp() now"))[0].now,
        inbox: await rows("select * from sys.inbox()"),
        sent: await rows("select * from sys.sent()"),
        delegations: await rows("select * from sys.delegations_list()"),
        choices: await rows("select * from sys.delegate_choices()"),
      }),
    );
  }
  if ((await readMe(db)).role !== "admin") return refuse("FORBIDDEN");
  return reply({
    people: z.array(person).parse((await db.query("select p.*,f.invitation from sys.people_list() p left join authn.first_status() f using(id)")).rows),
    teams: z.array(team).parse((await db.query("select * from sys.teams_list()")).rows),
    holidays: z.array(z.string()).parse((await db.query("select day from sys.holidays_list()")).rows.map((x) => x.day)),
  });
}

async function renew(db: PoolClient, role: string | null, confirm: boolean) {
  const token = newToken();
  const { rows } = await db.query("select authn.renew($1,$2,$3) ok", [digest(token), role, confirm]);
  return rows[0].ok ? token : undefined;
}
async function beginFactor(db: PoolClient, s: Settings) {
  if (!s.key) return refuse("UNAVAILABLE");
  const m = await readMe(db);
  if (!["admin", "director"].includes(m.role) || m.factor) return refuse("FORBIDDEN");
  // Ai cầm được một phiên cũ cũng không tự gắn được mã của mình.
  if (!m.fresh) return refuse("RELOGIN");
  const secret = generateSecret();
  await db.query(
    "insert into authn.factor(actor,cipher,key_version,active) values($1,$2,$3,false) on conflict(actor) do update set cipher=excluded.cipher,key_version=excluded.key_version,last_step=-1,attempts=0,reset_at=now() where not factor.active",
    [m.actor, seal(s.key, "totp:" + m.actor, secret), keyVersion],
  );
  return reply({ secret, uri: generateURI({ issuer: "VinaKIN CRM", label: m.name, secret }) });
}
async function finishFactor(db: PoolClient, s: Settings, given: string) {
  const m = await readMe(db);
  if (m.factor || !m.fresh) return refuse(m.factor ? "FORBIDDEN" : "RELOGIN");
  if (!(await totp(db, m.actor, given, s.key && keyService(s.key)))) return refuse("CODE");
  await db.query("update authn.factor set active=true where actor=$1", [m.actor]);
  await db.query("delete from authn.recovery where actor=$1", [m.actor]);
  const spare = Array.from({ length: 8 }, () => randomBytes(20).toString("hex"));
  for (const x of spare) await db.query("insert into authn.recovery values($1,$2)", [m.actor, hash(x)]);
  await db.query("select authn.note_factor('on')");
  const token = await renew(db, null, true);
  return token ? reply({ recovery: spare.map((x) => x.match(/.{5}/g)!.join("-")), csrf: csrf(token) }, 200, [keep(token)]) : refuse("NO_SESSION");
}
async function confirm(db: PoolClient, s: Settings, given: string) {
  const m = await readMe(db);
  if (!m.factor) return refuse("CODE");
  const spare = given.toLowerCase().replaceAll("-", "");
  if (/^[0-9a-f]{40}$/.test(spare)) {
    if (!(await recover(db, m.actor, spare))) return refuse("CODE");
    await db.query("select authn.note_factor('recovery')");
  } else if (!(await totp(db, m.actor, given, s.key && keyService(s.key)))) {
    // Trả lời chứ không ném lỗi: bộ đếm lần sai phải được ghi lại.
    await db.query("select authn.note_factor('wrong')");
    return refuse("CODE");
  }
  const token = await renew(db, null, true);
  return token ? reply({ ok: true, csrf: csrf(token) }, 200, [keep(token)]) : refuse("NO_SESSION");
}
// PENDING, open, approved, rejected cũng là xong việc: trình duyệt cần biết để báo đúng.
const settled = ["ok", "PENDING", "open", "approved", "rejected"];
const answer = (r: string) => (settled.includes(r) ? reply({ ok: true, result: r }) : refuse(r));
async function approvals(db: PoolClient, c: z.infer<typeof workCommand>) {
  const { rows } =
    c.op === "decide"
      ? await db.query("select sys.settle($1,$2,$3,$4) r", [c.id, c.step, c.accept, c.reason])
      : c.op === "delegate"
        ? await db.query("select sys.delegate_add($1,$2,$3,$4,$5) r", [c.to, c.kinds, c.starts, c.ends, c.reason])
        : await db.query(c.op === "stop" ? "select sys.delegate_stop($1) r" : "select sys.withdraw($1) r", [c.id]);
  return answer(rows[0].r);
}
async function people(db: PoolClient, c: z.infer<typeof peopleCommand>) {
  const { rows } =
    c.op === "invite"
      ? await db.query("select authn.first_requeue($1,$2) r", [c.id, c.version])
      : c.op === "team"
      ? await db.query("select sys.team_add($1) r", [c.name])
      : c.op === "holiday"
        ? await db.query("select sys.holiday_set($1,$2) r", [c.day, c.off])
      : c.op === "save"
        ? await db.query("select sys.person_save($1,$2,$3,$4,$5,$6,$7,$8) r", [
            c.id,
            c.version,
            c.name,
            c.email,
            c.kind,
            c.showroom,
            c.leaves,
            JSON.stringify(c.roles),
          ])
        : c.op === "state"
          ? await db.query("select sys.person_state($1,$2,$3,$4) r", [c.id, c.version, c.status, c.reason])
          : await db.query("select sys.person_reset($1,$2,$3,$4) r", [c.id, c.version, c.what, c.reason]);
  return answer(rows[0].r);
}

async function write(db: PoolClient, s: Settings, c: Command) {
  if (c.action === "logout") {
    const here = (await db.query("select sid from authn.sessions() where here")).rows[0]?.sid;
    await db.query("select authn.sign_out($1,$2)", [c.data.sid ?? null, c.data.all ?? false]);
    return reply({ ok: true }, 200, !c.data.sid || c.data.sid === here ? [drop(cookieNames.session)] : []);
  }
  if (c.action === "role") {
    const token = await renew(db, c.data.role, false);
    return token ? reply({ ok: true }, 200, [keep(token)]) : refuse("FORBIDDEN");
  }
  if (c.action === "factor") return beginFactor(db, s);
  if (c.action === "confirm") return confirm(db, s, c.data.code);
  if (c.action === "factor-on") return finishFactor(db, s, c.data.code);
  return c.action === "approvals" ? approvals(db, c.data) : people(db, c.data);
}

async function finishFirst(req: Request, d: Deps, s: Settings, resend: boolean) {
  const browser = readCookie(req.headers.get("cookie"), initialCookie);
  if (!browser || forged(req, browser, s.origin)) return refuse("STALE_PAGE");
  if (!(await d.allow(s, "first:" + digest(browser).toString("hex"), 12))) return refuse("RATE_LIMITED");
  if (resend) {
    const result = await issueFirstCode(d.pool(s), s, browser, d.firstMail?.());
    return reply({ result }, result === "sent" ? 200 : result === "wait" ? 429 : 400);
  }
  let raw: unknown;
  try { raw = JSON.parse(await text(req)); } catch { return refuse("INVALID"); }
  const parsed = z.strictObject({ code: z.string().regex(/^[0-9]{6}$/) }).safeParse(raw);
  if (!parsed.success || !s.key) return refuse("INVALID");
  const token = newToken();
  const result = (await d.pool(s).query("select authn.first_verify($1,$2,$3,$4) result", [
    digest(browser), firstProof(s.key, browser, parsed.data.code), digest(token),
    deviceLabel(req.headers.get("user-agent")),
  ])).rows[0]?.result;
  if (typeof result !== "string" || !result.startsWith("/")) return reply({ result }, 400);
  const old = readCookie(req.headers.get("cookie"), cookieNames.session);
  if (old) await bound(d.pool(s), old, (db) => db.query("select authn.sign_out(null,false)")).catch(() => undefined);
  return reply({ back: returnPath(result) }, 200, [drop(initialCookie), keep(token)]);
}

const reads = ["me", "people", "approvals"];
export function authHandler(d: Deps) {
  return async function handle(req: Request) {
    if (!webLogin()) return new Response(null, { status: 404, headers: base });
    const s = d.settings();
    const action = new URL(req.url).pathname.split("/").pop() ?? "";
    const page = (action === "start" && req.method === "POST") || (action === "callback" && req.method === "GET");
    if (!s) return page ? failed("loi") : refuse("UNAVAILABLE");
    try {
      if ((action === "first-send" || action === "first-verify") && req.method === "POST")
        return await finishFirst(req, d, s, action === "first-send");
      if (page) return await (action === "start" ? start : finish)(req, d, s);
      if (!(isWrite(req) ? req.method === "POST" && Object.hasOwn(inputs, action) : reads.includes(action)))
        return new Response(null, { status: 404, headers: base });
      const token = readCookie(req.headers.get("cookie"), cookieNames.session);
      if (!token) return refuse("NO_SESSION");
      if (forged(req, token, s.origin)) return refuse("STALE_PAGE");
      if (!(await d.allow(s, "auth:" + digest(token).toString("hex"), 60))) return refuse("RATE_LIMITED");
      if (!isWrite(req)) return await bound(d.pool(s), token, (db) => view(db, action));
      const c = await command(req, action as Action);
      if (!c) return refuse(inputs[action as Action] === code ? "CODE" : "INVALID");
      const response = await bound(d.pool(s), token, (db) => write(db, s, c));
      if (response.ok && (c.action === "people" || c.action === "approvals")) {
        await sendNextInvitation(d.pool(s), s, d.firstMail?.()).catch(() => console.warn("crm.first_mail_unavailable"));
      }
      return response;
    } catch (e) {
      // Không xóa cookie ở đây: một thẻ khác có thể vừa đổi sang mã phiên mới.
      if (e instanceof Error && e.message === "Unauthorized") return refuse("NO_SESSION");
      console.warn("crm.auth_unavailable");
      return page ? failed("loi") : refuse("UNAVAILABLE");
    }
  };
}

// Kết nối này tạo được phiên cho bất kỳ ai, nên login phải thuộc đúng một nhóm crm_login. Đặt nhầm login khác thì từ chối chạy.
const safeRole = `select current_user='crm_login' and not rolsuper and not rolbypassrls and not exists(
 select from pg_roles g where g.rolname in ('crm_runtime','crm_delivery','crm_flow','cost_reader','crm_intake','crm_web','crm_data','crm_identity')
 and pg_has_role(session_user,g.oid,'member')) ok from pg_roles where rolname=session_user`;
export async function checkLogin(db: Pick<PoolClient, "query">) {
  if (!(await db.query(safeRole)).rows[0]?.ok) throw Error("Unsafe database role");
}
let shared: Pool | undefined;
export const loginPool = (s: Settings) =>
  (shared ??= new Pool({
    connectionString: s.database,
    max: 4,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
    idle_in_transaction_session_timeout: 10000,
    verify: (client, done) => void checkLogin(client).then(() => done(), done),
  }).on("error", () => console.warn("crm.auth_database_lost")));
export const liveDeps = (allow: Deps["allow"]): Deps => ({ settings, provider: google, pool: loginPool, allow, firstMail: firstTransport });
