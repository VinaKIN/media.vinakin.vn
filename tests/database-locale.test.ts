import test from "node:test";
import assert from "node:assert/strict";
import { checkDatabaseLocale } from "../shared/server/database-locale";

test("Không mở dịch vụ khi cờ tắt, không lộ chuỗi kết nối khi kiểm tra thất bại", async () => {
  const db = "postgres://example.test/not-a-real-database";
  let calls = 0;
  const probe = async () => {
    calls++;
    throw Error(db);
  };
  await checkDatabaseLocale({ CRM_INTAKE_DATABASE_URL: db }, probe);
  assert.equal(calls, 0);
  await assert.rejects(
    checkDatabaseLocale(
      { CRM_INTAKE: "enabled", CRM_INTAKE_DATABASE_URL: db },
      probe,
    ),
    (error: Error) =>
      error.message.includes("PostgreSQL") && !error.message.includes(db),
  );
  assert.equal(calls, 1);
});

test("Từ chối cấu hình thiếu múi giờ và cấu hình không nhận ra Đội A trùng đội a", async () => {
  const env = {
    CRM_WEB_LOGIN: "enabled",
    CRM_GROUP_MODE: "authenticated",
    CRM_AUTH_DATABASE_URL: "auth",
    CRM_INTAKE: "enabled",
    CRM_INTAKE_DATABASE_URL: "intake",
  };
  const ok = { timezone: true, vietnamese: true };
  await assert.rejects(
    checkDatabaseLocale(env, async (db) => ({
      ...ok,
      timezone: db !== "intake",
    })),
    /Asia\/Ho_Chi_Minh/,
  );
  await assert.rejects(
    checkDatabaseLocale(env, async (db) => ({
      ...ok,
      vietnamese: db !== "auth",
    })),
    /tiếng Việt/,
  );
  const checked: string[] = [];
  await checkDatabaseLocale(env, async (db) => {
    checked.push(db);
    return ok;
  });
  assert.deepEqual(checked.sort(), ["auth", "intake"]);
});
