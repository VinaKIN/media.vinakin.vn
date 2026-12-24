// Các lỗi máy chủ sửa ở N8, trên PostgreSQL trong tiến trình. Bản máy chủ thật ở web.integration.ts.
import test from "node:test";
import { localDatabase } from "./fixtures/pglite";
import { repairSuite } from "./fixtures/repair-suite";

test("lỗi máy chủ đã sửa ở N8", async (t) => repairSuite(t, await localDatabase(t)));
