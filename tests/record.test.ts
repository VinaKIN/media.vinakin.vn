import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seed } from "../lib/crm/sales-seed";
import { empty, list, type Role } from "../lib/crm/sales-model";
import { execute, type Command } from "../lib/crm/sales-store";
import { handoffTargets } from "../lib/crm/sales-after";

const db = seed(demoNow);
const run = (role: Role, ...commands: Command[]) =>
  commands.reduce((d, c) => execute(db, d, role, c, demoNow), empty());
const customer = list(db, "customer").find((c) => c.rep === "Hoàng Anh")!;

test("handoff moves open work and contacts, never orders", () => {
  const include = ["deals", "activities", "quotes"];
  const moved = handoffTargets(db, customer, include);
  assert.ok(moved.length);
  const out = run("manager", {
    id: customer.id,
    action: "handoff",
    rep: "Minh Khang",
    reason: "Đổi khu vực",
    include,
  });
  assert.equal(out.rows[customer.id].rep, "Minh Khang");
  for (const x of moved) assert.equal(out.rows[x.id].rep, "Minh Khang");
  for (const x of list(db, "contact").filter((x) => x.customer === customer.id))
    assert.equal(out.rows[x.id].rep, "Minh Khang");
  assert.ok(!Object.values(out.rows).some((x) => x.kind === "order"));
  assert.ok(!moved.some((x) => x.status === "Hoàn thành"));
});

test("handoff needs a manager and a reason", () => {
  const command: Command = {
    id: customer.id,
    action: "handoff",
    rep: "Minh Khang",
    reason: "Đổi khu vực",
  };
  assert.throws(() => run("sale", command), /quản lý/);
  assert.throws(() => run("manager", { ...command, reason: "" }), /lý do/);
});

test("tags are logged and sale cannot mark another rep's record", () => {
  const out = run("sale", {
    id: customer.id,
    action: "mark",
    data: { tags: ["Đỏ"] },
  });
  assert.deepEqual(out.rows[customer.id].tags, ["Đỏ"]);
  assert.equal(out.log.length, 1);
  const other = list(db, "customer").find((c) => c.rep === "Minh Khang")!;
  assert.throws(
    () => run("sale", { id: other.id, action: "mark", data: { tags: [] } }),
    /phạm vi/,
  );
});

test("quick task keeps progress and status; a finished one cannot be saved", () => {
  const save: Command = {
    id: "HD-9001",
    action: "save",
    data: {
      kind: "activity",
      customer: customer.id,
      name: "Lên bản vẽ",
      group: "Nhiệm vụ",
      rep: "Hoàng Anh",
      date: "2026-12-20",
      status: "Đang làm",
      progress: 40,
    },
  };
  const out = run("sale", save);
  assert.equal(out.rows["HD-9001"].status, "Đang làm");
  assert.equal(out.rows["HD-9001"].progress, 40);
  assert.throws(
    () =>
      run(
        "sale",
        save,
        { id: "HD-9001", action: "finish", reason: "Xong" },
        save,
      ),
    /hoàn thành/,
  );
});
