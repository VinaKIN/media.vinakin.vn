// Quyền từng vai trò, duyệt nhiều bước, ủy quyền. Chạy trên PGlite trong npm test và trên PostgreSQL thật trong integration.
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import type { TestContext } from "node:test";
import { failure, records } from "../../lib/crm/records";
import { webTransaction } from "../../modules/identity/server/session";
import { loginKit, type LoginEnv } from "./login-suite";

const all = ["customer", "contact", "deal", "activity", "project", "quote", "order", "product", "category", "pricing", "report"];
const ops = ["read", "create", "update", "delete", "approve", "export", "ai", "replay", "transfer", "protect", "submit", "import"];
// Viết tay từ bảng quyền đã duyệt, không lấy từ migration. Ô nào không có ở đây là không được.
const table: Record<string, Record<string, string>> = {
  director: {
    customer: "read export", contact: "read export", deal: "read export", activity: "read export", report: "read export",
    product: "read export", category: "read export", quote: "read export approve", order: "read export approve", pricing: "read export approve",
  },
  manager: {
    customer: "read export create update", contact: "read export create update", deal: "read export create update", activity: "read export create update",
    product: "read export create update", category: "read export create update", pricing: "read export create update", report: "read export",
    quote: "read export create update submit approve", order: "read export create update submit approve",
  },
  sale: {
    customer: "read create update", contact: "read create update", deal: "read create update", activity: "read create update",
    quote: "read create update submit", order: "read create update submit", product: "read", category: "read", pricing: "read", report: "read",
  },
  accountant: {
    customer: "read export", contact: "read export", quote: "read export", order: "read export",
    product: "read export", category: "read export", pricing: "read export", report: "read export",
  },
  warehouse: { product: "read", category: "read" },
};

export async function rightsSuite(t: TestContext, env: LoginEnv) {
  const { admin, runtime, login } = env;
  const k = loginKit(env);
  const tenant = uuid();
  const mail = (name: string) => name + "." + tenant.slice(0, 8) + "@example.test";
  await admin.query("select sys.first_admin($1,$2,'Quản trị giả định')", [tenant, mail("admin")]);
  const boss = await k.confirm((await k.signIn("q-admin", mail("admin")))!);
  for (const name of ["Đội A", "Đội B"]) assert.equal(await k.value(boss, "select sys.team_add($1)", [name]), "ok");
  const teams = Object.fromEntries((await k.as(boss, (c) => c.query("select id,name from sys.teams_list()"))).rows.map((r) => [r.name, r.id]));
  const [A, B] = [teams["Đội A"], teams["Đội B"]];

  const row = async (sql: string, values: unknown[] = []) => (await admin.query(sql, values)).rows[0];
  const id = async (name: string) => String((await row("select actor from sys.people where email=$1", [mail(name)])).actor);
  const listed = async (name: string) => (await k.people(boss)).find((p) => p.email === mail(name))!;
  const enter = async (name: string, confirmed = false) => {
    const token = (await k.signIn("q-" + name, mail(name)))!;
    assert.ok(token, name);
    return confirmed ? k.confirm(token) : token;
  };
  const inbox = async (token: string) => (await k.as(token, (c) => c.query("select * from sys.inbox()"))).rows;
  const asks = async (token: string) => (await inbox(token)).filter((x) => x.kind === "people");
  const decide = (token: string, item: { id: string; step: number }, accept: boolean | null = true, note: string | null = null) =>
    k.value(token, "select sys.settle($1,$2,$3,$4)", [item.id, item.step, accept, note]);
  const add = (name: string, roles: unknown, more = {}) => k.save(boss, { email: mail(name), name: "Người " + name, roles, ...more });
  const roleOf = async (name: string) =>
    (await admin.query("select r.position from sys.people p join crm.role_contexts r using(tenant,actor) where p.email=$1 and p.tenant=$2 and r.active order by 1", [mail(name), tenant])).rows.map((r) => r.position);
  const api = async (token: string, input: string | object) => {
    const req =
      typeof input === "string"
        ? new Request("http://localhost/api/records" + input)
        : new Request("http://localhost/api/records", { method: "POST", body: JSON.stringify(input) });
    return webTransaction(runtime, token, (c, m) => records(req, c, m)).catch(failure);
  };
  const create = async (token: string, resource: string, title: string) => {
    const r = await api(token, { op: "create", resource, title });
    assert.equal(r.status, 200, resource);
    return String((await r.json()).id);
  };
  const overdue = (subject: string) => admin.query("update sys.approvals set due_at=clock_timestamp()-interval '1 minute' where subject=$1 and status='open'", [subject]);

  await t.test("Giám đốc đầu tiên tạo được ngay; từ đó vai trò cao phải chờ Giám đốc", async () => {
    // Chưa có Giám đốc nào thì không vai trò cao nào khác lọt qua.
    assert.equal(await add("som", [{ role: "manager", team: A }]), "PENDING");
    assert.equal((await row("select count(*)::int n from sys.people where email=$1", [mail("som")])).n, 0);
    assert.equal(await k.signIn("q-som", mail("som")), undefined);
    assert.equal(await add("gd", [{ role: "director" }]), "ok");
    const gd = await enter("gd");
    const [item] = await inbox(gd);
    assert.deepEqual([item.kind, item.step, item.mode, item.title], ["people", 1, "own", "Người som"]);
    assert.deepEqual(item.body.roles, [{ role: "manager", team: "Đội A" }]);
    assert.equal(item.body.mail, mail("som"));
    // Duyệt quyền phải nhập mã 6 số trước.
    assert.equal(await decide(gd, item as never), "REAUTH_REQUIRED");
    const sure = await k.confirm(gd);
    assert.equal(await decide(sure, item as never, false, " "), "REASON");
    assert.equal(await decide(sure, item as never), "approved");
    assert.deepEqual(await roleOf("som"), ["manager"]);
    assert.ok(await enter("som"));
    assert.equal(await decide(sure, item as never), "CONFLICT");
    for (const [name, roles] of [["ql", [{ role: "manager", team: A }]], ["qlb", [{ role: "manager", team: B }]], ["kt", [{ role: "accountant" }]], ["kt2", [{ role: "accountant" }]], ["gd2", [{ role: "director" }]]] as const) {
      assert.equal(await add(name, roles), "PENDING", name);
      assert.equal(await decide(sure, (await inbox(sure))[0] as never), "approved");
    }
    for (const [name, roles] of [["sale", [{ role: "sale", team: A }]], ["sale2", [{ role: "sale", team: A }]], ["saleb", [{ role: "sale", team: B }]], ["kho", [{ role: "warehouse" }]]] as const)
      assert.equal(await add(name, roles), "ok", name);
    assert.equal(await add("sai", [{ role: "accountant", team: A }]), "ROLES");
  });

  await t.test("từng ô của bảng quyền, cả ô được và ô không được", async () => {
    const people: Record<string, string> = { director: "gd", manager: "ql", sale: "sale", accountant: "kt", warehouse: "kho" };
    for (const [role, name] of Object.entries(people)) {
      const token = await enter(name);
      const given = (
        await k.as(token, (c) => c.query("select r||':'||o x from unnest($1::text[]) r cross join unnest($2::text[]) o where crm.has_op(r,o) order by 1", [all, ops]), runtime)
      ).rows.map((r) => r.x);
      const wanted = Object.entries(table[role]).flatMap(([r, o]) => o.split(" ").map((x) => r + ":" + x)).sort();
      assert.deepEqual(given.sort(), wanted, role);
    }
    const none = await row("select count(*)::int n from crm.grants g join sys.people p using(tenant,actor) where p.tenant=$1 and p.kind='admin'", [tenant]);
    assert.equal(none.n, 0);
    // Kế toán và Kho không bao giờ nhận được quyền Chat dự án, khách từ web hay đi tuyến.
    for (const [resource, op] of [["hub.read", "read"], ["hub.internal", "read"], ["web.lead", "read"], ["visit", "read"], ["customer", "update"], ["order", "approve"]])
      await assert.rejects(admin.query("insert into crm.grants(tenant,actor,position,resource,op,reviewed) values($1,$2,'accountant',$3,$4,true)", [tenant, await id("kt"), resource, op]), { code: "23514" }, resource);
  });

  await t.test("ai xem được hồ sơ nào: của tôi, đội, công ty; mở thẳng địa chỉ cũng vậy", async () => {
    const tokens: Record<string, string> = {};
    for (const name of ["gd", "ql", "qlb", "sale", "sale2", "saleb", "kt", "kho"]) tokens[name] = await enter(name);
    const customer = await create(tokens.sale, "customer", "Khách giả định A");
    const deal = await create(tokens.sale, "deal", "Cơ hội giả định A");
    const product = await create(tokens.ql, "product", "Cửa giả định A");
    const sees = async (record: string) => {
      const seen = [];
      for (const [name, token] of Object.entries(tokens)) {
        const direct = (await api(token, "?id=" + record)).status === 200;
        const list = await api(token, "");
        const inList = list.status === 200 && (await list.json()).some((x: { id: string }) => x.id === record);
        assert.equal(direct, inList, name);
        if (direct) seen.push(name);
      }
      return seen.sort().join(" ");
    };
    assert.equal(await sees(customer), "gd kt ql sale");
    assert.equal(await sees(deal), "gd ql sale");
    assert.equal(await sees(product), "gd kho kt ql qlb sale sale2 saleb");
    for (const [name, status] of [["gd", 403], ["kt", 403], ["kho", 403], ["sale", 403]] as const)
      assert.equal((await api(tokens[name], { op: "create", resource: "product", title: "X" })).status, status, name);
    assert.equal((await api(tokens.gd, { op: "create", resource: "quote", title: "X" })).status, 403, "Giám đốc không lập báo giá");
    assert.equal((await api(tokens.sale2, { op: "update", id: customer, version: 1, title: "X" })).status, 404);
    assert.equal((await api(tokens.kt, { op: "update", id: customer, version: 1, title: "X" })).status, 403);

    // Xuất danh sách: Sale và Kho không được; người được thì có nhật ký.
    for (const [name, status] of [["sale", 403], ["kho", 403], ["gd", 200], ["ql", 200], ["kt", 200]] as const) {
      assert.equal((await api(tokens[name], "?export=1")).status, status, name);
      assert.equal((await api(tokens[name], "?export=1&id=" + customer)).status, name === "kho" ? 404 : status, name);
    }
    const trail = await admin.query("select role,count(*)::int n from sys.exports where tenant=$1 group by role order by role", [tenant]);
    assert.deepEqual(trail.rows, [{ role: "accountant", n: 2 }, { role: "director", n: 2 }, { role: "manager", n: 2 }]);
    await assert.rejects(admin.query("delete from sys.exports"), /append only/);
  });

  await t.test("giá vốn: chỉ Giám đốc và Kế toán, QLKD thì không dù có phiếu cho phép", async () => {
    const record = await row("select id from crm.records where tenant=$1 and resource='product' limit 1", [tenant]);
    for (const [name, wanted] of [["gd", true], ["kt", true], ["ql", false], ["sale", false], ["kho", false]] as const) {
      await admin.query("insert into vault.approvals values($1,$2,now()+interval '1 hour')", [tenant, await id(name)]);
      const token = await enter(name);
      const bound = await k.run(admin as never, async (c) => {
        await k.bind(c, token);
        return (await c.query("select vault.readable($1,$2) ok", [tenant, record.id])).rows[0].ok;
      });
      assert.equal(bound, wanted, name);
    }
  });

  let quote = "";
  await t.test("hai bước, hai người; sửa hồ sơ thì yêu cầu cũ hết hiệu lực", async () => {
    const [sale, ql, qlb, gd] = [await enter("sale"), await enter("ql"), await enter("qlb"), await enter("gd")];
    quote = await create(sale, "quote", "Báo giá giả định 1");
    const submit = async (version: number) => (await api(sale, { op: "submit", id: quote, version })).status;
    assert.equal(await submit(1), 200);
    const [item] = await inbox(ql);
    assert.deepEqual([item.kind, item.role, item.mode, item.steps, item.title], ["quote", "manager", "own", 2, "Báo giá giả định 1"]);
    assert.deepEqual([(await inbox(qlb)).length, (await inbox(gd)).length, (await inbox(sale)).length], [0, 0, 0]);
    assert.equal(await decide(sale, item as never), "FORBIDDEN");
    assert.equal(await decide(qlb, item as never), "FORBIDDEN");
    assert.equal(await decide(gd, item as never), "FORBIDDEN");
    assert.equal(await decide(boss, item as never), "FORBIDDEN");
    assert.equal(await decide(ql, item as never), "open");
    assert.equal((await inbox(ql)).length, 0);
    assert.equal((await inbox(gd)).length, 1);
    assert.equal((await api(sale, { op: "update", id: quote, version: 1, title: "Báo giá giả định 1b" })).status, 200);
    assert.equal((await inbox(gd)).length, 0);
    assert.equal(await decide(gd, { id: item.id, step: 2 }), "CONFLICT");
    assert.equal(await submit(2), 200);
    const [again] = await inbox(ql);
    assert.equal(await decide(ql, again as never, false), "REASON");
    assert.equal(await decide(ql, { id: again.id, step: 2 }), "CONFLICT");
    assert.equal(await decide(ql, again as never), "open");
    const [last] = await inbox(gd);
    assert.equal(await decide(gd, last as never), "approved");
    assert.equal((await row("select phase from crm.records where id=$1", [quote])).phase, "published");
    await assert.rejects(admin.query("update sys.decisions set accepted=false"), /append only/);
  });

  await t.test("QLKD lập thì bước của QLKD lên thẳng Giám đốc", async () => {
    const [ql, gd] = [await enter("ql"), await enter("gd")];
    const own = await create(ql, "order", "Đơn giả định 2");
    assert.equal((await api(ql, { op: "submit", id: own, version: 1 })).status, 200);
    assert.equal((await inbox(ql)).length, 0);
    const [item] = await inbox(gd);
    assert.deepEqual([item.role, item.steps], ["director", 1]);
    assert.equal(await decide(gd, item as never, false, "Thiếu bản vẽ"), "rejected");
    const sent = (await k.as(ql, (c) => c.query("select title,status,reason from sys.sent()"))).rows;
    assert.deepEqual(sent, [{ title: "Đơn giả định 2", status: "rejected", reason: "Thiếu bản vẽ" }]);
  });

  await t.test("quá hạn thì lên Giám đốc; trước hạn thì không", async () => {
    const [sale, gd] = [await enter("sale"), await enter("gd")];
    const late = await create(sale, "quote", "Báo giá giả định 3");
    assert.equal((await api(sale, { op: "submit", id: late, version: 1 })).status, 200);
    assert.equal((await inbox(gd)).length, 0);
    await overdue(late);
    const [item] = await inbox(gd);
    assert.deepEqual([item.mode, item.role], ["escalated", "manager"]);
    // Giám đốc quyết một lần, gồm cả bước của Giám đốc. Không ai phải duyệt hai lần.
    assert.equal(await decide(gd, item as never), "approved");
    const d = await row("select role,mode,step from sys.decisions where approval=$1", [item.id]);
    assert.deepEqual(d, { role: "manager", mode: "escalated", step: 2 });
  });

  await t.test("việc của Kế toán: kế toán khác làm được, quá hạn Giám đốc làm thay nhưng không duyệt tiếp bước của mình", async () => {
    // Phiếu xuất kho có ở mốc sau; bộ duyệt đã phải đúng luật.
    const open = async (by: string, chain: string[]) =>
      String((await row("insert into sys.approvals(tenant,kind,subject,version,title,requester,author,chain,due_at) values($1,'release',gen_random_uuid(),1,'Phiếu giả định',$2,$2,$3,clock_timestamp()+interval '1 day') returning id", [tenant, await id(by), chain])).id);
    // Trigger nhật ký cần phiên thật nên tạm tắt khi dựng phiếu bằng tay.
    await admin.query("alter table sys.approvals disable trigger log_approvals");
    const [kt, kt2, gd, gd2] = [await enter("kt"), await enter("kt2"), await enter("gd"), await enter("gd2")];
    const one = await open("sale", ["accountant"]);
    assert.equal(await decide(gd, { id: one, step: 1 }), "FORBIDDEN");
    assert.equal(await decide(kt2, { id: one, step: 1 }), "approved");
    const mine = await open("kt", ["accountant"]);
    assert.equal(await decide(kt, { id: mine, step: 1 }), "FORBIDDEN");
    assert.equal(await decide(kt2, { id: mine, step: 1 }), "approved");
    const two = await open("sale", ["accountant", "director"]);
    await admin.query("update sys.approvals set due_at=clock_timestamp() where id=$1", [two]);
    assert.equal(await decide(gd, { id: two, step: 1 }), "open");
    assert.equal(await decide(gd, { id: two, step: 2 }), "FORBIDDEN");
    // Bước của Giám đốc quá hạn thì không ai duyệt thay.
    await admin.query("update sys.approvals set due_at=clock_timestamp()-interval '30 days' where id=$1", [two]);
    assert.equal(await decide(kt, { id: two, step: 2 }), "FORBIDDEN");
    assert.equal(await decide(gd2, { id: two, step: 2 }), "approved");
    await admin.query("alter table sys.approvals enable trigger log_approvals");
  });

  await t.test("ủy quyền: đúng người, đúng loại việc, đúng thời hạn, ghi cả hai tên", async () => {
    const [sale, ql, qlb, gd, kt] = [await enter("sale"), await enter("ql"), await enter("qlb"), await enter("gd"), await enter("kt")];
    const give = async (token: string, to: string, kinds: string[], from = "-1 minute", until = "1 day", why = "Đi công tác") =>
      k.value(token, "select sys.delegate_add($1,$2,clock_timestamp()+$3::interval,clock_timestamp()+$4::interval,$5)", [await id(to), kinds, from, until, why]);
    assert.equal(await give(sale, "ql", ["quote"]), "FORBIDDEN");
    assert.equal(await give(boss, "ql", ["quote"]), "FORBIDDEN");
    for (const to of ["sale", "kt", "ql"]) assert.equal(await give(ql, to, ["quote"]), "NOT_FOUND", to);
    assert.equal(await give(ql, "qlb", ["people"]), "INVALID");
    assert.equal(await give(kt, "kt2", ["quote"]), "INVALID");
    assert.equal(await give(ql, "qlb", []), "INVALID");
    assert.equal(await give(ql, "qlb", ["quote"], "-1 minute", "-1 second"), "INVALID");
    assert.equal(await give(ql, "qlb", ["quote"], "0", "1 day", " "), "REASON");
    // Giám đốc giao quyền của mình thì phải xác nhận bằng mã.
    assert.equal(await give(gd, "kt", ["quote"]), "REAUTH_REQUIRED");

    const q = await create(sale, "quote", "Báo giá giả định 4");
    const o = await create(sale, "order", "Đơn giả định 4");
    for (const x of [q, o]) assert.equal((await api(sale, { op: "submit", id: x, version: 1 })).status, 200);
    assert.equal(await give(ql, "qlb", ["quote"], "1 hour", "1 day"), "ok");
    assert.equal((await inbox(qlb)).length, 0, "chưa tới ngày bắt đầu");
    assert.equal(await give(ql, "qlb", ["quote"]), "ok");
    const seen = await inbox(qlb);
    assert.deepEqual(seen.map((x) => [x.title, x.mode, x.behalf]), [["Báo giá giả định 4", "delegate", "Người ql"]]);
    assert.equal((await api(qlb, "?id=" + q)).status, 404, "ủy quyền không mở thêm dữ liệu");
    // Có người được ủy quyền thì chưa chuyển cấp; việc không ủy quyền thì chuyển.
    await overdue(q);
    await overdue(o);
    assert.deepEqual((await inbox(gd)).map((x) => x.title), ["Đơn giả định 4"]);
    assert.equal(await decide(qlb, seen[0] as never), "open");
    const d = await row("select actor,on_behalf_of,mode,role from sys.decisions where approval=$1", [seen[0].id]);
    assert.deepEqual(d, { actor: await id("qlb"), on_behalf_of: await id("ql"), mode: "delegate", role: "manager" });

    // Người lập không duyệt được việc của mình qua ủy quyền, theo cả hai chiều.
    const own = await create(qlb, "quote", "Báo giá giả định 5");
    assert.equal((await api(qlb, { op: "submit", id: own, version: 1 })).status, 200);
    const sure = await k.confirm(await enter("gd"));
    assert.equal(await give(sure, "qlb", ["quote"]), "ok");
    assert.equal((await inbox(qlb)).filter((x) => x.title === "Báo giá giả định 5").length, 0);
    // qlb đã duyệt bước một nên không duyệt tiếp bước hai thay Giám đốc.
    assert.equal((await inbox(qlb)).filter((x) => x.title === "Báo giá giả định 4").length, 0);
    assert.equal(await decide(qlb, { id: seen[0].id, step: 2 }), "FORBIDDEN");

    const list = (await k.as(sure, (c) => c.query("select * from sys.delegations_list()"))).rows;
    assert.equal(list.length, 1);
    assert.equal(await k.value(qlb, "select sys.delegate_stop($1)", [list[0].id]), "NOT_FOUND", "người nhận không tự sửa ủy quyền");
    assert.equal(await k.value(sure, "select sys.delegate_stop($1)", [list[0].id]), "ok");
  });

  await t.test("khóa tài khoản hoặc bỏ vai trò thì ủy quyền đi và đến tắt ngay, mở lại không sống lại", async () => {
    const live = async () => (await row("select count(*)::int n from sys.delegations where tenant=$1 and revoked_at is null", [tenant])).n;
    assert.equal(await live(), 2);
    let p = await listed("qlb");
    assert.equal(await k.state(boss, p.id, p.version, "locked"), "ok");
    assert.equal(await live(), 0);
    p = await listed("qlb");
    assert.equal(await k.state(boss, p.id, p.version, "active"), "ok");
    assert.equal(await live(), 0);
    // Mở lại người đang khóa giữ vai trò cũ: không phải cấp mới.
    assert.deepEqual(await roleOf("qlb"), ["manager"]);
  });

  await t.test("đổi email, gỡ Google, đổi đội, cho quay lại: người giữ vai trò cao phải chờ Giám đốc", async () => {
    const gd = await k.confirm(await enter("gd"));
    const edit = async (name: string, more: object) => {
      const p = await listed(name);
      return k.save(boss, { id: p.id, version: p.version, name: p.name, email: p.email, roles: p.roles, ...more });
    };
    // Tên, giờ nghỉ thì làm ngay. Bớt quyền cũng làm ngay.
    assert.equal(await edit("ql", { name: "Người ql" }), "ok");
    assert.equal(await edit("ql", { email: mail("ke.gian") }), "PENDING");
    assert.equal((await listed("ql")).email, mail("ql"));
    const [item] = await asks(gd);
    assert.deepEqual([item.body.mail, item.body.before.mail], [mail("ke.gian"), mail("ql")]);
    assert.equal(await decide(gd, item as never, false, "Không phải người của công ty"), "rejected");
    assert.equal((await listed("ql")).email, mail("ql"));

    const reset = async (name: string) => {
      const p = await listed(name);
      return k.value(boss, "select sys.person_reset($1,$2,'google','Đổi tài khoản')", [p.id, p.version]);
    };
    assert.equal(await reset("kt"), "PENDING");
    assert.equal((await listed("kt")).linked, true);
    assert.equal(await decide(gd, (await asks(gd))[0] as never), "approved");
    assert.equal((await listed("kt")).linked, false);
    assert.equal(await reset("sale2"), "ok");

    assert.equal(await edit("ql", { roles: [{ role: "manager", team: B }] }), "PENDING");
    // Hồ sơ vừa đổi thì phiếu cũ hết hiệu lực, Giám đốc không duyệt nhầm bản cũ.
    const [old] = await asks(gd);
    assert.equal(await edit("ql", { name: "Người ql mới" }), "ok");
    assert.equal(await decide(gd, old as never), "CONFLICT");
    assert.deepEqual((await listed("ql")).roles, [{ role: "manager", team: A }]);

    // Đường vòng: bỏ vai trò, đổi email, rồi cấp lại. Bước cấp lại vẫn phải chờ, và Giám đốc thấy email mới.
    assert.equal(await edit("som", { roles: [{ role: "sale", team: A }] }), "ok");
    assert.equal(await edit("som", { email: mail("som.moi") }), "ok");
    const som = await listed("som.moi");
    assert.equal(await k.save(boss, { id: som.id, version: som.version, email: som.email, roles: [{ role: "manager", team: A }] }), "PENDING");
    assert.equal((await asks(gd))[0].body.mail, mail("som.moi"));
    // Quản trị rút lại phiếu của mình; người khác không rút được.
    const sent = (await k.as(boss, (c) => c.query("select id,status from sys.sent() where status='open'"))).rows;
    assert.equal(sent.length, 1);
    assert.equal(await k.value(gd, "select sys.withdraw($1)", [sent[0].id]), "NOT_FOUND");
    assert.equal(await k.value(boss, "select sys.withdraw($1)", [sent[0].id]), "ok");
    assert.equal((await asks(gd)).length, 0);

    // Nghỉ hẳn rồi quay lại với vai trò cao là cấp mới.
    let p = await listed("qlb");
    assert.equal(await k.state(boss, p.id, p.version, "left"), "ok");
    p = await listed("qlb");
    assert.equal(await k.state(boss, p.id, p.version, "active"), "PENDING");
    assert.equal((await listed("qlb")).status, "left");
    assert.equal(await decide(gd, (await asks(gd))[0] as never), "approved");
    assert.equal((await listed("qlb")).status, "active");
  });

  await t.test("không lấy được quyền cao bằng tài khoản Google gắn từ trước", async () => {
    const gd = await k.confirm(await enter("gd"));
    const edit = async (name: string, more: object) => {
      const p = await listed(name);
      return k.save(boss, { id: p.id, version: p.version, name: p.name, email: p.email, roles: p.roles, ...more });
    };
    // Người mới: đăng nhập bằng email của kẻ gian, đổi sang email đẹp, rồi mới xin vai trò cao.
    assert.equal(await add("gian", [{ role: "sale", team: A }]), "ok");
    const old = await enter("gian");
    assert.equal(await edit("gian", { email: mail("dep") }), "ok");
    assert.equal(await k.alive(old), false);
    assert.equal((await listed("dep")).linked, false);
    assert.equal(await edit("dep", { roles: [{ role: "manager", team: A }] }), "PENDING");
    assert.equal(await decide(gd, (await asks(gd))[0] as never), "approved");
    assert.equal(await k.signIn("q-gian", mail("gian")), undefined);
    // Người cũ: hạ vai trò, đổi email, đăng nhập, đổi email về như cũ, xin lại vai trò.
    assert.equal(await edit("dep", { roles: [{ role: "sale", team: A }] }), "ok");
    assert.equal(await edit("dep", { email: mail("gian") }), "ok");
    assert.ok(await k.signIn("q-gian", mail("gian")));
    assert.equal(await edit("gian", { email: mail("dep") }), "ok");
    assert.equal(await k.signIn("q-gian", mail("gian")), undefined);
    assert.ok(await k.signIn("q-dep", mail("dep")));
  });

  await t.test("người đang được ủy quyền được bảo vệ như vai trò cao", async () => {
    const gd = await k.confirm(await enter("gd"));
    assert.equal(await add("thay", [{ role: "sale", team: A }]), "ok");
    await enter("thay");
    const choices = (await k.as(gd, (c) => c.query("select * from sys.delegate_choices()"))).rows;
    assert.equal(choices.find((x) => x.name === "Người thay").email, mail("thay"), "người giao thấy email của người nhận");
    const lend = async (token: string, to: string) =>
      k.value(token, "select sys.delegate_add($1,'{quote,order}',clock_timestamp()-interval '1 minute',clock_timestamp()+interval '1 day','Nghỉ phép')", [await id(to)]);
    assert.equal(await lend(gd, "thay"), "ok");
    const p = await listed("thay");
    assert.equal(await k.value(boss, "select sys.person_reset($1,$2,'google','Thử')", [p.id, p.version]), "PENDING");
    assert.equal(await k.save(boss, { id: p.id, version: p.version, name: p.name, email: mail("gian2"), roles: p.roles }), "PENDING");
    assert.equal((await listed("thay")).linked, true);

    // Người lập không duyệt báo giá của mình, kể cả khi QLKD là người bấm gửi.
    const [thay, ql] = [await enter("thay"), await enter("ql")];
    const own = await create(thay, "quote", "Báo giá giả định 7");
    assert.equal((await api(ql, { op: "submit", id: own, version: 1 })).status, 200);
    assert.equal((await inbox(thay)).filter((x) => x.title === "Báo giá giả định 7").length, 0);
    const item = (await inbox(gd)).find((x) => x.title === "Báo giá giả định 7")!;
    assert.equal(await decide(thay, item as never), "FORBIDDEN");
    assert.equal(await decide(gd, item as never), "approved");

    // Bỏ vai trò làm mất tư cách nhận: QLKD nhận từ QLKD, hạ xuống Sale rồi lên lại thì phải giao lại.
    const qlb = await enter("qlb");
    assert.equal(await lend(qlb, "ql"), "ok");
    const live = async () => (await row("select count(*)::int n from sys.delegations where to_actor=$1 and revoked_at is null", [await id("ql")])).n;
    assert.equal(await live(), 1);
    const d = await listed("ql");
    assert.equal(await k.save(boss, { id: d.id, version: d.version, name: d.name, email: d.email, roles: [{ role: "sale", team: A }] }), "ok");
    assert.equal(await live(), 0);
  });

  await t.test("phiếu không bao giờ kẹt: Giám đốc nhận ủy quyền của QLKD, hoặc kiêm QLKD", async () => {
    const [sale, qlb] = [await enter("saleb"), await enter("qlb")];
    const make = async (title: string) => {
      const q = await create(sale, "quote", title);
      assert.equal((await api(sale, { op: "submit", id: q, version: 1 })).status, 200);
      return q;
    };
    const gd = await k.confirm(await enter("gd"));
    assert.equal(await k.value(qlb, "select sys.delegate_add($1,'{quote}',clock_timestamp()-interval '1 minute',clock_timestamp()+interval '1 day','Nghỉ phép')", [await id("gd")]), "ok");
    const q = await make("Báo giá giả định 8");
    const lent = (await inbox(gd)).find((x) => x.title === "Báo giá giả định 8")!;
    assert.equal(lent.mode, "delegate");
    assert.equal(await decide(gd, lent as never), "approved");
    assert.equal((await row("select phase from crm.records where id=$1", [q])).phase, "published");
    await k.as(qlb, async (c) => c.query("select sys.delegate_stop(id) from sys.delegations_list() where mine"));

    // Giám đốc duy nhất kiêm QLKD: duyệt ở vai trò QLKD sẽ làm phiếu hết người duyệt, nên bị từ chối kèm lời nhắc.
    const both = await listed("gd");
    assert.equal(await k.save(boss, { id: both.id, version: both.version, name: both.name, email: both.email, roles: [{ role: "director" }, { role: "manager", team: B }] }), "PENDING");
    const gd2 = await k.confirm(await enter("gd2"));
    assert.equal(await decide(gd2, (await asks(gd2)).find((x) => x.title === both.name) as never), "approved");
    const late = await make("Báo giá giả định 9");
    const token = await k.confirm(await enter("gd"));
    const act = async (role: string) => {
      await admin.query("update crm.sessions set selected_role=$2 where actor=$1 and not revoked", [both.id, role]);
      return (await inbox(token)).find((x) => x.title === "Báo giá giả định 9");
    };
    const mine = (await act("manager"))!;
    const other = await listed("gd2");
    assert.equal(await k.state(boss, other.id, other.version, "locked"), "ok");
    assert.equal(await decide(token, mine as never), "NO_NEXT");
    assert.equal(await decide(token, mine as never, false, ""), "REASON");
    await overdue(late);
    assert.equal((await act("director"))!.mode, "escalated");
    assert.equal(await decide(token, mine as never), "approved");
    const back = await listed("gd2");
    assert.equal(await k.state(boss, back.id, back.version, "active"), "ok");
  });

  await t.test("quá giờ nghỉ rồi cho quay lại cũng là cấp mới; phiên bản trống bị từ chối; rút phiếu có dấu", async () => {
    const p = await listed("qlb");
    assert.equal(await k.save(boss, { id: p.id, name: p.name, email: p.email, roles: p.roles }), "CONFLICT");
    const past = async () => {
      await admin.query("update sys.people set leaves_at=clock_timestamp()-interval '30 days' where actor=$1", [p.id]);
      return k.signIn("q-qlb", mail("qlb"));
    };
    assert.equal(await past(), undefined);
    assert.equal(await k.save(boss, { id: p.id, version: p.version, name: p.name, email: p.email, roles: p.roles }), "PENDING");
    assert.equal(await k.state(boss, p.id, p.version, "active"), "PENDING");
    assert.equal(await k.state(boss, p.id, p.version, "locked"), "ok");
    assert.equal(await k.state(boss, p.id, p.version + 1, "active"), "PENDING");
    assert.equal(await k.signIn("q-qlb", mail("qlb")), undefined);
    const [one] = (await k.as(boss, (c) => c.query("select id from sys.sent() where status='open' and title=$1", [p.name]))).rows;
    assert.equal(await k.value(boss, "select sys.withdraw($1)", [one.id]), "ok");
    assert.deepEqual(await row("select actor,event from authn.login_events order by id desc limit 1"), { actor: p.id, event: "people_withdraw" });
    await admin.query("update sys.people set leaves_at=null,status='active' where actor=$1", [p.id]);
    await admin.query("update crm.members set enabled=true where actor=$1", [p.id]);
  });

  await t.test("khóa hết Giám đốc không mở được đường cấp Giám đốc mới; chỉ người vận hành gỡ được trên máy chủ", async () => {
    assert.equal(await add("gd3", [{ role: "director" }]), "PENDING");
    const waiting = String((await row("select id from sys.approvals where tenant=$1 and status='open' and kind='people' and title='Người gd3'", [tenant])).id);
    await assert.rejects(admin.query("select sys.owner_approve($1)", [waiting]), /director is available/);
    for (const name of ["gd", "gd2"]) {
      const p = await listed(name);
      assert.equal(await k.state(boss, p.id, p.version, "locked"), "ok");
    }
    assert.equal(await add("gd4", [{ role: "director" }]), "PENDING");
    for (const pool of [login, runtime]) await assert.rejects(k.run(pool, (c) => c.query("select sys.owner_approve($1)", [waiting])), { code: "42501" });
    await admin.query("select sys.owner_approve($1)", [waiting]);
    assert.deepEqual(await roleOf("gd3"), ["director"]);
    assert.equal((await row("select outcome from authn.login_events where event='owner_approve' order by id desc limit 1")).outcome, "ok");
  });

  await t.test("mỗi lúc một vai trò: đếm việc đang chờ ở vai trò kia", async () => {
    const gd3 = await k.confirm(await enter("gd3"));
    assert.equal(await add("hai", [{ role: "manager", team: A }, { role: "accountant" }]), "PENDING");
    const item = (await inbox(gd3)).find((x) => x.title === "Người hai")!;
    assert.equal(await decide(gd3, item as never), "approved");
    const two = await enter("hai");
    const sale = await enter("sale");
    const q = await create(sale, "quote", "Báo giá giả định 6");
    assert.equal((await api(sale, { op: "submit", id: q, version: 1 })).status, 200);
    // Báo giá này và một đơn quá hạn còn mở từ phần ủy quyền ở trên.
    const waiting = (await k.as(two, (c) => c.query("select role,n from sys.waiting() order by role"))).rows;
    assert.deepEqual(waiting, [{ role: "accountant", n: 0 }, { role: "manager", n: 2 }]);
    const role = (await k.as(two, (c) => c.query("select role from authn.me()"))).rows[0].role;
    assert.equal((await inbox(two)).length, role === "manager" ? 2 : 0);
  });

  await t.test("hạn 24 giờ: tạm dừng từ trưa thứ Bảy đến 8 giờ sáng thứ Hai và ngày lễ", async () => {
    const due = async (from: string) => {
      const r = await row("select to_char(sys.due($1,$2::timestamptz) at time zone interval '7 hours','YYYY-MM-DD HH24:MI') d", [tenant, from + "+07"]);
      return r.d;
    };
    assert.equal(await due("2027-03-02 09:00"), "2027-03-03 09:00");
    assert.equal(await due("2027-03-05 10:00"), "2027-03-06 10:00");
    // Thứ Sáu 15:00: 21 giờ tới trưa thứ Bảy, còn 3 giờ từ 8:00 thứ Hai.
    assert.equal(await due("2027-03-05 15:00"), "2027-03-08 11:00");
    assert.equal(await due("2027-03-06 13:00"), "2027-03-09 08:00");
    assert.equal(await due("2027-03-07 09:00"), "2027-03-09 08:00");
    assert.equal(await due("2027-03-08 07:00"), "2027-03-09 08:00");
    assert.equal(await due("2027-03-05 12:00"), "2027-03-06 12:00");
    assert.equal(await k.value(boss, "select sys.holiday_set('2027-03-03',true)"), "ok");
    assert.equal(await due("2027-03-02 09:00"), "2027-03-04 09:00");
    assert.equal(await due("2027-03-03 15:00"), "2027-03-05 00:00");
    assert.equal(await k.value(boss, "select sys.holiday_set('2027-03-08',true)"), "ok");
    assert.equal(await due("2027-03-07 09:00"), "2027-03-10 00:00");
    assert.equal(await k.value(boss, "select sys.holiday_set('2027-03-08',false)"), "ok");
    assert.equal(await k.value(await enter("sale"), "select sys.holiday_set('2027-03-09',true)"), "FORBIDDEN");
  });

  await t.test("tài khoản DB không chạm được bảng duyệt; không có phiên thì không thấy gì", async () => {
    for (const pool of [login, runtime])
      for (const name of ["sys.approvals", "sys.decisions", "sys.delegations", "sys.holidays", "sys.exports", "crm.grants"])
        await assert.rejects(k.run(pool, (c) => c.query("select 1 from " + name)), { code: "42501" }, name);
    for (const sql of ["sys.write_person(null,null,null,null)", "sys.open_approval(null,null,null,null,null,null,null,null,null,null)", "sys.sync_rights(null,null)", "crm.set_phase(null,null,null)", "crm.lock_record(null)"])
      for (const pool of [login, runtime]) await assert.rejects(k.run(pool, (c) => c.query("select " + sql)), { code: "42501" }, sql);
    for (const sql of ["sys.settle(null,null,null,null)", "sys.inbox()", "sys.delegate_add(null,null,null,null,null)"])
      await assert.rejects(k.run(runtime, (c) => c.query("select " + sql)), { code: "42501" }, sql);
    const none = await k.run(login, async (c) => [
      (await c.query("select * from sys.inbox()")).rowCount,
      (await c.query("select * from sys.sent()")).rowCount,
      (await c.query("select * from sys.waiting()")).rowCount,
      (await c.query("select * from sys.delegate_choices()")).rowCount,
      (await c.query("select sys.settle($1,1,true,null) s", [uuid()])).rows[0].s,
    ]);
    assert.deepEqual(none, [0, 0, 0, 0, "FORBIDDEN"]);
  });
}
