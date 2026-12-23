// Mất kết nối giữa giao dịch: người gọi nhận lỗi, tiến trình không có lỗi nào thoát ra ngoài.
// Dùng thư viện pg thật với một máy chủ TCP giả nói đủ giao thức PostgreSQL cho vài câu lệnh.
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import { createServer, type AddressInfo, type Socket } from "node:net";
import test from "node:test";
import { Pool } from "pg";
import { transaction, type Identity } from "../lib/crm/security";
import { postgresStore } from "../lib/web/store";

const int = (n: number, size: 2 | 4) => {
  const b = Buffer.alloc(size);
  if (size === 2) b.writeInt16BE(n);
  else b.writeInt32BE(n);
  return b;
};
const message = (type: string, ...parts: Buffer[]) => {
  const body = Buffer.concat(parts);
  return Buffer.concat([Buffer.from(type), int(body.length + 4, 4), body]);
};
const ready = message("Z", Buffer.from("I"));
const done = message("C", Buffer.from("SELECT 1\0"));
/** Một dòng kết quả, mọi cột kiểu text. */
const row = (value: Record<string, string>) => {
  const names = Object.keys(value);
  return Buffer.concat([
    message(
      "T",
      int(names.length, 2),
      ...names.map((n) =>
        Buffer.concat([Buffer.from(n + "\0"), int(0, 4), int(0, 2), int(25, 4), int(-1, 2), int(-1, 4), int(0, 2)]),
      ),
    ),
    message(
      "D",
      int(names.length, 2),
      ...names.map((n) => Buffer.concat([int(Buffer.byteLength(value[n]), 4), Buffer.from(value[n])])),
    ),
  ]);
};

async function database(t: { after(fn: () => Promise<void>): void }) {
  const seen: string[] = [];
  const state = { cut: "" };
  const member = { tenant: uuid(), actor: uuid(), position: "sale", team: uuid() };
  const answer = (sock: Socket, sql: string, prefix: Buffer) => {
    seen.push(sql);
    if (state.cut && sql.includes(state.cut)) return void sock.resetAndDestroy();
    const rows = sql.includes("crm.identity")
      ? row(member)
      : sql.includes("web_accept")
        ? row({ result: "stored" })
        : sql.startsWith("select")
          ? row({ ok: "t" })
          : Buffer.alloc(0);
    sock.write(Buffer.concat([prefix, rows, done, ready]));
  };
  const server = createServer((sock) => {
    let buffer = Buffer.alloc(0),
      started = false,
      parsed = "";
    sock.on("error", () => undefined);
    sock.on("data", (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      for (;;) {
        const head = started ? 1 : 0;
        if (buffer.length < head + 4) return;
        const end = head + buffer.readInt32BE(head);
        if (buffer.length < end) return;
        const type = started ? String.fromCharCode(buffer[0]) : "";
        const body = buffer.subarray(head + 4, end);
        buffer = buffer.subarray(end);
        if (!started) {
          started = true;
          sock.write(Buffer.concat([message("R", int(0, 4)), ready]));
        } else if (type === "Q") answer(sock, body.toString().replace(/\0$/, ""), Buffer.alloc(0));
        else if (type === "P") parsed = body.toString().split("\0")[1];
        else if (type === "S") answer(sock, parsed, Buffer.concat([message("1"), message("2")]));
      }
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const pool = new Pool({
    host: "127.0.0.1",
    port: (server.address() as AddressInfo).port,
    user: "gia",
    database: "gia",
  }).on("error", () => undefined);
  t.after(async () => {
    await pool.end();
    await new Promise((r) => server.close(r));
  });
  return { pool, seen, state };
}
/** Đợi các sự kiện socket đến muộn; lỗi thoát ra ngoài sẽ làm bài test này hỏng. */
const settle = () => new Promise((r) => setTimeout(r, 100));

test("transaction(): mất kết nối giữa giao dịch chỉ trả lỗi cho người gọi, lần sau dùng lại được", async (t) => {
  const { pool, seen, state } = await database(t);
  const who = { sid: uuid(), sub: uuid(), cnf: { "x5t#S256": "a".repeat(43) } } as Identity;
  const work = () => transaction(pool, who, async (c) => (await c.query("select viec_dang_lam")).rowCount);

  state.cut = "viec_dang_lam";
  await assert.rejects(work());
  await settle();
  assert.equal(seen.includes("commit"), false);
  assert.equal(pool.totalCount, 0);

  state.cut = "";
  assert.equal(await work(), 1);
  assert.equal(seen.at(-1), "commit");
  assert.equal(pool.idleCount, 1);
});

test("đầu nhận web: mất kết nối giữa giao dịch không báo đã nhận, gửi lại được", async (t) => {
  const { pool, seen, state } = await database(t);
  // Máy chủ giả trả mọi cột dạng chữ nên cột ok là "t", vẫn đúng với phép kiểm role.
  const accept = () =>
    postgresStore(pool).accept({
      tenant: uuid(),
      source: "gertio",
      contentHash: "ab".repeat(32),
      receivedAt: "2026-12-23T03:00:00.000Z",
      event: {
        schema: "1",
        event_id: uuid(),
        type: "consent.changed",
        occurred_at: "2026-12-23T03:00:00.000Z",
        data: { submission_id: "GIA-1", purpose: "contact", granted: false },
      },
    });

  state.cut = "web_accept";
  await assert.rejects(accept());
  await settle();
  assert.equal(seen.includes("commit"), false);
  assert.equal(pool.totalCount, 0);

  state.cut = "";
  assert.equal(await accept(), "stored");
  assert.equal(seen.at(-1), "commit");
});
