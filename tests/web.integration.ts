// Đợt 2 trên PostgreSQL và Redis thật. Chạy tuần tự với các tệp integration khác vì cùng tạo role của cụm.
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";
import { Client, Pool } from "pg";
import { closeIntake, handleIntake } from "../lib/web/server";
import { sign } from "../lib/web/signature";
import { postgresStore } from "../lib/web/store";
import { asOperator, type OperatorConfig } from "../lib/web/operator";
import { previewImport } from "../lib/web/importer";
import { customerFile, customerLines, importSuite, overlapSuite, privacySuite } from "./fixtures/privacy-suite";
import { repairSuite } from "./fixtures/repair-suite";
import { webSuite } from "./fixtures/web-suite";

function loopback(name: string) {
  const value = process.env[name];
  if (!value || !["127.0.0.1", "localhost"].includes(new URL(value).hostname))
    throw Error(name + " must point to a local disposable service");
  return value;
}

test("đợt 2 với PostgreSQL và Redis thật", async (t) => {
  const connectionString = loopback("TEST_PG_URL"),
    redisUrl = loopback("TEST_REDIS_URL");
  const root = new Client({ connectionString });
  await root.connect();
  const name = "vk_test_" + uuid().replaceAll("-", "");
  await root.query("create database " + name);
  const url = new URL(connectionString);
  url.pathname = "/" + name;
  const db = new Pool({ connectionString: url.href });
  const logins: string[] = [];
  const pools: Pool[] = [db];
  async function login(suffix: string, groups: string[], role: string) {
    const target = new URL(url);
    target.username = name + suffix;
    target.password = uuid();
    await root.query(
      `create role ${target.username} login nosuperuser nobypassrls in role ${groups.join(",")} password '${target.password}'`,
    );
    logins.push(target.username);
    const pool = new Pool({ connectionString: target.href, max: 12, options: "-c role=" + role });
    pool.on("error", () => undefined);
    pools.push(pool);
    return { pool, href: target.href };
  }
  t.after(async () => {
    await Promise.all(pools.map((p) => p.end()));
    // Không dùng "with (force)": kết nối đang đóng dở bị cắt sẽ báo lỗi muộn và làm hỏng cả tệp. Lệnh thường tự chờ tới 5 giây.
    await root.query("drop database " + name);
    if (logins.length) await root.query("drop role " + logins.join(","));
    await root.end();
  });

  const old = uuid(),
    team = uuid(),
    person = uuid();
  for (const file of readdirSync("db").sort()) {
    if (file.startsWith("010")) {
      // Nâng cấp trên cơ sở dữ liệu đã có khách, không chỉ trên bản trống.
      await db.query("insert into crm.members values($1,$2,'sale',$3,null,true)", [old, person, team]);
      await db.query("insert into crm.role_contexts values($1,$2,'sale',$3,null,true)", [old, person, team]);
      await db.query("alter table crm.records disable trigger user");
      await db.query(
        "insert into crm.records(tenant,resource,title,team,assignee) values($1,'customer','Khách cũ giả định',$2,$3)",
        [old, team, person],
      );
      await db.query("alter table crm.records enable trigger user");
    }
    const c = await db.connect();
    try {
      await c.query(readFileSync("db/" + file, "utf8"));
    } finally {
      c.release();
    }
  }
  assert.equal((await db.query("select 1 from crm.records where tenant=$1", [old])).rowCount, 1);

  const runtime = await login("_app", ["crm_runtime"], "crm_runtime"),
    intake = await login("_intake", ["crm_intake"], "crm_intake"),
    both = await login("_both", ["crm_intake", "crm_runtime"], "crm_intake");

  const env = { admin: db, runtime: runtime.pool, intake: intake.pool };
  await t.test("khách web, hồ sơ, đại lý", (s) => webSuite(s, env));
  await t.test("nhập khách", (s) => importSuite(s, env));
  await t.test("dữ liệu cá nhân", (s) => privacySuite(s, env));
  await t.test("lỗi đã sửa ở N8", (s) => repairSuite(s, env));
  await t.test("hai việc chồng lên nhau trên cùng một người", (s) => overlapSuite(s, env));

  await t.test("lệnh trên máy chủ: phiên thật, đúng vai trò cơ sở dữ liệu", async () => {
    const [org, sub, sid, thumb] = [uuid(), uuid(), uuid(), uuid() + uuid()];
    await db.query("insert into crm.members values($1,$2,'director',null,null,true)", [org, sub]);
    await db.query("insert into crm.role_contexts values($1,$2,'director',null,null,true)", [org, sub]);
    await db.query(
      "insert into crm.sessions(sid,tenant,actor,device,expires,selected_role) values($1,$2,$3,$4,now()+interval '1 hour','director')",
      [sid, org, sub, thumb],
    );
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const jwks = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), alg: "RS256", kid: "t" }] });
    const token = await new SignJWT({ sid, cnf: { "x5t#S256": thumb } })
      .setProtectedHeader({ alg: "RS256", kid: "t" })
      .setSubject(sub)
      .setIssuer("https://idp.example.test")
      .setAudience("crm")
      .setIssuedAt()
      .setNotBefore("0s")
      .setExpirationTime("5m")
      .sign(privateKey);
    const config = (more: Partial<OperatorConfig> = {}): OperatorConfig => ({
      CRM_OPERATOR_TOKEN: token,
      CRM_OPERATOR_CERT_HASH: thumb,
      CRM_ISSUER: "https://idp.example.test",
      CRM_AUDIENCE: "crm",
      CRM_JWKS: "https://idp.example.test/jwks",
      CRM_DATABASE_URL: runtime.href + "?options=-c%20role%3Dcrm_runtime",
      ...more,
    });
    const file = customerFile(customerLines().slice(0, 5));
    const run = (c: OperatorConfig) => asOperator(c, (client, m) => previewImport(client, m.tenant, file), jwks);
    await assert.rejects(run(config()), { code: "42501" });
    await db.query(
      "insert into crm.grants(tenant,actor,position,resource,op,reviewed) values($1,$2,'director','customer','import',true),($1,$2,'director','customer','create',true)",
      [org, sub],
    );
    assert.equal((await run(config())).create.length, 5);
    await assert.rejects(run(config({ CRM_OPERATOR_CERT_HASH: uuid() + uuid() })), /Reauthentication required/);
    await assert.rejects(run(config({ CRM_DATABASE_URL: url.href })), /Unsafe database role/);
    await db.query("update crm.sessions set revoked=true where sid=$1", [sid]);
    await assert.rejects(run(config()));
  });

  const tenant = uuid();
  await db.query("insert into crm.web_channels values($1,'gertio',true)", [tenant]);
  const occurred = new Date().toISOString();
  const data = (id: string) => ({ submission_id: id, purpose: "contact" as const, granted: false });
  const incoming = (id: string) => ({
    tenant,
    source: "gertio" as const,
    contentHash: "ab".repeat(32),
    receivedAt: occurred,
    event: {
      schema: "1" as const,
      event_id: uuid(),
      type: "consent.changed" as const,
      occurred_at: occurred,
      data: data(id),
    },
  });
  const events = async (ref: string) =>
    (await db.query("select 1 from crm.web_events where tenant=$1 and ref=$2", [tenant, ref])).rowCount;

  await t.test("login thuộc hai nhóm hoặc không phải crm_intake bị từ chối", async () => {
    await assert.rejects(postgresStore(both.pool).accept(incoming("HAI-NHOM")), /Unsafe database role/);
    await assert.rejects(postgresStore(runtime.pool).accept(incoming("RUNTIME")), /Unsafe database role/);
    await assert.rejects(postgresStore(db).accept(incoming("QUAN-TRI")), /Unsafe database role/);
    assert.equal(await events("HAI-NHOM"), 0);
  });

  await t.test("W3 mất kết nối giữa giao dịch: không ghi dở, gửi lại thành công", async () => {
    const store = postgresStore(intake.pool),
      one = incoming("DUT-1"),
      holder = await db.connect();
    try {
      await holder.query("begin");
      await holder.query("select pg_advisory_xact_lock(hashtextextended($1,10))", [tenant]);
      const attempt = store.accept(one).then(
        () => "stored",
        () => "lost",
      );
      // Chờ tới khi yêu cầu thật sự kẹt ở khóa rồi mới cắt kết nối.
      let pid: number | undefined;
      for (let i = 0; i < 100 && !pid; i++) {
        pid = (
          await db.query(
            "select pid from pg_stat_activity where usename=$1 and wait_event_type='Lock'",
            [logins[1]],
          )
        ).rows[0]?.pid;
        if (!pid) await new Promise((r) => setTimeout(r, 50));
      }
      assert.ok(pid);
      await db.query("select pg_terminate_backend($1)", [pid]);
      assert.equal(await attempt, "lost");
    } finally {
      await holder.query("rollback");
      holder.release();
    }
    assert.equal(await events("DUT-1"), 0);
    assert.equal(await store.accept(one), "stored");
    assert.equal(await store.accept(one), "duplicate");
    assert.equal(await events("DUT-1"), 1);
  });

  await t.test("route thật: cấu hình, giới hạn tốc độ qua Redis, mã trả lời", async () => {
    const secret = "gia-tri-gia-khong-dung-that-" + uuid();
    const id = "k-" + uuid().slice(0, 8);
    const env = {
      CRM_INTAKE: "enabled",
      CRM_INTAKE_KEYS: JSON.stringify([{ id, secret, source: "gertio", tenant, hosts: ["gertio.com"] }]),
      CRM_INTAKE_DATABASE_URL: intake.href,
      CRM_REDIS_URL: redisUrl,
    };
    const before = Object.keys(env).map((k) => [k, process.env[k]] as const);
    const send = (ref: string, eventId = uuid(), granted = false) => {
      const body = JSON.stringify({
        schema: "1",
        event_id: eventId,
        type: "consent.changed",
        occurred_at: occurred,
        data: { ...data(ref), granted },
      });
      const at = String(Math.floor(Date.now() / 1000));
      return handleIntake(
        new Request("https://crm.example.test/api/intake/web", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-vk-key-id": id,
            "x-vk-timestamp": at,
            "x-vk-signature": "v1=" + sign(secret, at, body),
          },
          body,
        }),
      ).then((r) => r.status);
    };
    try {
      Object.assign(process.env, env);
      const eventId = uuid();
      assert.equal(await send("ROUTE-1", eventId), 202);
      assert.equal(await send("ROUTE-1", eventId), 200);
      assert.equal(await send("ROUTE-1", eventId, true), 409);
      const rest = [];
      for (let i = 0; i < 28; i++) rest.push(await send("ROUTE-2", eventId, true));
      assert.deepEqual([rest.filter((s) => s === 409).length, rest.at(-1)], [27, 429]);
    } finally {
      await closeIntake();
      for (const [k, v] of before)
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
    }
  });
});
