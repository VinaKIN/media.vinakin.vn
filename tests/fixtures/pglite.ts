// PostgreSQL trong tiến trình cho npm test: chạy đủ migration, giả lập nhóm kết nối của pg.
// Chỉ có một kết nối nên không chứng minh được phần đồng thời.
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { readFileSync, readdirSync } from "node:fs";
import type { TestContext } from "node:test";
import type { Pool } from "pg";

export async function localDatabase(t: TestContext) {
  const db = new PGlite({ extensions: { btree_gist } });
  t.after(() => db.close());
  for (const file of readdirSync("db").sort()) await db.exec(readFileSync("db/" + file, "utf8"));

  let last: Promise<unknown> = Promise.resolve();
  const query = async (sql: string, values?: unknown[]) => {
    const r = await db.query<Record<string, unknown>>(sql, values);
    return { rows: r.rows, rowCount: r.rows.length || (r.affectedRows ?? 0) };
  };
  const connect = async (role: string) => {
    let done = () => {};
    const turn = last;
    last = new Promise<void>((resolve) => (done = resolve));
    await turn;
    await db.exec("set session authorization " + role);
    return {
      query,
      // Kết nối thật của pg là EventEmitter; PGlite chạy trong tiến trình nên không bao giờ đứt.
      on() {},
      off() {},
      release() {
        void db.exec("rollback; set session authorization postgres").then(done, done);
      },
    };
  };
  const pool = (role: string) =>
    ({
      connect: () => connect(role),
      async query(sql: string, values?: unknown[]) {
        const c = await connect(role);
        try {
          return await c.query(sql, values);
        } finally {
          c.release();
        }
      },
    }) as unknown as Pool;
  const admin = {
    async query(sql: string, values?: unknown[]) {
      const c = await connect("postgres");
      try {
        return await c.query(sql, values);
      } finally {
        c.release();
      }
    },
  };
  return { admin, runtime: pool("crm_runtime"), intake: pool("crm_intake"), login: pool("crm_login") };
}
