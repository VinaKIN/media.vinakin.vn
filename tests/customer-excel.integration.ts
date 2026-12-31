import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { Client, Pool } from "pg";
import { setup } from "./fixtures/privacy-suite";
import { customerApi } from "../modules/customers/server/api";
import { parseCustomers, type InputRow } from "../modules/customers/logic/template";
import { readXlsx } from "../shared/data/logic/sheet";

test("Khách hàng · PostgreSQL, phiên đăng nhập, phạm vi và xác nhận đồng thời", async (t) => {
  const connectionString = process.env.TEST_PG_URL;
  if (!connectionString || !["localhost", "127.0.0.1"].includes(new URL(connectionString).hostname))
    throw Error("Requires local test service");
  const root = new Client({ connectionString });
  await root.connect();
  const name = "vk_customers_test_" + uuid().replaceAll("-", "");
  await root.query("create database " + name);
  const url = new URL(connectionString);
  url.pathname = "/" + name;
  const admin = new Pool({ connectionString: url.href }),
    runtime = new Pool({ connectionString: url.href, options: "-c role=crm_runtime" });
  t.after(async () => {
    await runtime.end();
    await admin.end();
    await root.query("drop database " + name);
    await root.end();
  });
  for (const f of readdirSync("db").sort()) await admin.query(readFileSync("db/" + f, "utf8"));
  const {
    as,
    tenant,
    grant,
    manager,
    sale,
    sale2,
    dealer,
    director,
    stranger,
    one,
    api: web,
  } = await setup({ admin, runtime, intake: runtime });
  const api = (user: typeof sale, body?: unknown, key = uuid()) =>
    as(user, (db, m) =>
      customerApi(
        new Request(
          "https://example.test/api/customers",
          body
            ? { method: "POST", headers: { "Idempotency-Key": key }, body: JSON.stringify(body) }
            : undefined,
        ),
        db,
        m,
      ),
    );
  const sample = parseCustomers([
    {
      name: "Khách hàng",
      rows: [
        ["Mã", "Tên", "Điện thoại", "Mã số thuế"],
        ["00007", "Cửa thử An", "+84 900 000 007", "0000000007"],
      ],
    },
  ])[0];
  const preview = async (user: typeof sale, rows: InputRow[]) =>
    (await (await api(user, { op: "preview", rows })).json()).data;
  const list = async (user: typeof sale) => (await (await api(user)).json()).data.customers;
  assert.equal((await api(sale)).status, 403);
  for (const user of [sale, sale2, manager]) await grant(user, "customer:read", "customer:create");
  for (const user of [director, stranger, dealer]) await grant(user, "customer:read");
  assert.equal((await api(dealer)).status, 403);
  assert.equal((await api(director, { op: "preview", rows: [sample] })).status, 403);
  const rows = [sample],
    a = await preview(sale, rows);
  assert.equal(a.results[0].status, "valid");
  assert.deepEqual(await list(sale), []);
  assert.equal((await api(sale, { op: "commit", rows })).status, 409);
  assert.equal(
    (await api(sale, { op: "commit", rows: [{ ...sample, name: "Khác" }], ticket: a.ticket })).status,
    409,
  );
  const b = await preview(manager, rows);
  const commit = { op: "commit", rows, ticket: a.ticket };
  const keys = [uuid(), uuid()];
  const racing = await Promise.all(keys.map((k) => api(sale, commit, k)));
  const key = keys[racing.findIndex((r) => r.status === 201)];
  assert.equal((await api(sale, commit, key)).status, 200);
  assert.equal((await api(sale, { ...commit, rows: [{ ...sample, name: "Khác" }] }, key)).status, 409);
  assert.deepEqual(racing.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await api(manager, { ...commit, ticket: b.ticket })).status, 409);
  assert.equal((await (await api(manager, { op: "search", query: "CUA THU" })).json()).data.total, 1);
  assert.equal((await list(sale))[0].code, "00007");
  assert.equal((await list(manager))[0].id, (await list(director))[0].id);
  assert.deepEqual(await list(sale2), []);
  assert.deepEqual(await list(stranger), []);
  const hidden = await preview(sale2, [
    { ...sample, id: "009", name: "Khác", phone: "0900000007", taxId: "" },
  ]);
  assert.deepEqual(hidden.results[0].reasons, ["Điện thoại đã có trong CRM"]);
  assert.equal(JSON.stringify(hidden).includes(sample.name), false);
  const other = {
    ...sample,
    id: "00008",
    name: "Cửa thử Bình",
    phone: "",
    taxId: "",
    line: 3,
    rep: sale.sub,
    contact: "Liên hệ mẫu",
    interest: "Mẫu",
    address: "Mẫu",
    note: "Thử",
  };
  const mixed = [
    sample,
    other,
    { ...other, line: 4, id: "009", name: "CuA thu an" },
    { ...other, line: 5, id: "010", name: "Sai đội", rep: sale2.sub },
  ];
  const pre = await preview(manager, mixed);
  assert.deepEqual(
    pre.results.map((x: { status: string }) => x.status),
    ["duplicate", "valid", "possible", "error"],
  );
  // Họ tên trong hồ sơ dùng thay nhãn khi nhân viên được thêm ở mục Người dùng.
  await admin.query("delete from crm.web_staff where actor=$1", [sale.sub]);
  await admin.query(
    "insert into sys.people(tenant,actor,email,full_name,kind) values($1,$2,'sale@example.test','Sale giả định Hồ sơ','staff')",
    [tenant, sale.sub],
  );
  const named = { ...other, rep: "sale giả định hồ sơ" };
  assert.deepEqual(
    (await (await api(manager)).json()).data.holders.map((h: { label: string }) => h.label),
    ["Sale giả định Hồ sơ"],
  );
  assert.deepEqual((await (await api(sale)).json()).data.holders, []);
  for (const user of [manager, sale])
    assert.equal((await preview(user, [named])).results[0].status, "valid");
  assert.equal((await preview(sale2, [named])).results[0].status, "error");
  const report = { op: "report", rows: mixed, ticket: pre.ticket };
  for (const u of [sale, manager]) assert.equal((await api(u, report)).status, 403);
  await grant(manager, "customer:export");
  const exported = await api(manager, report);
  assert.equal(exported.status, 200);
  const result = await readXlsx(await exported.arrayBuffer());
  assert.deepEqual(
    result[0].rows.slice(1).map((r) => r[0]),
    ["2", "4"],
  );
  assert.equal((await one("select rows from sys.exports where tenant=$1", [tenant])).rows, 2);
  const confirmed = await api(manager, { ...report, op: "commit" });
  assert.equal(confirmed.status, 201);
  const after = { ...report, receipt: (await confirmed.json()).data.receipt, previous: pre.results };
  assert.equal((await api(manager, { ...after, receipt: uuid() })).status, 403);
  const previous = await api(manager, after);
  assert.equal(previous.status, 200);
  assert.deepEqual((await readXlsx(await previous.arrayBuffer()))[0].rows, result[0].rows);
  assert.equal((await list(sale)).length, 2);
  assert.equal((await list(sale2)).length, 0);
  assert.equal((await runtime.query("select * from crm.customer_directory()")).rowCount, 0);
  for (const person of [manager, sale, sale2, dealer, director, stranger]) {
    await as(person, async (db) => {
      const directory = await db.query("select id from crm.customer_directory() order by id");
      const scoped = await db.query(
        "select id from crm.customer_profiles where erased_at is null order by id",
      );
      assert.deepEqual(directory.rows, scoped.rows);
    });
  }
  assert.equal((await preview(sale, [{ ...other, rep: sale2.sub }])).results[0].status, "error");
  const count = await one(
    "select sum(created)::int n,sum(rejected)::int rejected,sum(matched)::int matched from crm.customer_imports where tenant=$1",
    [tenant],
  );
  assert.deepEqual(count, { n: 2, rejected: 1, matched: 2 });
  await grant(sale, "web.privacy:read", "web.privacy:update");
  await grant(manager, "web.privacy:read", "web.privacy:update", "web.privacy:approve");
  const subject = (
    await one("select id from crm.customer_profiles where tenant=$1 and legacy_code='00008'", [tenant])
  ).id;
  assert.equal(
    (await web(sale, { op: "privacy.request", kind: "customer", id: subject, reason: "Yêu cầu xóa" })).status,
    200,
  );
  const asked = await one("select id,version from crm.erasures where subject=$1", [subject]);
  assert.equal(
    (await web(manager, { op: "privacy.decide", ...asked, approve: true, checked: true })).status,
    200,
  );
  assert.equal((await list(sale)).length, 1);
  const more = Array.from({ length: 42 }, (_, i) => ({
    ...sample,
    id: "M" + i,
    name: "Thử thêm " + i,
    phone: "",
    taxId: "",
    line: i + 2,
  }));
  const check = await preview(sale, more);
  assert.equal((await api(sale, { op: "commit", rows: more, ticket: check.ticket })).status, 201);
  const first = (await (await api(sale)).json()).data;
  assert.equal(first.customers.length, 40);
  const last = (await (await api(sale, { op: "search", query: "", after: first.next })).json()).data;
  assert.equal(last.customers.length, 3);
  assert.equal(last.next, null);
  assert.deepEqual(
    await one(
      "select contact_name,address,note,interest from crm.customer_profiles where tenant=$1 and legacy_code='00008'",
      [tenant],
    ),
    { contact_name: null, address: null, note: null, interest: null },
  );
});
