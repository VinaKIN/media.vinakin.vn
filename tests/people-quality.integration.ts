import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { Pool } from "pg";
import { protectedRecord } from "../modules/teamspace/server/commands/protected";
import {
  packBook,
  peopleCommand,
} from "../modules/teamspace/server/commands/people";
import { presentation } from "../modules/teamspace/logic/directory";
test("Q25 · kho kiểm thử cô lập, chống lặp, quyền theo người, nhật ký mở, hoàn tác", async (t) => {
  const url = process.env.TEST_PG_URL;
  if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
    throw Error("Cần PostgreSQL thử riêng");

  const tenant = randomUUID(),
    actor = randomUUID();
  const schema = "hr_private_" + tenant.replaceAll("-", "");
  const pool = new Pool({
    connectionString: url,
    max: 2,
    options: "-c search_path=" + schema,
  });
  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    await connection.query("create schema " + schema);
    await connection.query(
      "create table " +
        schema +
        ".records(tenant uuid,employee text,section text,revision int,payload bytea,primary key(tenant,employee,section));create table " +
        schema +
        ".audit(tenant uuid,request uuid,actor uuid,employee text,section text,purpose text,operation text,revision int,digest bytea,at_time timestamptz default now(),primary key(tenant,request));",
    );
    await connection.query("COMMIT");
  } finally {
    connection.release();
  }
  t.after(async () => {
    try {
      await pool.query(
        "drop table " +
          schema +
          ".audit, " +
          schema +
          ".records; drop schema " +
          schema +
          "",
      );
    } finally {
      await pool.end();
    }
  });
  const hr = { tenant, actor, person: "NS002", role: "hr" as const };
  const s = {
    privatePool: pool,
    privateKey: randomBytes(32),
    session: async () => hr,
    authorized: async () => true,
  };
  const doc = {
    id: "NS015",
    request: randomUUID(),
    op: "save",
    purpose: "Đối chiếu hồ sơ",
    revision: 0,
    section: "bank",
    value: { holder: "Người thử", number: "00000015", bank: "Mẫu" },
  };
  const stored = await protectedRecord(s, doc);
  assert.deepEqual(stored, { ok: true, revision: 1 });
  assert.deepEqual(await protectedRecord(s, doc), stored);
  const reveal = {
    ...doc,
    value: undefined,
    request: randomUUID(),
    op: "reveal",
    revision: 1,
  };
  const restricted = {
    ...s,
    session: async () => ({ ...hr, role: "employee" as const }),
  };
  assert.equal((await protectedRecord(restricted, reveal)).ok, false);
  assert.equal(
    (await protectedRecord({ ...s, authorized: async () => false }, reveal)).ok,
    false,
  );

  const self = {
    ...hr,
    actor: randomUUID(),
    person: doc.id,
    role: "employee" as const,
  };
  const own = { ...s, session: async () => self };
  assert.deepEqual(await protectedRecord(own, reveal), {
    ok: true,
    revision: 1,
    value: doc.value,
  });
  assert.deepEqual(await protectedRecord(own, reveal), {
    ok: false,
    error: "REAUTH_REQUIRED",
  });
  assert.equal((await protectedRecord(own, doc)).ok, false);
  const race = await Promise.all(
    [1, 2].map(() =>
      protectedRecord(s, { ...doc, request: randomUUID(), revision: 1 }),
    ),
  );
  assert.equal(race.filter((r) => r.ok).length, 1);
  assert.equal(
    (
      await pool.query("select payload from " + schema + ".records")
    ).rows[0].payload.includes(Buffer.from(doc.value.number)),
    false,
  );
  assert.equal(
    (await pool.query("select * from " + schema + ".audit")).rows.length,
    3,
  );
  await pool.query(
    "alter table " +
      schema +
      ".audit add constraint reject_test check (revision<3)",
  );
  assert.equal(
    (await protectedRecord(s, { ...doc, revision: 2, request: randomUUID() }))
      .ok,
    false,
  );
  assert.equal(
    (await pool.query("select revision from " + schema + ".records")).rows[0]
      .revision,
    2,
  );
});

test("Q80 · kiểm tra phiên máy chủ khi xác minh, chuyển bước và lập hồ sơ", async (t) => {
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
  const body = {
    key: randomUUID(),
    version: book.rev,
    id: "NS001",
    action: { kind: "stage", exit: false, confirmed: true, from: 5 },
  };
  assert.equal((await peopleCommand(s, body)).ok, false);
  const original = {
    ...body,
    action: { kind: "original", item: "CCCD", note: "BB-01" },
  };
  assert.equal(
    (
      await peopleCommand(
        { ...s, session: async () => ({ ...hr, files: false }) },
        original,
      )
    ).ok,
    false,
  );
  assert.equal(
    (
      await peopleCommand(
        { ...s, session: async () => ({ ...hr, person: "NS001" }) },
        original,
      )
    ).ok,
    false,
  );
  const ok = await peopleCommand(s, original);
  assert.equal(ok.ok, true);
  assert.deepEqual(await peopleCommand(s, original), ok);
  assert.equal(
    (await pool.query("select * from people_outbox")).rows.length,
    1,
  );
  assert.equal((await pool.query("select * from people_audit")).rows.length, 1);
});
