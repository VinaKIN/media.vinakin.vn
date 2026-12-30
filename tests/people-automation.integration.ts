import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";
import {
  packBook,
  peopleCommand,
} from "../modules/teamspace/server/commands/people";
import { presentation } from "../modules/teamspace/logic/directory";
import { relayPeople } from "../modules/teamspace/server/commands/relay";
import type { Envelope } from "../modules/teamspace/logic/handoff";
import { protectedRecord } from "../modules/teamspace/server/commands/protected";
async function fixture(t: TestContext) {
  const url = process.env.TEST_PG_URL;
  if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
    throw Error("Cần PostgreSQL thử riêng");
  const pool = new Pool({ connectionString: url, max: 1 });
  t.after(() => pool.end());
  await pool.query(`
create temporary table people_book(tenant uuid primary key,version int,payload bytea);
create temporary table people_receipt(tenant uuid,request uuid,digest bytea,version int,primary key(tenant,request));
create temporary table people_audit(tenant uuid,request uuid,actor uuid,action text,at_time timestamptz,primary key(tenant,request));
create temporary table people_outbox(tenant uuid,request uuid,code int,target text,primary key(tenant,code));`);
  const hr = {
    tenant: randomUUID(),
    user: randomUUID(),
    permission: "manage" as const,
    person: "NS003",
    files: true,
    configure: true,
  };
  const s = {
    pool,
    key: randomBytes(32),
    session: async () => hr,
    now: () => "2026-12-30T00:00:00Z",
    scan: async () => "clean" as const,
  };
  const book = presentation("2026-12-30");
  await pool.query("insert into people_book values($1,$2,$3)", [
    hr.tenant,
    book.rev,
    packBook(s.key, hr.tenant, book),
  ]);

  const request = {
    key: randomUUID(),
    version: book.rev,
    id: "NS015",
    action: { kind: "standard", values: { payroll: "PAY-15" } },
  };
  const first = await peopleCommand(s, request);
  assert.ok(first.ok);
  const calls: string[] = [];
  const relay = {
    pool,
    key: s.key,
    now: s.now,
    session: async () => ({ actor: hr.user, tenant: hr.tenant }),
    allowed: async () => true,
    channels: {
      "Bảng lương": {
        active: true,
        exchange: async (mode: string, msg: Envelope): Promise<unknown> => {
          calls.push(mode);
          assert.equal(msg.employee, "PAY-15");
          assert.equal(msg.reference, request.key + "/1");
          return { ...msg, receipt: "BN-01" };
        },
      },
    },
  };
  const send = {
    code: 1,
    target: "Bảng lương",
    mode: "send",
    version: first.version,
  };
  return { pool, s, hr, calls, relay, send };
}
test("Q80 · không tự đánh dấu đã nhận, chỉ gửi một lần khi hai tiến trình cùng xử lý", async (t) => {
  const { relay, send, calls, s, hr, pool } = await fixture(t);
  for (const service of [
    undefined,
    { ...relay, allowed: async () => false },
    {
      ...relay,
      session: async () => ({ actor: hr.user, tenant: randomUUID() }),
    },
    { ...relay, channels: {} },
  ])
    assert.equal((await relayPeople(service, send)).ok, false);
  assert.equal(
    (
      await peopleCommand(s, {
        key: randomUUID(),
        version: send.version,
        id: "NS015",
        action: { kind: "deliver", result: "accepted", code: 1 },
      })
    ).ok,
    false,
  );
  assert.equal(calls.length, 0);
  const r = await Promise.all([
    relayPeople(relay, send),
    relayPeople(relay, send),
  ]);
  assert.ok(r.some((x) => x.ok));
  assert.equal((await relayPeople(relay, send)).ok, true);
  assert.deepEqual(calls, ["send"]);
  assert.equal((await pool.query("select * from people_audit")).rowCount, 3);
});
test("Q80 · sai đích hoặc mất phản hồi chỉ tra cứu lại, không phát lại", async (t) => {
  const { relay, send, calls } = await fixture(t);
  const channel = relay.channels["Bảng lương"],
    valid = channel.exchange;
  channel.exchange = async (mode, msg) => {
    calls.push(mode);
    return { ...msg, target: "Kho", receipt: "BN-X" };
  };
  assert.deepEqual(await relayPeople(relay, send), {
    ok: false,
    error: "CHECK_REQUIRED",
  });
  const next = { ...send, version: send.version + 1 };
  assert.deepEqual(await relayPeople(relay, next), {
    ok: false,
    error: "CHECK_REQUIRED",
  });
  channel.exchange = async (mode) => {
    calls.push(mode);
    throw Error();
  };
  assert.equal(
    (await relayPeople(relay, { ...next, mode: "check" })).ok,
    false,
  );
  channel.exchange = valid;
  assert.equal(
    (
      await relayPeople(relay, {
        ...next,
        mode: "check",
        version: next.version + 1,
      })
    ).ok,
    true,
  );
  assert.deepEqual(calls, ["send", "check", "check"]);
});
test("Q80 · lỗi nhật ký không gửi ra đích, sửa dữ liệu tệp không được xác minh", async (t) => {
  const { relay, send, calls, pool, s } = await fixture(t);
  await pool.query(
    "alter table people_audit add constraint reject_test check(action not like 'Yêu cầu đối chiếu%')",
  );
  assert.equal((await relayPeople(relay, send)).ok, false);
  assert.deepEqual(calls, []);
  await pool.query(
    "create temporary table people_blob(tenant uuid,token uuid,owner_id text,body bytea)",
  );
  const request = {
    id: "NS015",
    version: send.version,
    key: randomUUID(),
    action: { kind: "request", item: "CCCD", due: "" },
  };
  const ok = await peopleCommand(s, request);
  assert.ok(ok.ok);
  const upload = await peopleCommand(
    s,
    {
      ...request,
      version: ok.version,
      key: randomUUID(),
      action: { kind: "submitFile", item: "CCCD" },
    },
    new File(["%PDF-1.4\\n%%EOF"], "thu.pdf"),
  );
  assert.ok(upload.ok);
  await pool.query("update people_blob set body=decode('00','hex')");
  const v = await peopleCommand(s, {
    ...request,
    version: upload.version,
    key: randomUUID(),
    action: { kind: "verify", index: 0, text: "Đã kiểm" },
  });
  assert.equal(v.ok, false);
  assert.equal(
    (await pool.query("select version from people_book")).rows[0].version,
    upload.version,
  );
});
test("Q25 · kho vận hành từ chối phiên chủ bảng và quyền ghi nhật ký quá rộng", async (t) => {
  const { pool, s, hr } = await fixture(t);
  // Chỉ tạo fixture trong cơ sở dữ liệu thử rỗng của nhánh.
  const has = await pool.query(
    "select to_regnamespace('hr_private') as existing",
  );
  assert.equal(has.rows[0].existing, null);
  await pool.query(
    "create schema hr_private;create table hr_private.records(id int);create table hr_private.audit(id int);set search_path=hr_private",
  );
  try {
    const security = {
      privateKey: s.key,
      privatePool: pool,
      authorized: async () => true,
      session: async () => ({
        tenant: hr.tenant,
        person: hr.person,
        actor: hr.user,
        role: "hr" as const,
      }),
    };
    assert.deepEqual(
      await protectedRecord(security, {
        section: "bank",
        id: "NS015",
        request: randomUUID(),
        op: "reveal",
        purpose: "Đối chiếu hồ sơ",
        revision: 1,
      }),
      { ok: false, error: "DISABLED" },
    );
  } finally {
    await pool.query(
      "reset search_path;drop table hr_private.records,hr_private.audit;drop schema hr_private",
    );
  }
});
