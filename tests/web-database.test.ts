// Chạy mọi migration trong tiến trình bằng PGlite để bắt lỗi sớm.
// Không thay cho integration: chỉ có một kết nối nên không chứng minh được phần đồng thời.
import test from "node:test";
import { localDatabase } from "./fixtures/pglite";
import { webSuite } from "./fixtures/web-suite";

test("đợt 2 trên PostgreSQL trong tiến trình", async (t) => webSuite(t, await localDatabase(t)));
