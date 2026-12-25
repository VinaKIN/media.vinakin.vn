import test from "node:test";
import { localDatabase } from "./fixtures/pglite";
import { rightsSuite } from "./fixtures/rights-suite";

test("quyền và duyệt ở cơ sở dữ liệu", async (t) => rightsSuite(t, await localDatabase(t)));
