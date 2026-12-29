import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  catalogTrial,
  type Actor,
} from "../modules/payroll/server/catalog-trial";
import { blank } from "../modules/payroll/logic/catalog";
test("Thành phần · quyền, phân trang, tìm kiếm, đơn vị, đồ thị, nhật ký, chống lưu lặp", async (t) => {
  const db = await catalogTrial();
  t.after(() => db.close());
  const writer: Actor = {
    role: "finance",
    user: "f1",
    tenant: "trial",
    scope: ["VinaKIN"],
  };
  const view = { ...writer, role: "director", user: "r1" };
  const invoke = (
    path = "",
    method = "GET",
    body?: unknown,
    actor = writer,
    key = randomUUID(),
  ) =>
    db.execute(actor, {
      method,
      url: new URL(
        "http://localhost/api/" +
          (path.startsWith("@") ? path.slice(1) : "salary-components" + path),
      ),
      body,
      key,
    });
  const item = {
    ...blank(),
    code: "PC_TEST",
    name: "Khoản thêm",
    units: ["Văn phòng"],
    formula: "=1+0.2",
  };
  const key = randomUUID();
  const create = () => invoke("", "POST", { version: 0, item }, writer, key);
  assert.match(
    JSON.stringify(await invoke("?sort=code:desc&page=2&pageSize=2")),
    /"total":202,"version":0,"page":2/,
  );
  assert.match(
    JSON.stringify(await invoke("@system-salary-components?notAdded=true")),
    /"total":2/,
  );
  await assert.rejects(
    invoke("", "GET", undefined, { ...view, tenant: "other" }),
    /Chưa có/,
  );
  await assert.rejects(
    invoke("", "GET", undefined, { ...view, role: "employee" }),
    /quyền/,
  );
  await assert.rejects(invoke("", "POST", { version: 0, item }, view), /quyền/);
  await assert.rejects(invoke("/export", "GET", undefined, view), /quyền/);
  await create();
  await create();
  await assert.rejects(invoke("", "POST", { version: 0, item }), /đã thay đổi/);
  await assert.rejects(
    invoke("", "POST", { version: 1, item }, writer, key),
    /đã được sử dụng/,
  );
  await assert.rejects(
    invoke("/PC_TEST", "GET", undefined, { ...view, scope: ["Công trình"] }),
    /Không tìm/,
  );
  assert.match(
    JSON.stringify(await invoke("?search=khoan+them&unitIds=Văn phòng")),
    /"total":1,/,
  );
  const fx = (componentCode: string, formula: string) =>
    invoke("@formulas/validate", "POST", { formula, componentCode });
  assert.deepEqual(await fx("BHXH", "=BHXH"), {
    valid: true,
    builtin: true,
    references: [],
  });
  await assert.rejects(fx("A", "=MUON+1"), /Không tìm thấy/);
  await assert.rejects(fx("PC_TEST", "=PC_TEST+1"), /vòng/);
  await invoke("/PC_TEST/duplicate", "POST", {
    version: 1,
    code: "DUP_TEST",
    name: "Bản sao",
  });
  await invoke("/DUP_TEST", "PUT", {
    version: 2,
    item: { ...item, code: "DUP_TEST", formula: "=PC_TEST+1" },
  });
  await assert.rejects(fx("PC_TEST", "=DUP_TEST+1"), /vòng/);
  assert.deepEqual(await invoke("/PC_TEST/usages"), ["DUP_TEST"]);
  await assert.rejects(
    invoke("/PC_TEST", "DELETE", { version: 3 }),
    /ngừng theo dõi/,
  );
  await invoke("/bulk-status", "POST", {
    version: 3,
    ids: ["DUP_TEST"],
    active: false,
  });
  await invoke("/bulk-delete", "POST", { version: 4, ids: ["DUP_TEST"] });
  await invoke("/PC_TEST", "DELETE", { version: 5 });
  await assert.rejects(invoke("/PC_TEST"), /Không tìm/);
  await invoke("/restore", "POST", { version: 6, ids: ["PC_TEST"] });
  await invoke("/from-system", "POST", { version: 7, ids: ["TONG_LUONG_NAM"] });
  assert.match(
    JSON.stringify(await invoke("@system-salary-components?notAdded=true")),
    /"total":1/,
  );
  const result = await invoke("/export?ids=PC_TEST&columns=code");
  assert.deepEqual(result, [["Mã thành phần"], ["PC_TEST"]]);
  assert.deepEqual(await db.audit(), [
    "seed",
    "create",
    "duplicate",
    "update",
    "stop",
    "remove",
    "remove",
    "restore",
    "add",
    "export",
  ]);
});
