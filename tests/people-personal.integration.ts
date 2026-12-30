import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { Pool } from "pg";
import { presentation } from "../modules/teamspace/logic/directory";
import {
  packBook,
  peopleCommand,
} from "../modules/teamspace/server/commands/people";

test("Q80 · PostgreSQL cô lập · quyền ảnh và xác minh liên hệ cá nhân", async (t) => {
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

  const file = new File(
    [
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      ),
    ],
    "profile.png",
  );
  const upload = {
    ...request,
    action: { kind: "submitPhoto", slot: "avatar" },
  };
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
  assert.equal(
    error(await peopleCommand(employee, { ...upload, id: "NS002" }, file)),
    "FORBIDDEN",
  );
  assert.equal(
    error(
      await peopleCommand(
        employee,
        { ...upload, action: { kind: "submitPhoto", slot: "official" } },
        file,
      ),
    ),
    "STATE_CONFLICT",
  );
  const saved = await peopleCommand(employee, upload, file);
  assert.ok(saved.ok);
  assert.deepEqual(await peopleCommand(employee, upload, file), saved);
  const read = {
    key: randomUUID(),
    id,
    version: saved.version,
    action: { kind: "readPhoto", slot: "avatar", index: 0 },
  };
  assert.equal(
    error(
      await peopleCommand(
        { ...employee, session: async () => ({ ...self, files: false }) },
        read,
      ),
    ),
    "FORBIDDEN",
  );
  const result = await peopleCommand(employee, read);
  assert.ok(result.ok);
  assert.deepEqual(result.data.file, Buffer.from(await file.arrayBuffer()));
  const change = await peopleCommand(employee, {
    key: randomUUID(),
    id,
    version: result.version,
    action: { kind: "suggestContact", values: { phone: "0900000123" } },
  });
  assert.ok(change.ok);
  const review = {
    key: randomUUID(),
    id,
    version: change.version,
    action: {
      kind: "reviewContact",
      approve: true,
      reason: "Đã đối chiếu",
      index: 0,
    },
  };
  assert.equal(
    error(
      await peopleCommand(
        { ...s, session: async () => ({ ...hr, person: id }) },
        review,
      ),
    ),
    "SELF_APPROVAL",
  );
  assert.ok((await peopleCommand(s, review)).ok);
});
