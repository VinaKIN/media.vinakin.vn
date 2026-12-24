import assert from "node:assert/strict";
import { randomBytes, randomUUID as uuid } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { Client, Pool } from "pg";
import sharp from "sharp";
import { setup } from "./fixtures/privacy-suite";
import { work } from "../modules/visits/server/work";
import { endpoints, type Snapshot } from "../modules/visits/api";
import { dayOf, monday, type Op, type Trip } from "../modules/visits/logic/routes";

test("Đi tuyến · PostgreSQL thật, giao dịch và phạm vi nhóm", async (t) => {
  const connectionString = process.env.TEST_PG_URL;
  if (!connectionString || !["localhost", "127.0.0.1"].includes(new URL(connectionString).hostname))
    throw Error("Requires local test service");
  const root = new Client({ connectionString });
  await root.connect();
  const name = "vk_visit_test_" + uuid().replaceAll("-", "");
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
  const { as, tenant, grant, manager, sale, sale2, dealer, director, stranger, one, g } = await setup({
    admin,
    runtime,
    intake: runtime,
  });
  type User = typeof sale;
  const policy = {
    key: randomBytes(32),
    revision: "test",
    notice: "Test",
    days: 1,
    config: { radius: 150, minimum: 0, accuracy: 50, skew: 10 },
  };
  const path = "http://localhost/api/work/";
  const read = (user: User) => as(user, (db, m) => work(new Request(path + "routes"), db, m, policy));
  const view = async (user: User): Promise<Snapshot> => {
    const r = await read(user);
    assert.equal(r.status, 200);
    return r.json();
  };
  assert.equal((await read(sale)).status, 403);
  for (const user of [manager, sale, sale2, dealer, director, stranger]) {
    await grant(user, "visit:read", "visit:update", "visit:create", "visit:approve", "customer:read");
    await admin.query(
      "insert into work.visit_permissions select tenant,actor,'test',now()+interval '1 hour' from crm.members where actor=$1",
      [user.sub],
    );
  }
  assert.equal((await read(dealer)).status, 403);
  const stop = uuid(),
    route = uuid(),
    day = dayOf(new Date().toISOString());
  await grant(sale, "customer:create");
  const customer = await as(sale, async (db) => {
    const id = (
      await db.query(
        "insert into crm.records(tenant,resource,team,assignee,title) values($1,'customer',$2,$3,'Khách thử') returning id",
        [tenant, g, sale.sub],
      )
    ).rows[0].id;
    await db.query("insert into crm.customer_profiles(tenant,id,name) values($1,$2,'Khách thử')", [tenant, id]);
    return id as string;
  });
  const post = async (user: User, action: string, data: unknown, key: string, scope?: string) => {
    const headers = {
      "Content-Type": "application/json",
      "X-Visit-Scope": scope ?? (await view(user)).scope,
      "Idempotency-Key": key,
    };
    return as(user, (db, m) =>
      work(new Request(path + action, { headers, method: "POST", body: JSON.stringify(data) }), db, m, policy),
    );
  };
  const run = (user: User, version: number, op: Op, id: string = route, key: string = uuid()) =>
    post(user, endpoints[op.action], { route: id, op, version, key }, key);
  const success = async (r: Promise<Response>): Promise<Trip> => {
    const result = await r;
    assert.equal(result.status, 200);
    return result.json();
  };
  const plan: Op = {
    action: "plan",
    week: monday(day),
    title: "Tuyến thử",
    points: [{ id: stop, site: "Cửa hàng thử", day, time: "08:00", customer }],
  };
  assert.equal((await run(sale2, 0, plan)).status, 403);
  assert.equal(
    (
      await post(
        sale,
        "route.plan",
        { route, op: plan, version: 0, key: uuid() },
        uuid(),
        (await view(manager)).scope,
      )
    ).status,
    403,
  );
  const first = uuid();
  await success(run(sale, 0, plan, route, first));
  assert.equal((await success(run(sale, 0, plan, route, first))).version, 1);
  assert.equal((await run(sale, 0, { ...plan, title: "Khác" }, route, first)).status, 409);
  for (const outsider of [stranger, sale2]) assert.equal((await view(outsider)).routes.length, 0);
  assert.equal((await view(manager)).routes.length, 1);
  assert.deepEqual(
    (await view(manager)).staff.map((x) => x.id),
    [sale.sub],
  );
  assert.deepEqual(
    (await view(sale)).staff.map((x) => x.id),
    [sale.sub],
  );
  assert.equal((await view(stranger)).staff.length, 0);
  assert.equal((await view(director)).staff.length, 2);
  await success(run(sale, 1, plan));
  await success(run(sale, 2, { action: "submit" }));
  const approve: Op = { action: "decide", accept: true, reason: "" };
  await assert.rejects(run(sale, 3, approve), /quyền/);
  await success(run(manager, 3, approve));
  const second = uuid();
  await success(run(sale, 0, plan, second));
  await success(run(sale, 1, { action: "submit" }, second));
  await success(run(manager, 2, approve, second));
  const photo =
    "data:image/jpeg;base64," +
    (
      await sharp({ create: { width: 100, height: 100, channels: 3, background: "red" } })
        .jpeg()
        .toBuffer()
    ).toString("base64");
  const position = { lat: 10.11111, lng: 106, accuracy: 9 };
  const enter: Op = {
    action: "in",
    stop,
    photo,
    deviceAt: new Date().toISOString(),
    reason: "",
    offline: false,
    position,
  };
  assert.equal((await run(sale, 4, { ...enter, photo: "invalid" })).status, 400);
  const race = await Promise.allSettled([success(run(sale, 4, enter)), success(run(sale, 3, enter, second))]);
  assert.equal(race.filter((v) => v.status === "fulfilled").length, 1);
  const winner = race.find((v) => v.status === "fulfilled")!.value,
    active = winner.id;
  const event = winner.stops[0].events[0];
  assert.deepEqual(event.issues, ["NEW"]);
  const packed = await one("select body from work_private.evidence where tenant=$1 and id=$2", [tenant, event.id]);
  assert.ok(!packed.body.includes("10.11111"));
  const open = (user: User) =>
    post(user, "visit.open", { route: active, key: event.id, reason: "Kiểm tra" }, uuid());
  assert.equal((await open(manager)).status, 403);
  await grant(manager, "visit_evidence:read");
  assert.deepEqual((await (await open(manager)).json()).position, position);
  const location = await (
    await post(
      manager,
      "visit.open",
      { route: active, key: event.id, reason: "Xem tuyến", positionOnly: true },
      uuid(),
    )
  ).json();
  assert.deepEqual(location.position, position);
  assert.ok(!Object.hasOwn(location, "photo"));
  await grant(sale2, "visit_evidence:read");
  await assert.rejects(open(sale2), /quyền/);
  const report = { person: "", stock: "", needs: "", brand: "", feedback: "", result: "Đã gặp" };
  const out = await success(run(sale, winner.version, { ...enter, action: "out", report }, active));
  assert.ok(out.stops[0].events[1].issues.includes("DUP"));
  const review: Op = { action: "review", accept: true, reason: "Đã đối chiếu", stop, verifySite: true };
  await assert.rejects(run(director, out.version, review, active), /quyền/);
  assert.equal((await view(sale)).routes.find((r) => r.id === active)?.version, out.version);
  const verified = await success(run(manager, out.version, review, active));
  const cost = await success(
    run(sale, verified.version, { action: "expense", amount: 12345, category: "Di chuyển", note: "" }, active),
  );
  await success(run(sale, cost.version, { action: "finish", summary: "Đã xong" }, active));
  assert.equal(
    Number((await one("select amount_vnd from work.expense_requests where route=$1", [active])).amount_vnd),
    12345,
  );
  const next = active === route ? second : route;
  const repeat = await success(run(sale, next === route ? 4 : 3, enter, next));
  assert.equal(repeat.stops[0].events[0].distance, 0);
  assert.equal((await one("select count(*)::int n from work.evidence_reads where tenant=$1", [tenant])).n, 3);
  await admin.query("update work_private.evidence set expires=now() where tenant=$1", [tenant]);
  await assert.rejects(open(manager), /quyền/);
  await admin.query("select work_private.purge_expired()");
  assert.equal((await one("select count(*)::int n from work_private.evidence where tenant=$1", [tenant])).n, 0);
  await admin.query("delete from work.visit_permissions where actor=$1", [sale.sub]);
  assert.equal((await read(sale)).status, 403);
});
