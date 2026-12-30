import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { Pool } from "pg";
import { presentation } from "../modules/teamspace/logic/directory";
import {
  packBook,
  peopleCommand,
} from "../modules/teamspace/server/commands/people";

test("Q80 · PostgreSQL cô lập · quyền hồ sơ, kho tệp, phiên bản, ghi đồng thời, biên nhận và hoàn tác", async (t) => {
  const url = process.env.TEST_PG_URL;
  if (!url || !["127.0.0.1", "localhost"].includes(new URL(url).hostname))
    throw Error("Cần PostgreSQL thử riêng");
  const pool = new Pool({ connectionString: url, max: 1 });
  t.after(() => pool.end());
  // Bảng tạm chỉ sống trong phiên thử. Không tạo bảng nghiệp vụ trên bản chạy thật.
  await pool.query(`
 create temporary table people_book(tenant uuid primary key,version int,payload bytea);
 create temporary table people_blob(tenant uuid,token uuid,owner_id text,body bytea,primary key(tenant,token));
 create temporary table people_receipt(tenant uuid,request uuid,digest bytea,version int,primary key(tenant,request));
 create temporary table people_audit(tenant uuid,request uuid,actor uuid,action text,at_time timestamptz,primary key(tenant,request));
 create temporary table people_outbox(tenant uuid,request uuid,code int,target text,primary key(tenant,code));
 `);
  const hr = {
    tenant: randomUUID(),
    user: randomUUID(),
    person: "NS003",
    permission: "manage" as const,
    files: true,
    configure: true,
  };
  const self = {
    ...hr,
    person: "NS015",
    user: randomUUID(),
    permission: "self" as const,
    configure: false,
  };
  const key = randomBytes(32),
    book = presentation("2026-12-29");
  const s = {
    pool,
    key,
    session: async () => hr,
    scan: async () => "clean" as const,
    now: () => "2026-12-29T01:00:00Z",
  };
  const employee = { ...s, session: async () => self };
  await pool.query("insert into people_book values($1,$2,$3)", [
    hr.tenant,
    book.rev,
    packBook(key, hr.tenant, book),
  ]);
  const id = self.person,
    request = {
      key: randomUUID(),
      id,
      version: book.rev,
      action: { kind: "request", item: "Hồ sơ tiếp nhận", due: "" },
    };
  const error = (r: Awaited<ReturnType<typeof peopleCommand>>) =>
    r.ok ? "ok" : r.error;
  assert.equal(error(await peopleCommand(undefined, request)), "DISABLED");
  assert.equal(
    error(await peopleCommand(s, { ...request, role: "hr" })),
    "INVALID_INPUT",
  );
  assert.equal(error(await peopleCommand(employee, request)), "FORBIDDEN");
  assert.equal(
    error(
      await peopleCommand(
        { ...s, session: async () => ({ ...hr, tenant: randomUUID() }) },
        request,
      ),
    ),
    "NOT_FOUND",
  );
  const [a, b] = await Promise.all([
    peopleCommand(s, request),
    peopleCommand(s, request),
  ]);
  assert.ok(a.ok);
  assert.deepEqual(a, b);
  assert.equal(
    error(await peopleCommand(s, { ...request, id: "NS005" })),
    "IDEMPOTENCY_MISMATCH",
  );
  assert.equal(
    error(await peopleCommand(s, { ...request, key: randomUUID() })),
    "VERSION_CONFLICT",
  );
  const file = new File(["%PDF-1.4\nTai lieu mau\n%%EOF"], "file.pdf");
  const upload = {
    ...request,
    key: randomUUID(),
    version: a.version,
    action: { kind: "submitFile", item: "Hồ sơ tiếp nhận" },
  };
  assert.equal(
    error(await peopleCommand(employee, { ...upload, id: "NS016" }, file)),
    "FORBIDDEN",
  );
  assert.equal(
    error(
      await peopleCommand(
        { ...employee, scan: async () => "blocked" },
        upload,
        file,
      ),
    ),
    "FILE_BLOCKED",
  );
  const sent = await peopleCommand(employee, upload, file);
  assert.ok(sent.ok);
  const body = (await pool.query("select body from people_blob")).rows[0]
    .body as Buffer;
  assert.ok(!body.includes("Tai lieu mau"));
  const verify = {
    ...request,
    key: randomUUID(),
    version: sent.version,
    action: { kind: "verify", text: "Đã đối chiếu", index: 0 },
  };
  assert.equal(
    error(
      await peopleCommand(
        { ...s, session: async () => ({ ...hr, person: id }) },
        verify,
      ),
    ),
    "SELF_APPROVAL",
  );
  await pool.query(
    "alter table people_audit add constraint reject_test check(action<>'verify')",
  );
  assert.equal(error(await peopleCommand(s, verify)), "UPSTREAM_DOWN");
  assert.equal(
    (await pool.query("select count(*) from people_receipt")).rows[0].count,
    "2",
  );
  await pool.query("alter table people_audit drop constraint reject_test");
  const saved = await peopleCommand(s, verify);
  assert.ok(saved.ok);
  const read = {
    ...request,
    key: randomUUID(),
    version: saved.version,
    action: { kind: "readFile", index: 0, version: 0 },
  };
  const downloaded = await peopleCommand(employee, read);
  assert.ok(downloaded.ok);
  assert.equal(downloaded.data.file?.toString(), await file.text());
  assert.equal(
    (await pool.query("select count(*) from people_audit")).rows[0].count,
    "4",
  );
  assert.equal(
    (await pool.query("select count(*) from people_outbox")).rows[0].count,
    "5",
  );
});
