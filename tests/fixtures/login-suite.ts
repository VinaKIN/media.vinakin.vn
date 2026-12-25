// Đăng nhập web: luật ở cơ sở dữ liệu. Chạy trên PGlite trong npm test và trên PostgreSQL thật trong integration.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID as uuid } from "node:crypto";
import type { TestContext } from "node:test";
import type { Pool, PoolClient } from "pg";
import { transaction, type Identity } from "../../lib/crm/security";

export type LoginEnv = {
  admin: { query(sql: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }> };
  runtime: Pool;
  login: Pool;
};
export const digest = (value: string) => createHash("sha256").update(value).digest();

const fresh = () => randomBytes(32).toString("base64url");

async function run<T>(pool: Pool, work: (c: PoolClient) => Promise<T>) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    const result = await work(c);
    await c.query("commit");
    return result;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}

export function loginKit({ admin, runtime, login }: LoginEnv) {
  const one = async (sql: string, values: unknown[] = []) => (await admin.query(sql, values)).rows[0];
  const bind = (c: PoolClient, token: string) =>
    c.query("select crm.bind_web_session($1) ok", [digest(token)]).then((r) => r.rows[0].ok as boolean);
  // Một lần gọi của phiên web, bằng tài khoản DB của phần đăng nhập hoặc của ứng dụng.
  const as = <T>(token: string, work: (c: PoolClient) => Promise<T>, pool = login) =>
    run(pool, async (c) => {
      if (!(await bind(c, token))) throw Error("NO_SESSION");
      return work(c);
    });
  const alive = (token: string, pool = runtime) => run(pool, (c) => bind(c, token));
  const signIn = async (sub: string, mail: string) => {
    const token = fresh();
    const r = await run(login, (c) =>
      c.query("select authn.login_finish($1,$2,$3,$4) ok", [sub, mail, digest(token), "Chrome trên Windows"]),
    );
    return r.rows[0].ok ? token : undefined;
  };
  const value = async (token: string, sql: string, values: unknown[] = []) =>
    Object.values((await as(token, (c) => c.query(sql, values))).rows[0])[0];
  const confirm = async (token: string) => {
    const next = fresh();
    assert.equal(await value(token, "select authn.renew($1,null,true)", [digest(next)]), true);
    return next;
  };
  const people = async (token: string) => (await as(token, (c) => c.query("select * from sys.people_list()"))).rows;
  const save = (token: string, p: { id?: string; version?: number; name?: string; email: string; kind?: string; leaves?: Date; roles: unknown }) =>
    value(token, "select sys.person_save($1,$2,$3,$4,$5,null,$6,$7)", [
      p.id ?? null,
      p.version ?? null,
      p.name ?? "Người giả định",
      p.email,
      p.kind ?? "staff",
      p.leaves ?? null,
      JSON.stringify(p.roles),
    ]);
  const state = (token: string, id: string, version: number, status: string, why = "Kiểm thử") =>
    value(token, "select sys.person_state($1,$2,$3,$4)", [id, version, status, why]);
  return { one, as, bind, alive, signIn, value, confirm, people, save, state, run };
}

export async function loginSuite(t: TestContext, env: LoginEnv) {
  const { admin, runtime, login } = env;
  const k = loginKit(env);
  const tenant = uuid();
  const mail = (name: string) => name + "." + tenant.slice(0, 8) + "@example.test";
  const last = () => k.one("select event,outcome from authn.login_events order by id desc limit 1");
  let boss = "",
    team = "";

  await t.test("người quản trị đầu tiên chỉ tạo được một lần, không ai của ứng dụng gọi được", async () => {
    await assert.rejects(k.run(login, (c) => c.query("select sys.first_admin($1,$2,'X')", [tenant, mail("x")])), { code: "42501" });
    await admin.query("select sys.first_admin($1,$2,'Quản trị giả định')", [tenant, mail("admin").toUpperCase()]);
    await assert.rejects(admin.query("select sys.first_admin($1,$2,'X')", [uuid(), mail("x")]), /already exists/);
  });

  await t.test("chưa được tạo thì không vào; lần đầu gắn theo email, sau đó chỉ theo mã Google", async () => {
    assert.equal(await k.signIn("g-la", mail("la")), undefined);
    assert.deepEqual(await last(), { event: "login", outcome: "unknown" });
    boss = (await k.signIn("g-admin", mail("admin")))!;
    assert.ok(boss);
    // Đổi email ở Google không ảnh hưởng.
    assert.ok(await k.signIn("g-admin", mail("ten.moi")));
    // Email cấp lại cho người khác: không vào được hồ sơ cũ.
    assert.equal(await k.signIn("g-nguoi-khac", mail("admin")), undefined);
    assert.deepEqual(await last(), { event: "login", outcome: "other_account" });
  });

  await t.test("việc nhạy cảm cần xác nhận trong 10 phút; mã phiên đổi sau khi xác nhận", async () => {
    assert.equal(await k.value(boss, "select sys.team_add('Đội A')"), "REAUTH_REQUIRED");
    assert.equal(await k.save(boss, { email: mail("a"), roles: [{ role: "director" }] }), "REAUTH_REQUIRED");
    const next = await k.confirm(boss);
    assert.equal(await k.alive(boss), false);
    boss = next;
    assert.equal(await k.value(boss, "select sys.team_add('Đội A')"), "ok");
    assert.equal(await k.value(boss, "select sys.team_add(' đội a ')"), "NAME_TAKEN");
    team = String((await k.as(boss, (c) => c.query("select id from sys.teams_list()"))).rows[0].id);
    await admin.query("update crm.sessions set confirmed_at=now()-interval '10 minutes 1 second' where digest=$1", [digest(boss)]);
    assert.equal(await k.value(boss, "select sys.team_add('Đội B')"), "REAUTH_REQUIRED");
    boss = await k.confirm(boss);
  });

  await t.test("tạo người: vai trò sai, đội lạ, email trùng đều bị từ chối", async () => {
    const bad: unknown[] = [
      [],
      {},
      [{ role: "dealer" }],
      [{ role: "marketing" }],
      [{ role: "warehouse", team }],
      [{ role: "sale" }],
      [{ role: "director", team }],
      [{ role: "sale", team: uuid() }],
      [{ role: "director" }, { role: "director" }],
      [{ role: "admin" }],
      [{ role: "admin" }, { role: "director" }],
    ];
    for (const roles of bad) assert.equal(await k.save(boss, { email: mail("sai"), roles }), "ROLES", JSON.stringify(roles));
    assert.equal(await k.save(boss, { email: mail("sai"), kind: "admin", roles: [{ role: "director" }] }), "ROLES");
    const sale = { email: mail("sale"), roles: [{ role: "sale", team }] };
    assert.equal(await k.save(boss, sale), "ok");
    assert.equal(await k.save(boss, sale), "EMAIL_TAKEN");
    assert.equal(await k.save(boss, { email: mail("gd"), roles: [{ role: "director" }, { role: "manager", team }] }), "ok");
    assert.equal(await k.save(boss, { email: mail("admin2"), kind: "admin", roles: [{ role: "admin" }] }), "ok");
    // Ràng buộc nằm ở DB, không chỉ ở hàm.
    const second = await k.one("select actor from sys.people where email=$1", [mail("admin2")]);
    await assert.rejects(admin.query("insert into crm.role_contexts values($1,$2,'director',null,null,true)", [tenant, second.actor]), { code: "23514" });
    await assert.rejects(
      admin.query("insert into crm.grants(tenant,actor,position,resource,op,reviewed) values($1,$2,'admin','customer','read',true)", [tenant, second.actor]),
      { code: "23514" },
    );
  });

  await t.test("tài khoản DB không có phiên thấy 0 dòng, không chạm được bảng đăng nhập", async () => {
    for (const table of ["sys.people", "sys.teams", "authn.logins", "authn.login_events", "authn.factor", "authn.recovery", "crm.sessions", "crm.members"])
      await assert.rejects(k.run(runtime, (c) => c.query("select 1 from " + table)), { code: "42501" }, table);
    for (const table of ["sys.people", "sys.teams", "authn.logins", "authn.login_events", "crm.sessions", "crm.members", "crm.records", "crm.customer_profiles"])
      await assert.rejects(k.run(login, (c) => c.query("select 1 from " + table)), { code: "42501" }, table);
    for (const sql of ["authn.login_finish('a','b',null,'c')", "authn.renew(null,null,true)", "sys.people_list()"])
      await assert.rejects(k.run(runtime, (c) => c.query("select " + sql)), { code: "42501" }, sql);
    for (const sql of ["sys.set_roles(null,null,null)", "authn.current_session()", "sys.first_admin(null,null,null)"])
      await assert.rejects(k.run(login, (c) => c.query("select " + sql)), { code: "42501" }, sql);
    const none = await k.run(login, async (c) => [
      (await c.query("select * from authn.me()")).rowCount,
      (await c.query("select * from authn.sessions()")).rowCount,
      (await c.query("select * from sys.people_list()")).rowCount,
      (await c.query("select * from authn.factor")).rowCount,
      (await c.query("select sys.team_add('X') s")).rows[0].s,
      (await c.query("select authn.sign_out(null,true) s")).rows[0].s,
    ]);
    assert.deepEqual(none, [0, 0, 0, 0, "FORBIDDEN", false]);
  });

  await t.test("tài khoản quản trị thấy 0 dòng ở mọi bảng nghiệp vụ", async () => {
    await admin.query("alter table crm.records disable trigger user");
    await admin.query("insert into crm.records(tenant,resource,title) values($1,'customer','Khách giả định')", [tenant]);
    await admin.query("alter table crm.records enable trigger user");
    const tables = (
      await admin.query(
        "select c.oid::regclass::text name from pg_class c where c.relkind='r' and c.relnamespace in ('crm'::regnamespace,'work'::regnamespace,'work_private'::regnamespace) and has_any_column_privilege('crm_runtime',c.oid,'select') order by 1",
      )
    ).rows.map((r) => String(r.name));
    assert.ok(tables.length > 15);
    for (const name of tables) {
      const columns = (
        await admin.query(
          "select quote_ident(attname) n from pg_attribute where attrelid=$1::regclass and attnum>0 and not attisdropped and has_column_privilege('crm_runtime',attrelid,attnum,'select')",
          [name],
        )
      ).rows.map((r) => r.n);
      const rows = await k.as(boss, (c) => c.query(`select ${columns.join()} from ${name}`), runtime);
      assert.equal(rows.rowCount, 0, name);
    }
  });

  await t.test("không tự sửa mình; người thường không quản lý được ai; hai người sửa cùng lúc", async () => {
    const mine = (await k.people(boss)).find((p) => p.mine)!;
    assert.equal(await k.state(boss, mine.id, mine.version, "locked"), "SELF");
    assert.equal(await k.save(boss, { id: mine.id, version: mine.version, email: mail("admin"), kind: "admin", roles: [{ role: "admin" }] }), "SELF");
    const sale = (await k.signIn("g-sale", mail("sale")))!;
    const target = (await k.people(boss)).find((p) => p.email === mail("gd"))!;
    assert.deepEqual(await k.people(sale), []);
    assert.equal(await k.state(await k.confirm(sale), target.id, target.version, "locked"), "FORBIDDEN");
    const edit = { id: target.id, version: target.version, email: mail("gd"), name: "Giám đốc giả định", roles: [{ role: "director" }, { role: "manager", team }] };
    assert.equal(await k.save(boss, edit), "ok");
    assert.equal(await k.save(boss, edit), "CONFLICT");
    assert.equal(await k.state(boss, target.id, target.version + 1, "locked", " "), "REASON");
    assert.equal(await k.state(boss, uuid(), 1, "locked"), "NOT_FOUND");
  });

  await t.test("khóa thì mọi máy mất phiên ngay; mở lại không làm phiên cũ sống lại", async () => {
    const [phone, desk] = [(await k.signIn("g-sale", mail("sale")))!, (await k.signIn("g-sale", mail("sale")))!];
    assert.deepEqual([await k.alive(phone), await k.alive(desk)], [true, true]);
    let p = (await k.people(boss)).find((x) => x.email === mail("sale"))!;
    assert.equal(await k.state(boss, p.id, p.version, "locked"), "ok");
    assert.deepEqual([await k.alive(phone), await k.alive(desk)], [false, false]);
    assert.equal(await k.signIn("g-sale", mail("sale")), undefined);
    assert.deepEqual(await last(), { event: "login", outcome: "locked" });
    p = (await k.people(boss)).find((x) => x.email === mail("sale"))!;
    assert.equal(await k.state(boss, p.id, p.version, "active"), "ok");
    assert.equal(await k.alive(phone), false);
    assert.ok(await k.signIn("g-sale", mail("sale")));
  });

  await t.test("tới giờ nghỉ đã đặt thì bị từ chối, không cần chạy nền", async () => {
    const token = (await k.signIn("g-sale", mail("sale")))!;
    await admin.query("update sys.people set leaves_at=clock_timestamp()+interval '1 hour' where email=$1", [mail("sale")]);
    assert.equal(await k.alive(token), true);
    await admin.query("update sys.people set leaves_at=clock_timestamp() where email=$1", [mail("sale")]);
    assert.equal(await k.alive(token), false);
    assert.equal(await k.signIn("g-sale", mail("sale")), undefined);
    assert.deepEqual(await last(), { event: "login", outcome: "left" });
    // Phiên theo chứng chỉ thiết bị của chính người đó cũng dừng.
    const { actor } = await k.one("select actor from sys.people where email=$1", [mail("sale")]);
    const device: Identity = { sid: uuid(), sub: String(actor), cnf: { "x5t#S256": uuid() + uuid() }, iat: 0, exp: 0, nbf: 0 };
    await admin.query("insert into crm.sessions(sid,tenant,actor,device,expires,selected_role) values($1,$2,$3,$4,now()+interval '1 hour','sale')", [device.sid, tenant, actor, device.cnf["x5t#S256"]]);
    await assert.rejects(transaction(runtime, device, async () => 1), /Unauthorized/);
    await admin.query("update sys.people set leaves_at=null where email=$1", [mail("sale")]);
    assert.equal(await transaction(runtime, device, async () => 1), 1);
  });

  await t.test("bỏ giờ nghỉ đã qua không làm phiên cũ sống lại; đổi email để lại dấu riêng", async () => {
    const token = (await k.signIn("g-sale", mail("sale")))!;
    await admin.query("update sys.people set leaves_at=clock_timestamp()-interval '1 minute' where email=$1", [mail("sale")]);
    let p = (await k.people(boss)).find((x) => x.email === mail("sale"))!;
    const edit = { id: p.id, email: mail("sale"), roles: [{ role: "sale", team }] };
    assert.equal(await k.save(boss, { ...edit, version: p.version }), "ok");
    assert.equal(await k.alive(token), false);
    assert.ok(await k.signIn("g-sale", mail("sale")));
    const events = async () => (await admin.query("select event,outcome from authn.login_events where actor=$1 and by_actor is not null order by id desc limit 2", [p.id])).rows;
    assert.ok((await events()).every((e) => e.event !== "person_email"));
    p = (await k.people(boss)).find((x) => x.id === p.id)!;
    assert.equal(await k.save(boss, { ...edit, version: p.version, email: mail("sale.moi") }), "ok");
    assert.deepEqual((await events())[1], { event: "person_email", outcome: "unlinked" });
    // Tài khoản Google đi theo email: đổi email thì phải đăng nhập lại bằng email mới.
    assert.equal(await k.signIn("g-sale", mail("sale")), undefined);
    assert.ok(await k.signIn("g-sale", mail("sale.moi")));
    p = (await k.people(boss)).find((x) => x.id === p.id)!;
    assert.equal(await k.value(boss, "select sys.person_reset($1,$2,'google','Đổi tài khoản')", [p.id, p.version]), "ok");
    p = (await k.people(boss)).find((x) => x.id === p.id)!;
    assert.equal(await k.save(boss, { ...edit, version: p.version }), "ok");
    assert.deepEqual((await events())[1], { event: "person_email", outcome: "next_login" });
    assert.ok(await k.signIn("g-sale", mail("sale")));
  });

  await t.test("nghỉ hẳn: email cấp cho người mới không mở được hồ sơ cũ", async () => {
    assert.equal(await k.save(boss, { email: mail("cap.lai"), roles: [{ role: "warehouse" }] }), "ok");
    assert.ok(await k.signIn("g-cu", mail("cap.lai")));
    const old = (await k.people(boss)).find((x) => x.email === mail("cap.lai"))!;
    assert.equal(await k.state(boss, old.id, old.version, "left"), "ok");
    assert.equal(await k.signIn("g-moi", mail("cap.lai")), undefined);
    assert.equal(await k.save(boss, { email: mail("cap.lai"), roles: [{ role: "sale", team }] }), "ok");
    const token = (await k.signIn("g-moi", mail("cap.lai")))!;
    const me = (await k.as(token, (c) => c.query("select actor,role from authn.me()"))).rows[0];
    assert.notEqual(me.actor, old.id);
    assert.equal(me.role, "sale");
    assert.equal(await k.signIn("g-cu", mail("cap.lai")), undefined);
    assert.equal(await k.state(boss, old.id, old.version + 1, "active"), "EMAIL_TAKEN");
  });

  await t.test("12 giờ không dùng, đủ 7 ngày, và giờ dùng cuối", async () => {
    const token = (await k.signIn("g-sale", mail("sale")))!;
    const age = (column: string, gap: string) =>
      admin.query(`update crm.sessions set ${column}=clock_timestamp()+$2::interval where digest=$1`, [digest(token), gap]);
    await age("seen", "-11 hours -59 minutes");
    assert.equal(await k.alive(token), true);
    const moved = await k.one("select seen>clock_timestamp()-interval '1 minute' ok from crm.sessions where digest=$1", [digest(token)]);
    assert.equal(moved.ok, true);
    await age("seen", "-3 minutes");
    await k.alive(token);
    const kept = await k.one("select seen<clock_timestamp()-interval '2 minutes' ok from crm.sessions where digest=$1", [digest(token)]);
    assert.equal(kept.ok, true);
    await age("seen", "-12 hours");
    assert.equal(await k.alive(token), false);
    await age("seen", "0");
    const left = await k.one("select expires between clock_timestamp()+interval '6 days 23 hours' and clock_timestamp()+interval '7 days' ok from crm.sessions where digest=$1", [digest(token)]);
    assert.equal(left.ok, true);
    await age("expires", "0");
    assert.equal(await k.alive(token), false);
  });

  await t.test("mỗi lúc một vai trò; đổi vai trò đổi mã phiên và bỏ xác nhận", async () => {
    const first = await k.confirm((await k.signIn("g-gd", mail("gd")))!);
    const me = (token: string) => k.as(token, (c) => c.query("select role,roles,confirmed,factor,fresh from authn.me()")).then((r) => r.rows[0]);
    assert.deepEqual(await me(first), { role: "director", roles: ["director", "manager"], confirmed: true, factor: false, fresh: true });
    const second = uuid();
    assert.equal(await k.value(first, "select authn.renew($1,'sale',false)", [digest(second)]), false);
    assert.equal(await k.value(first, "select authn.renew($1,'manager',false)", [digest(second)]), true);
    assert.equal(await k.alive(first), false);
    assert.deepEqual(await me(second), { role: "manager", roles: ["director", "manager"], confirmed: false, factor: false, fresh: true });
    const identity = await k.as(second, (c) => c.query("select position,team from crm.identity()"), runtime);
    assert.deepEqual(identity.rows, [{ position: "manager", team }]);
    // Lần sau vào lại đúng vai trò đang dùng dở. Bỏ vai trò thì phiên đang dùng mất ngay.
    assert.equal((await me((await k.signIn("g-gd", mail("gd")))!)).role, "manager");
    const p = (await k.people(boss)).find((x) => x.email === mail("gd"))!;
    assert.equal(await k.save(boss, { id: p.id, version: p.version, email: p.email, roles: [{ role: "director" }] }), "ok");
    assert.equal(await k.alive(second), false);
    assert.equal((await me((await k.signIn("g-gd", mail("gd")))!)).role, "director");
  });

  await t.test("danh sách máy, đăng xuất một máy và mọi máy; không đụng máy của người khác", async () => {
    await admin.query("update crm.sessions set revoked=true where actor=(select actor from sys.people where email=$1)", [mail("gd")]);
    const [a, b, c] = [(await k.signIn("g-gd", mail("gd")))!, (await k.signIn("g-gd", mail("gd")))!, (await k.signIn("g-gd", mail("gd")))!];
    const list = (await k.as(a, (x) => x.query("select * from authn.sessions()"))).rows;
    assert.equal(list.length, 3);
    assert.equal(list.filter((x) => x.here).length, 1);
    assert.equal(list[0].device, "Chrome trên Windows");
    const foreign = await k.one("select sid from crm.sessions where digest=$1", [digest(boss)]);
    assert.equal(await k.value(a, "select authn.sign_out($1,false)", [foreign.sid]), false);
    assert.equal(await k.alive(boss), true);
    const target = await k.one("select sid from crm.sessions where digest=$1", [digest(b)]);
    assert.equal(await k.value(a, "select authn.sign_out($1,false)", [target.sid]), true);
    assert.deepEqual([await k.alive(a), await k.alive(b), await k.alive(c)], [true, false, true]);
    assert.equal(await k.value(a, "select authn.sign_out(null,false)"), true);
    assert.deepEqual([await k.alive(a), await k.alive(c)], [false, true]);
    const d = (await k.signIn("g-gd", mail("gd")))!;
    assert.equal(await k.value(d, "select authn.sign_out(null,true)"), true);
    assert.deepEqual([await k.alive(c), await k.alive(d)], [false, false]);
  });

  await t.test("lần đăng nhập đang dở: đúng trình duyệt, một lần, 10 phút", async () => {
    const begin = (state: string, browser: string) =>
      k.run(login, (c) => c.query("select authn.login_begin($1,$2,$3,$4,'/crm/workspace')", [digest(state), digest(browser), "n".repeat(43), "v".repeat(43)]));
    const take = (state: string, browser: string) =>
      k.run(login, (c) => c.query("select * from authn.login_take($1,$2)", [digest(state), digest(browser)])).then((r) => r.rows.length);
    await begin("s1", "b1");
    assert.equal(await take("s1", "b2"), 0);
    assert.equal(await take("s1", "b1"), 1);
    assert.equal(await take("s1", "b1"), 0);
    await begin("s2", "b2");
    await admin.query("update authn.logins set expires=clock_timestamp() where state=$1", [digest("s2")]);
    assert.equal(await take("s2", "b2"), 0);
    await begin("s3", "b3");
    assert.equal((await k.one("select count(*)::int n from authn.logins where state=$1", [digest("s2")])).n, 0);
  });

  await t.test("mã 6 số: chỉ dòng của chính mình; quản trị đặt lại thì mất phiên", async () => {
    const token = (await k.signIn("g-gd", mail("gd")))!;
    const actor = (await k.as(token, (c) => c.query("select actor from authn.me()"))).rows[0].actor;
    const other = await k.one("select actor from sys.people where email=$1", [mail("sale")]);
    await admin.query("insert into authn.factor(actor,cipher,key_version) values($1,$2,'v1')", [other.actor, Buffer.alloc(32)]);
    await k.as(token, (c) => c.query("insert into authn.factor(actor,cipher,key_version) values($1,$2,'v1')", [actor, Buffer.alloc(32)]));
    assert.deepEqual((await k.as(token, (c) => c.query("select actor from authn.factor"))).rows, [{ actor }]);
    assert.equal((await k.as(token, (c) => c.query("update authn.factor set attempts=0"))).rowCount, 1);
    await assert.rejects(k.as(token, (c) => c.query("insert into authn.recovery values($1,$2)", [other.actor, Buffer.alloc(32)])), { code: "42501" });
    const p = (await k.people(boss)).find((x) => x.id === actor)!;
    assert.equal(p.factor, true);
    assert.equal(await k.value(boss, "select sys.person_reset($1,$2,'factor','Mất điện thoại')", [p.id, p.version]), "ok");
    assert.equal(await k.alive(token), false);
    assert.equal((await k.one("select count(*)::int n from authn.factor where actor=$1", [actor])).n, 0);
  });

  await t.test("nhật ký chỉ thêm, không có email", async () => {
    for (const sql of ["update authn.login_events set outcome='x'", "delete from authn.login_events", "truncate authn.login_events"])
      await assert.rejects(admin.query(sql), /append only/);
    const hit = await k.one("select count(*)::int n from authn.login_events e where position('@' in e::text)>0");
    assert.equal(hit.n, 0);
  });
}
