import assert from "node:assert/strict";
import test from "node:test";
import { checkDatabaseLocale } from "../shared/server/database-locale";

test("PostgreSQL nhận diện tên tiếng Việt và ngày tiếp nhận ở TP.HCM", async () => {
  const url = process.env.TEST_PG_URL;
  assert.ok(url && ["localhost", "127.0.0.1"].includes(new URL(url).hostname));
  await checkDatabaseLocale({
    CRM_INTAKE: "enabled",
    CRM_INTAKE_DATABASE_URL: url,
    CRM_WEB_LOGIN: "enabled",
    CRM_GROUP_MODE: "authenticated",
    CRM_AUTH_DATABASE_URL: url,
  });
});
