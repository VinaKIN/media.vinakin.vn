import { createClient } from "redis";
import { groupApi } from "../lib/group/server";
import { fixtureGrants } from "./fixtures/roles";
import { records, failure } from "../lib/crm/records";
import { enqueue, processJob, replay, tick } from "../lib/crm/delivery";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID as uuid } from "node:crypto";
import { Pool, Client } from "pg";
import { generateSecret, generateSync } from "otplib";
import {
  transaction,
  verifyChain,
  hash,
  totp,
  recover,
} from "../lib/crm/security";
test("isolated fresh install and upgrade with real PostgreSQL", async (t) => {
  const connectionString = process.env.TEST_PG_URL;
  if (
    !connectionString ||
    !["127.0.0.1", "localhost"].includes(new URL(connectionString).hostname)
  )
    throw Error("TEST_PG_URL must point to local disposable PostgreSQL");
  const root = new Client({ connectionString });
  await root.connect();
  const name = "vk_test_" + uuid().replaceAll("-", "");
  await root.query("create database " + name);
  const url = new URL(connectionString);
  url.pathname = "/" + name;
  const db = new Pool({ connectionString: url.href });
  const runtimeUrl = new URL(url),
    workerUrl = new URL(url);
  runtimeUrl.username = name + "_app";
  workerUrl.username = name + "_jobs";
  runtimeUrl.password = uuid();
  workerUrl.password = uuid();
  const runtime = new Pool({
    connectionString: runtimeUrl.href,
    max: 1,
    options: "-c role=crm_runtime",
  });
  const parallel = new Pool({
    connectionString: runtimeUrl.href,
    options: "-c role=crm_runtime",
  });
  const delivery = new Pool({
    connectionString: workerUrl.href,
    options: "-c role=crm_delivery",
  });
  t.after(async () => {
    await Promise.all([
      runtime.end(),
      parallel.end(),
      delivery.end(),
      db.end(),
    ]);
    await root.query("drop database " + name);
    await root.query(
      "drop role if exists " + runtimeUrl.username + "," + workerUrl.username,
    );
    await root.end();
  });
  const migrate = async (file: string) => {
    const c = await db.connect();
    try {
      await c.query(readFileSync("db/" + file + ".sql", "utf8"));
    } catch (e) {
      await c.query("rollback");
      throw e;
    } finally {
      c.release();
    }
  };
  await migrate("001_core");
  for (const [login, group] of [
    [runtimeUrl, "crm_runtime"],
    [workerUrl, "crm_delivery"],
  ] as const) {
    await root.query(
      "create role " +
        login.username +
        " login nosuperuser nobypassrls in role " +
        group +
        " password '" +
        login.password +
        "'",
    );
  }
  const tenant = uuid(),
    other = uuid(),
    g = uuid(),
    h = uuid(),
    d = uuid(),
    e = uuid();
  async function member(
    tid: string,
    role: string,
    team: string,
    dealer: string,
  ) {
    const actor = uuid(),
      sid = uuid(),
      cert = uuid() + uuid();
    await db.query("insert into crm.members values($1,$2,$3,$4,$5,true)", [
      tid,
      actor,
      role,
      team,
      dealer,
    ]);
    await db.query(
      "insert into crm.sessions values($1,$2,$3,$4,now()+interval '1 hour',false)",
      [sid, tid, actor, cert],
    );
    await db.query(
      "insert into crm.grants select $1,$2,'project',unnest(array['read','create','update','export','replay'])",
      [tid, actor],
    );
    return {
      sub: actor,
      sid,
      cnf: { "x5t#S256": cert },
      iat: 1,
      exp: 2,
      nbf: 1,
    };
  }
  const a = await member(tenant, "director", g, d),
    b = await member(other, "director", g, d),
    manager = await member(tenant, "manager", g, d),
    manager2 = await member(tenant, "manager", h, e),
    sale = await member(tenant, "sale", g, d),
    dealer = await member(tenant, "dealer", g, d),
    dealer2 = await member(tenant, "dealer", h, e);
  const id = uuid();
  const add = (pool: Pool, k: string) =>
    transaction(pool, a, (c) =>
      c.query(
        "insert into crm.records(tenant,id,resource,team,assignee,shared,title) values($1,$2,'project',$3,$4,$5,'sample')",
        [tenant, k, g, sale.sub, d],
      ),
    );
  await add(runtime, id);
  await migrate("002_workflows");
  await migrate("003_sessions");
  const visible = (u: typeof a) =>
    transaction(runtime, u, (c) =>
      c.query("select id from crm.records where id=$1", [id]),
    ).then((x) => x.rowCount);
  assert.equal(
    (await runtime.query("select current_user")).rows[0].current_user,
    "crm_runtime",
  );
  assert.equal((await runtime.query("select * from crm.records")).rowCount, 0);
  for (const u of [a, manager, sale, dealer]) assert.equal(await visible(u), 1);
  for (const u of [b, manager2, dealer2]) assert.equal(await visible(u), 0);
  await assert.rejects(
    transaction(runtime, a, (c) =>
      c.query("update crm.records set tenant=$1", [other]),
    ),
  );
  await assert.rejects(runtime.query("select * from vault.cost_ledger"));
  await db.query("update crm.members set enabled=false where actor=$1", [
    manager.sub,
  ]);
  await assert.rejects(visible(manager));
  await Promise.all(Array.from({ length: 5 }, () => add(parallel, uuid())));
  const lock = () =>
    transaction(parallel, a, (c) =>
      c.query(
        "insert into crm.project_locks(tenant,project,owner_id,starts,ends,protected_until) select $1,$2,$3,now(),now()+interval '1 hour',now()+interval '1 hour'",
        [tenant, id, a.sub],
      ),
    );
  const result = await Promise.allSettled([lock(), lock()]);
  assert.equal(result.filter((r) => r.status === "fulfilled").length, 1);
  await assert.rejects(
    transaction(runtime, sale, (c) =>
      c.query("update crm.records set title='blocked' where id=$1", [id]),
    ),
    /protected/,
  );
  const adjacent = await db.query(
    "select tstzrange(starts,protected_until,'[)') @> protected_until as includes_end from crm.project_locks",
  );
  assert.equal(adjacent.rows[0].includes_end, false);
  const key = uuid(),
    payload = { id, resource: "project", version: 1 };
  const push = (version = 1, k = key) =>
    transaction(runtime, a, (c, m) =>
      enqueue(c, m, { ...payload, version }, "accounting", k),
    );
  const job = await push();
  assert.equal(await push(), job);
  await assert.rejects(push(2));
  let calls = 0;
  const mock = () => ({
    supportsKey: true,
    send: async () => {
      calls++;
      return 400;
    },
  });
  await assert.rejects(
    tick(
      delivery,
      a,
      {
        rPush: async () => {
          throw Error("redis unavailable");
        },
        lPop: async () => null,
      },
      mock,
    ),
  );
  const consume = () => processJob(delivery, a, job, mock);
  assert.deepEqual((await Promise.all([consume(), consume()])).sort(), [
    "dead",
    "idle",
  ]);
  assert.equal(calls, 1);
  await transaction(delivery, a, (c, m) => replay(c, m, job));
  assert.equal(
    await processJob(delivery, a, job, () => ({
      supportsKey: true,
      send: async (_, k) => (k === key ? 204 : 400),
    })),
    "sent",
  );
  const abandoned = await push(1, uuid());
  await transaction(delivery, a, (c) =>
    c.query(
      "update crm.webhook_idempotency set state='leased',until_at=now()-interval '5 seconds' where id=$1",
      [abandoned],
    ),
  );
  assert.equal(
    await processJob(delivery, a, abandoned, () => ({
      ...mock(),
      supportsKey: false,
    })),
    "reconcile",
  );
  assert.equal(calls, 1);
  const ledger = async () =>
    (
      await db.query(
        "select * from crm.audit_log where tenant=$1 order by seq",
        [tenant],
      )
    ).rows;
  const rows = await ledger();
  const checkpoint = {
    tenant,
    seq: rows.length,
    hash: rows.at(-1).row_hash.toString("hex"),
  };
  assert.ok(verifyChain(rows, checkpoint));
  for (const invalid of [
    rows.slice(1),
    rows.slice(0, -1),
    rows.slice().reverse(),
    [{ ...rows[0], event: "changed" }, ...rows.slice(1)],
  ])
    assert.ok(!verifyChain(invalid, checkpoint));
  await assert.rejects(
    transaction(runtime, a, async (c) => {
      await c.query("update crm.records set title='changed'");
      throw Error("rollback");
    }),
  );
  assert.equal((await ledger()).length, rows.length);
  for (const q of [
    "update crm.audit_log set seq=0",
    "delete from crm.audit_log",
    "truncate crm.audit_log",
  ]) {
    await assert.rejects(runtime.query(q));
    await assert.rejects(db.query(q));
  }
  const secret = generateSecret();
  await db.query(
    "insert into authn.factor(actor,cipher,key_version) values($1,$2,'fixture')",
    [a.sub, hash(uuid())],
  );
  const factor = await db.connect();
  try {
    await factor.query("begin");
    // Mã chỉ sống trong khoảng 30 giây: sắp hết khoảng thì chờ sang khoảng mới rồi mới tạo.
    const left = 30_000 - (Date.now() % 30_000);
    if (left < 3_000) await new Promise((r) => setTimeout(r, left + 50));
    const token = generateSync({ secret }),
      kms = { decrypt: async () => Buffer.from(secret) };
    assert.equal(await totp(factor, a.sub, token), false);
    assert.ok(await totp(factor, a.sub, token, kms));
    assert.equal(await totp(factor, a.sub, token, kms), false);
    const code = uuid();
    await factor.query("insert into authn.recovery values($1,$2)", [
      a.sub,
      hash(code),
    ]);
    assert.ok(await recover(factor, a.sub, code));
    assert.equal(await recover(factor, a.sub, code), false);
    await factor.query("commit");
  } finally {
    factor.release();
  }
  const old = hash(uuid());
  await db.query("insert into authn.refreshes(digest,sid) values($1,$2)", [
    old,
    b.sid,
  ]);
  const rotate = async () =>
    (
      await db.query("select authn.rotate($1,$2,$3) ok", [
        old,
        hash(uuid()),
        b.cnf["x5t#S256"],
      ])
    ).rows[0].ok;
  assert.deepEqual((await Promise.all([rotate(), rotate()])).sort(), [
    false,
    true,
  ]);
  await assert.rejects(visible(b));
  assert.equal((await delivery.query("select * from crm.records")).rowCount, 0);
  const upgrades = [
    "004_rbac_context",
    "005_resource_scope",
    "006_approvals",
    "007_lock_policy",
    "008_security_hardening",
    "009_group",
  ];
  await t.test("empty cluster through 009", async () => {
    const fresh = new URL(url);
    fresh.pathname = "/" + name + "_empty";
    await root.query("create database " + name + "_empty");
    const empty = new Client({ connectionString: fresh.href });
    await empty.connect();
    try {
      for (const f of [
        "001_core",
        "002_workflows",
        "003_sessions",
        ...upgrades,
      ])
        await empty.query(readFileSync("db/" + f + ".sql", "utf8"));
    } finally {
      await empty.end();
      await root.query("drop database " + name + "_empty");
    }
  });
  for (const migration of upgrades) await migrate(migration);
  assert.equal(await visible(a), 0);
  await db.query("update crm.members set enabled=true where actor=$1", [
    manager.sub,
  ]);
  await db.query("update crm.role_contexts set active=true where actor=$1", [
    manager.sub,
  ]);
  await db.query("update crm.sessions set revoked=false where sid=$1", [b.sid]);
  for (const u of [a, b, manager, manager2, sale, dealer, dealer2]) {
    const role = (
      await db.query("select position from crm.members where actor=$1", [u.sub])
    ).rows[0].position;
    const rights = fixtureGrants(role);
    await db.query(
      "insert into crm.grants(tenant,actor,position,resource,op,reviewed) select tenant,actor,position,r,op,true from crm.members cross join unnest($2::text[],$3::text[]) as x(r,op) where actor=$1 on conflict (tenant,actor,position,resource,op) do update set reviewed=true",
      [u.sub, rights.map((x) => x[0]), rights.map((x) => x[1])],
    );
  }
  const api = async (
    u: typeof a,
    input: string | object,
    connections = runtime,
  ) => {
    const req =
      typeof input === "string"
        ? new Request("http://localhost/api/records" + input)
        : new Request("http://localhost/api/records", {
            method: "POST",
            body: JSON.stringify(input),
          });
    return transaction(connections, u, (c, m) => records(req, c, m)).catch(
      failure,
    );
  };
  await t.test("selected context, RLS and direct record access", async () => {
    for (const u of [a, manager, sale])
      assert.equal((await api(u, "?id=" + id)).status, 200);
    for (const u of [dealer, dealer2, manager2, b])
      assert.equal((await api(u, "?id=" + id)).status, 404);
    assert.equal((await api(a, "?export=1")).status, 403);
    assert.equal(
      (await api(sale, { op: "create", resource: "project", title: "test" }))
        .status,
      403,
    );
    assert.equal(
      (
        await api(sale, {
          op: "create",
          resource: "deal",
          title: "fake",
          tenant: other,
        })
      ).status,
      400,
    );
    for (const r of ["customer", "contact", "activity", "deal", "order"]) {
      const body = { op: "create", resource: r, title: "Sample" };
      const added = await api(sale, body);
      assert.equal(added.status, 200);
      const record = await added.json();
      assert.equal((await api(manager, "?id=" + record.id)).status, 200);
      assert.equal((await api(manager2, "?id=" + record.id)).status, 404);
      assert.equal(
        (
          await api(sale, {
            op: "update",
            id: record.id,
            version: 1,
            title: "edit",
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await api(sale, {
            op: "update",
            id: record.id,
            version: 1,
            title: "stale",
          })
        ).status,
        409,
      );
    }
    await db.query(
      "insert into crm.role_contexts values($1,$2,'sale',$3,null,true)",
      [tenant, a.sub, g],
    );
    await db.query(
      "insert into crm.grants(tenant,actor,position,resource,op,reviewed) values($1,$2,'sale','project','read',true)",
      [tenant, a.sub],
    );
    await db.query(
      "update crm.sessions set selected_role='sale' where sid=$1",
      [a.sid],
    );
    assert.equal((await api(a, "?id=" + id)).status, 404);
    await db.query(
      "update crm.sessions set selected_role='director' where sid=$1",
      [a.sid],
    );
    assert.equal((await api(a, "?id=" + id)).status, 200);
    await assert.rejects(runtime.query("select title from crm.records"));
    await assert.rejects(runtime.query("select * from vault.cost_ledger"));
    await assert.rejects(delivery.query("select * from vault.cost_ledger"));
    await db.query("update crm.role_contexts set active=false where actor=$1", [
      manager2.sub,
    ]);
    assert.equal((await api(manager2, "")).status, 401);
    await db.query("update crm.role_contexts set active=true where actor=$1", [
      manager2.sub,
    ]);
  });
  await t.test(
    "two distinct approvals, reason, stale decisions, published sharing",
    async () => {
      const added = await api(sale, {
        op: "create",
        resource: "quote",
        title: "Q1",
      });
      const record = await added.json();
      const submit = { op: "submit", id: record.id, version: 1 };
      const approve = {
        op: "approve",
        id: record.id,
        version: 1,
        level: 1,
        accept: true,
      };
      assert.equal((await api(sale, submit)).status, 403);
      await db.query(
        "insert into crm.grants(tenant,actor,position,resource,op,reviewed) select tenant,actor,position,'quote',x.op,true from crm.members cross join unnest(array['submit','approve']) x(op) where tenant=$1 and position<>'dealer'",
        [tenant],
      );
      assert.equal((await api(sale, submit)).status, 200);
      assert.equal((await api(sale, approve)).status, 403);
      assert.equal((await api(manager2, approve)).status, 404);
      assert.equal((await api(a, { ...approve, level: 2 })).status, 409);
      assert.equal(
        (await api(manager, { ...approve, accept: false })).status,
        400,
      );
      assert.equal(
        (
          await api(manager, {
            ...approve,
            accept: false,
            reason: "Revision required",
          })
        ).status,
        200,
      );
      const edit = { op: "update", id: record.id, title: "Q2", version: 1 };
      assert.equal((await api(sale, edit)).status, 200);
      assert.equal((await api(sale, { ...submit, version: 2 })).status, 200);
      assert.equal(
        (await api(manager, { ...approve, version: 2 })).status,
        200,
      );
      assert.equal(
        (await api(sale, { ...edit, version: 2, title: "Q3" })).status,
        200,
      );
      assert.equal(
        (await api(a, { ...approve, version: 2, level: 2 })).status,
        409,
      );
      assert.equal((await api(sale, { ...submit, version: 3 })).status, 200);
      assert.equal(
        (await api(a, { ...approve, version: 3, level: 2 })).status,
        409,
      );
      const concurrent = () =>
        api(manager, { ...approve, version: 3 }, parallel);
      assert.equal(
        (await Promise.all([concurrent(), concurrent()])).filter((r) => r.ok)
          .length,
        1,
      );
      await transaction(db, a, (c) =>
        c.query("update crm.records set shared=$1 where id=$2", [d, record.id]),
      );
      assert.equal((await api(dealer, "?id=" + record.id)).status, 404);
      assert.equal(
        (await api(a, { ...approve, version: 3, level: 2 })).status,
        200,
      );
      assert.equal((await api(dealer, "?id=" + record.id)).status, 200);
      assert.equal((await api(dealer2, "?id=" + record.id)).status, 404);
      assert.equal((await api(dealer, { ...edit, version: 3 })).status, 403);
      assert.equal((await api(sale, { ...edit, version: 3 })).status, 409);
    },
  );
  await t.test(
    "deny missing duration, lock collision, deadline and transfer",
    async () => {
      const project = (
        await db.query(
          "select id from crm.records where tenant=$1 and id<>$2 and resource='project' limit 1",
          [tenant, id],
        )
      ).rows[0].id;
      const cmd = { op: "protect", id: project };
      assert.equal((await api(sale, cmd)).status, 503);
      await db.query("insert into crm.lock_policy values($1,60,10,30)", [
        tenant,
      ]);
      const take = () => api(sale, cmd, parallel);
      const pair = await Promise.all([take(), take()]);
      assert.deepEqual(pair.map((r) => r.status).sort(), [200, 409]);
      const lockId = (await pair.find((r) => r.ok)?.json()).id;
      assert.equal(
        (await api(manager, { op: "transfer", id: project, lockId })).status,
        200,
      );
      assert.equal(
        (
          await db.query(
            "select 1 from crm.project_locks where id=$1 and ends-starts=interval '60 seconds' and protected_until-ends=interval '10 seconds'",
            [lockId],
          )
        ).rowCount,
        1,
      );
    },
  );
  await t.test(
    "hub shares a transaction and isolates project, chat and approved metadata",
    async () => {
      const call = (
        user: typeof a,
        body?: object,
        media = false,
        pool = runtime,
      ) => {
        const req = new Request(
          "http://localhost/api/" + (media ? "media" : "group"),
          body ? { method: "POST", body: JSON.stringify(body) } : {},
        );
        return transaction(pool, user, (c, m) => groupApi(req, c, m)).catch(
          failure,
        );
      };
      assert.equal((await call(a)).status, 403);
      await db.query(`insert into crm.hub_routes values ($1,$2,$3,$4)`, [
        tenant,
        d,
        g,
        sale.sub,
      ]);
      await db.query(`insert into crm.grants(tenant,actor,position,resource,op,reviewed)
      select tenant,actor,position,'hub.'||k,op,true from crm.members cross join (values ('read','read'),('media','read'),('internal','read'),('register','create'),('publish','create'),('message','create'),('request','create'),('sample','create'),('review','approve'),('quote','approve'),('order','create'),('advance','update')) x(k,op)`);
      const drawing = uuid();
      const file = {
        op: "publish",
        brand: "Ponzio",
        kind: "Bản vẽ",
        previous: 0,
        objectId: drawing,
      };
      assert.equal(
        (await call(a, { ...file, cost: "SENTINEL" }, true)).status,
        400,
      );
      assert.equal((await call(dealer, file, true)).status, 403);
      assert.equal((await call(a, file, true)).status, 201);
      assert.equal((await call(a, file, true)).status, 409);
      assert.deepEqual(await (await call(b, undefined, true)).json(), []);
      const reg = {
        op: "register",
        name: "Demo",
        address: "Số 1",
        brand: "Ponzio",
        partner: "Chủ nhà",
      };
      assert.equal((await call(dealer, { ...reg, tenant: other })).status, 400);
      assert.equal((await call(dealer, reg)).status, 201);
      assert.equal(
        (await call(dealer, { ...reg, address: "  Số   1 " })).status,
        409,
      );
      const read = async (u: typeof a) => (await call(u)).json();
      const { projects } = await read(dealer);
      assert.equal(projects.length, 1);
      for (const u of [manager2, dealer2, b])
        assert.equal((await read(u)).projects.length, 0);
      for (const u of [a, manager, sale])
        assert.equal((await read(u)).projects.length, 1);
      const append = (user: typeof a, revision: number, action: object) =>
        call(
          user,
          { op: "append", project: projects[0].id, revision, action },
          false,
          parallel,
        );
      const internal = { op: "message", internal: true, text: "private" };
      assert.equal(
        (await append(dealer2, 0, { op: "request", drawing })).status,
        404,
      );
      assert.equal((await append(manager, 0, internal)).status, 201);
      assert.equal((await read(dealer)).events.length, 0);
      assert.equal((await read(a)).events.length, 1);
      assert.equal(
        (await append(dealer, 0, { op: "request", drawing })).status,
        201,
      );
      assert.equal(
        (
          await append(sale, 1, {
            op: "sample",
            drawing,
            finish: "Graphite",
            light: "4000K",
          })
        ).status,
        201,
      );
      const review = { op: "review", accept: true, reason: "" };
      assert.equal((await append(a, 2, review)).status, 409);
      const pair = await Promise.all([
        append(manager, 2, review),
        append(manager, 2, review),
      ]);
      assert.deepEqual(pair.map((p) => p.status).sort(), [201, 409]);
      assert.equal((await append(a, 3, review)).status, 201);
      assert.equal(
        (await append(a, 4, { op: "quote", amount: 50000000 })).status,
        201,
      );
      assert.equal((await append(dealer, 5, { op: "order" })).status, 201);
      assert.equal((await append(sale, 6, { op: "advance" })).status, 201);
      assert.equal((await read(dealer)).events.length, 7);
      assert.equal(
        (await runtime.query("select * from crm.hub_events")).rowCount,
        0,
      );
      await assert.rejects(
        transaction(runtime, a, (c) => c.query("delete from crm.hub_media")),
      );
      const trail = await ledger();
      assert.ok(
        verifyChain(trail, {
          tenant,
          seq: trail.length,
          hash: trail.at(-1).row_hash.toString("hex"),
        }),
      );
      assert.equal(trail.filter((r) => r.event.startsWith("hub_")).length, 10);
      await db.query(
        "update crm.grants set reviewed=false where actor=$1 and resource='hub.read'",
        [sale.sub],
      );
      assert.equal((await call(sale)).status, 403);
    },
  );
  await t.test("cost denied across roles and grant revocation", async () => {
    await db.query(
      "insert into vault.approvals values($1,$2,now()+interval '1 hour')",
      [tenant, a.sub],
    );
    await db.query("insert into vault.cost_ledger values($1,$2,$3,'fixture')", [
      tenant,
      id,
      hash("TEST_SENTINEL"),
    ]);
    const costAccess = () =>
      transaction(db, a, async (c) => {
        await c.query("set local role cost_reader");
        return (
          await c.query("select 1 from vault.cost_ledger where record_id=$1", [
            id,
          ])
        ).rowCount;
      });
    assert.equal(await costAccess(), 0);
    await db.query(
      "update crm.role_contexts set active=false where actor=$1 and position='sale'",
      [a.sub],
    );
    assert.equal(await costAccess(), 1);
    await db.query("delete from vault.approvals where actor=$1", [a.sub]);
    assert.equal(await costAccess(), 0);
    await db.query(
      "update crm.grants set reviewed=false where actor=$1 and resource='project' and op='read'",
      [manager.sub],
    );
    assert.equal((await api(manager, "?id=" + id)).status, 404);
  });
  await t.test(
    "real Redis queue and PostgreSQL delivery after upgrade",
    async () => {
      const url = process.env.TEST_REDIS_URL;
      if (!url || !["127.0.0.1", "localhost"].includes(new URL(url).hostname))
        throw Error("Local TEST_REDIS_URL required for worker");
      const redis = createClient({ url, socket: { reconnectStrategy: false } });
      await redis.connect();
      try {
        // Separate grant for the synthetic delivery principal, never part of the role matrix.
        await db.query(
          "update crm.grants set reviewed=true where actor=$1 and resource='project' and op in ('export','replay')",
          [a.sub],
        );
        const outboundKey = uuid();
        await push(1, outboundKey);
        const adapter = () => ({
          supportsKey: true,
          send: async (body: unknown, k: string) => {
            if (k !== outboundKey || JSON.stringify(body).includes("SENTINEL"))
              return 400;
            return 204;
          },
        });
        assert.equal(await tick(delivery, a, redis, adapter), "sent");
        assert.equal(await tick(delivery, a, redis, adapter), "idle");
        redis.destroy();
        await push(1, uuid());
        await assert.rejects(tick(delivery, a, redis, adapter));
        assert.equal(
          (
            await db.query(
              "select 1 from crm.webhook_idempotency where state='ready'",
            )
          ).rowCount,
          1,
        );
      } finally {
        if (redis.isOpen) redis.destroy();
      }
    },
  );
  const finalRows = await ledger();
  assert.ok(
    verifyChain(finalRows, {
      tenant,
      seq: finalRows.length,
      hash: finalRows.at(-1).row_hash.toString("hex"),
    }),
  );
});
