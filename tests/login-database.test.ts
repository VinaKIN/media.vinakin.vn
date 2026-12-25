import test from "node:test";
import { localDatabase } from "./fixtures/pglite";
import { loginSuite } from "./fixtures/login-suite";

test("đăng nhập web ở cơ sở dữ liệu", async (t) => loginSuite(t, await localDatabase(t)));
