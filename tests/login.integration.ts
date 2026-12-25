// Đăng nhập web trên PostgreSQL thật: cùng bộ luật với npm test, thêm các tình huống hai việc cùng lúc.
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { Client, Pool } from "pg";
import { failure, records } from "../lib/crm/records";
import { webTransaction } from "../modules/identity/server/session";
import { digest, loginKit, loginSuite } from "./fixtures/login-suite";
import { rightsSuite } from "./fixtures/rights-suite";

test("đăng nhập web với PostgreSQL thật", async (t) => {
  const connectionString = process.env.TEST_PG_URL;
  if (!connectionString || !["127.0.0.1", "localhost"].includes(new URL(connectionString).hostname))
    throw Error("TEST_PG_URL must point to a local disposable service");
  const root = new Client({ connectionString });
  await root.connect();
  const names: string[] = [],
    logins: string[] = [],
    pools: Pool[] = [];
  t.after(async () => {
    await Promise.all(pools.map((p) => p.end()));
    for (const name of names) await root.query("drop database " + name);
    if (logins.length) await root.query("drop role " + logins.join(","));
    await root.end();
  });
  async function database() {
    const name = "vk_test_" + uuid().replaceAll("-", "");
    await root.query("create database " + name);
    names.push(name);
    const url = new URL(connectionString!);
    url.pathname = "/" + name;
    const open = (href: string, options?: string) => {
      const pool = new Pool({ connectionString: href, max: 8, options });
      pool.on("error", () => undefined);
      pools.push(pool);
      return pool;
    };
    const admin = open(url.href);
    for (const file of readdirSync("db").sort()) {
      const c = await admin.connect();
      try {
        await c.query(readFileSync("db/" + file, "utf8"));
      } finally {
        c.release();
      }
    }
    const as = async (group: string) => {
      const target = new URL(url);
      target.username = name + "_" + group;
      target.password = uuid();
      await root.query(`create role ${target.username} login nosuperuser nobypassrls in role ${group} password '${target.password}'`);
      logins.push(target.username);
      return open(target.href, "-c role=" + group);
    };
    return { admin, runtime: await as("crm_runtime"), login: await as("crm_login") };
  }

  await t.test("bộ luật chung", async (s) => loginSuite(s, await database()));
  await t.test("quyền, duyệt, ủy quyền", async (s) => rightsSuite(s, await database()));

  await t.test("hai việc cùng lúc", async () => {
    const env = await database();
    const k = loginKit(env);
    const tenant = uuid();
    const mail = (name: string) => name + "@example.test";
    await env.admin.query("select sys.first_admin($1,$2,'Quản trị giả định')", [tenant, mail("admin")]);

    // Hai tài khoản Google khác nhau tranh lần đăng nhập đầu tiên của cùng một email: chỉ một bên gắn được.
    const race = await Promise.all(["g-1", "g-2", "g-3", "g-4"].map((sub) => k.signIn(sub, mail("admin"))));
    assert.equal(race.filter(Boolean).length, 1);
    const bound = String((await k.one("select google_sub from sys.people")).google_sub);
    // Cùng một người trên hai máy thì cả hai vào được.
    assert.equal((await Promise.all([k.signIn(bound, mail("admin")), k.signIn(bound, mail("admin"))])).filter(Boolean).length, 2);

    let boss = await k.confirm(race.find(Boolean)!);
    assert.equal(await k.save(boss, { email: mail("admin2"), kind: "admin", roles: [{ role: "admin" }] }), "ok");
    // Cùng tạo một email: một bên được, các bên còn lại nhận câu trả lời rõ ràng.
    const made = await Promise.all([1, 2, 3].map(() => k.save(boss, { email: mail("gd"), roles: [{ role: "director" }] })));
    assert.deepEqual(made.sort(), ["EMAIL_TAKEN", "EMAIL_TAKEN", "ok"]);

    // Một mã phiên chỉ đổi được một lần.
    const renewed = await Promise.allSettled([1, 2, 3].map(() => k.confirm(boss)));
    const won = renewed.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    assert.equal(won.length, 1);
    boss = won[0];

    // Lần đăng nhập đang dở chỉ dùng được một lần dù gửi về nhiều lần cùng lúc.
    await k.run(env.login, (c) => c.query("select authn.login_begin($1,$2,$3,$4,'/crm/workspace')", [digest("s"), digest("b"), "n".repeat(43), "v".repeat(43)]));
    const taken = await Promise.all([1, 2, 3].map(() => k.run(env.login, (c) => c.query("select * from authn.login_take($1,$2)", [digest("s"), digest("b")]))));
    assert.equal(taken.reduce((n, r) => n + r.rows.length, 0), 1);

    // Hai quản trị khóa nhau cùng lúc: luôn còn ít nhất một người mở lại được.
    const second = await k.confirm((await k.signIn("g-b", mail("admin2")))!);
    const people = await k.people(boss);
    const [me, other] = [people.find((p) => p.mine)!, people.find((p) => p.email === mail("admin2"))!];
    await Promise.allSettled([k.state(boss, other.id, other.version, "locked"), k.state(second, me.id, me.version, "locked")]);
    assert.equal((await k.one("select count(*)::int n from sys.people where kind='admin' and status='active'")).n, 1);
  });

  await t.test("duyệt cùng lúc", async () => {
    const env = await database();
    const k = loginKit(env);
    const tenant = uuid();
    const mail = (name: string) => name + "@example.test";
    await env.admin.query("select sys.first_admin($1,$2,'Quản trị giả định')", [tenant, mail("admin")]);
    const boss = await k.confirm((await k.signIn("a", mail("admin")))!);
    assert.equal(await k.value(boss, "select sys.team_add('Đội A')"), "ok");
    const team = String((await k.one("select id from sys.teams")).id);
    const inbox = async (token: string) => (await k.as(token, (c) => c.query("select * from sys.inbox()"))).rows;
    const settle = (token: string, x: { id: string; step: number }, accept = true) => k.value(token, "select sys.settle($1,$2,$3,$4)", [x.id, x.step, accept, accept ? null : "Lý do"]);
    const person = (name: string, role: string, more = {}) => k.save(boss, { email: mail(name), roles: [{ role, ...more }] });

    assert.equal(await person("gd", "director"), "ok");
    const first = await k.confirm((await k.signIn("gd", mail("gd")))!);
    for (const [name, role, more] of [["gd2", "director", {}], ["ql", "manager", { team }], ["ql2", "manager", { team }]] as const) {
      assert.equal(await person(name, role, more), "PENDING");
      assert.equal(await settle(first, (await inbox(first))[0]), "approved");
    }
    assert.equal(await person("sale", "sale", { team }), "ok");
    const second = await k.confirm((await k.signIn("gd2", mail("gd2")))!);

    // Hai phiếu cho cùng một email gửi cùng lúc, rồi hai Giám đốc duyệt mỗi người một phiếu: chỉ một người được tạo.
    await Promise.all([person("moi", "accountant"), person("moi", "manager", { team })]);
    const both = await inbox(first);
    assert.ok(both.length >= 1);
    const answers = await Promise.all(both.map((x, i) => settle(i ? second : first, x)));
    assert.equal(answers.filter((x) => x === "approved").length, 1, answers.join());
    assert.equal((await k.one("select count(*)::int n from sys.people where email=$1", [mail("moi")])).n, 1);

    const [sale, ql, ql2] = await Promise.all([["sale"], ["ql"], ["ql2"]].map(([n]) => k.signIn(n, mail(n)).then((x) => x!)));
    const api = (token: string, body: object) =>
      webTransaction(env.runtime, token, (c, m) => records(new Request("http://localhost/api/records", { method: "POST", body: JSON.stringify(body) }), c, m)).catch(failure);
    const quote = async (title: string) => {
      const id = String((await (await api(sale, { op: "create", resource: "quote", title })).json()).id);
      assert.equal((await api(sale, { op: "submit", id, version: 1 })).status, 200);
      return { id, item: (await inbox(ql)).find((x) => x.title === title)! };
    };
    for (let i = 0; i < 8; i++) {
      // Hai QLKD bấm trái ý nhau: đúng một quyết định được ghi.
      const one = await quote("Trái ý " + i);
      const said = await Promise.all([settle(ql, one.item), settle(ql2, one.item, false)]);
      assert.equal(said.filter((x) => x === "CONFLICT").length, 1, said.join());
      assert.equal((await k.one("select count(*)::int n from sys.decisions where approval=$1", [one.item.id])).n, 1);

      // Sửa hồ sơ đúng lúc duyệt: không treo, và không bao giờ duyệt nhầm bản mới.
      const two = await quote("Sửa " + i);
      await Promise.all([api(sale, { op: "update", id: two.id, version: 1, title: "Báo giá đã sửa" }), settle(ql, two.item)]);
      const left = await k.one("select r.version,r.phase,a.status,a.version for_version from crm.records r join sys.approvals a on a.subject=r.id where r.id=$1", [two.id]);
      assert.deepEqual([left.version, left.phase, left.status, left.for_version], [2, "draft", "void", 1]);
    }
  });
});
