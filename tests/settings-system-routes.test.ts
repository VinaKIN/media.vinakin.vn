import test from "node:test";
import assert from "node:assert/strict";
import { GET as system } from "../app/system/[[...path]]/route";
import { GET as preview } from "../app/v5/[file]/route";
import { systemLinks } from "../modules/settings/logic/system-preview";

const request = new Request("https://example.test/system");
const target = (path: string) => system(request, { params: Promise.resolve({ path: path.split("/") }) });
const file = (name: string) => preview(request, { params: Promise.resolve({ file: name }) });
test("Q123: chỉ cho mở trang mẫu khi tách khỏi hệ thống xác thực", async () => {
  const saved = process.env.CRM_GROUP_MODE;
  try {
    process.env.CRM_GROUP_MODE = "preview";
    for (const x of systemLinks)
      assert.equal((await target(x.path)).headers.get("location"), "/v5/permissions.html#" + x.to);
    assert.equal((await target("unknown")).status, 404);
    assert.equal((await file("../index.html")).status, 404);
    process.env.CRM_GROUP_MODE = "authenticated";
    assert.equal((await target("company-info")).status, 404);
    assert.equal((await file("permissions.html")).status, 404);
    assert.equal(
      (await target("permission/access-control/user")).headers.get("location"),
      "/tai-khoan/nguoi-dung",
    );
  } finally {
    if (saved === undefined) delete process.env.CRM_GROUP_MODE;
    else process.env.CRM_GROUP_MODE = saved;
  }
});
