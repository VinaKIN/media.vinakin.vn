// Nhập 3.183 khách giả định trên PostgreSQL trong tiến trình. Bản máy chủ thật ở web.integration.ts.
import test from "node:test";
import { localDatabase } from "./fixtures/pglite";
import { importSuite } from "./fixtures/privacy-suite";

test("nhập khách trên PostgreSQL trong tiến trình", async (t) => importSuite(t, await localDatabase(t)));
