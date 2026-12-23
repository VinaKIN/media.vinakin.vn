// Xem, sửa, lưu giữ và xóa dữ liệu cá nhân trên PostgreSQL trong tiến trình. Bản máy chủ thật ở web.integration.ts.
import test from "node:test";
import { localDatabase } from "./fixtures/pglite";
import { privacySuite } from "./fixtures/privacy-suite";

test("dữ liệu cá nhân trên PostgreSQL trong tiến trình", async (t) => privacySuite(t, await localDatabase(t)));
