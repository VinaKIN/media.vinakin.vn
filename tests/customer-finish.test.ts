import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seedAll } from "../lib/crm/sales-seed-web";
import { seed } from "../lib/crm/sales-seed";
import { empty, list, changes, type DB } from "../lib/crm/sales-model";
import { execute, scope } from "../lib/crm/sales-store";
import { reviewForCustomer } from "../lib/crm/customer-review";

const db = seed(demoNow);
const id = "KH-108";
const pin = {
  action: "placePin",
  id,
  data: { customerPin: "Cổng chính" },
} as const;

test("Ghim và gỡ mốc mẫu, giữ nguyên địa chỉ, chứng từ và lịch sử", () => {
  const next = execute(db, empty(), "director", pin, demoNow);
  const saved = changes.parse(JSON.parse(JSON.stringify(next)));
  assert.equal(saved.rows[id].customerPin, "Cổng chính");
  assert.equal(saved.log.at(-1)?.action, "placePin");
  assert.throws(() => execute(db, next, "director", pin, demoNow));
  const remove = { action: "removePin", id } as const;
  const done = execute(db, saved, "director", remove, demoNow);
  assert.deepEqual(
    JSON.parse(JSON.stringify(done.rows[id])),
    JSON.parse(JSON.stringify(db[id])),
  );
  assert.deepEqual(Object.keys(done.rows), [id]);
  assert.equal(done.log.at(-1)?.action, "removePin");
  assert.throws(() => execute(db, done, "director", remove, demoNow));
});

test("Mốc mẫu không mở quyền sửa khách khác hoặc thay đổi thông tin đi tuyến", () => {
  assert.throws(() => execute(db, empty(), "sale", pin, demoNow));
  assert.throws(() => execute(db, empty(), "dealer", pin, demoNow));
  assert.throws(() =>
    execute(
      db,
      empty(),
      "director",
      { ...pin, id: list(db, "activity")[0].id },
      demoNow,
    ),
  );
  assert.throws(() =>
    execute(db, empty(), "director", { ...pin, data: {} }, demoNow),
  );
  const first = execute(db, empty(), "sale", { ...pin, id: "KH-101" }, demoNow);
  assert.equal(first.rows["KH-101"].customerPin, "Cổng chính");
});

test("Phê duyệt từ khách hàng chỉ trình bản nháp còn hạn của đúng khách, không trình hai lần", () => {
  const order = db["ĐH-1209"];
  const customer = db[order.customer!];
  const sample: DB = {
    ...db,
    expired: { ...order, kind: "quote", id: "expired", until: "2026-12-10" },
    closed: { ...order, kind: "quote", id: "closed", deal: "closedDeal" },
    closedDeal: {
      ...db["CH-249"],
      id: "closedDeal",
      customer: customer.id,
      status: "Thua",
    },
  };
  const rows = reviewForCustomer(sample, customer, "2026-12-18");
  assert.ok(rows.some((r) => r.doc.id === order.id && r.canSubmit));
  assert.ok(!rows.some((r) => r.doc.id === "ĐH-1210"));
  assert.ok(
    !rows.some((r) => ["expired", "closed"].includes(r.doc.id) && r.canSubmit),
  );
  const submit = { id: order.id, action: "submit" } as const;
  const submitted = execute(db, empty(), "manager", submit, demoNow);
  assert.ok(
    ["Chờ duyệt", "Đã duyệt"].includes(submitted.rows[order.id].status),
  );
  assert.throws(() => execute(db, submitted, "manager", submit, demoNow));
  assert.equal(
    reviewForCustomer(scope(sample, "dealer"), customer, "2026-12-18").length,
    0,
  );
});

test("Q134 · khách web chưa phân đội không hiện cả nhãn ẩn danh cho quản lý", () => {
  const lead = Object.values(seedAll(demoNow)).find(row => row.kind === "lead" && row.web);
  assert.ok(lead);
  for (const team of [undefined, ""]) {
    const queue: DB[string] = {
      ...lead,
      id: "queue",
      team,
      rep: "",
      customer: "",
      active: true,
      phone: "SENTINEL",
    };
    const rows: DB = { queue };
    assert.deepEqual(scope(rows, "manager"), {});
    assert.deepEqual(scope(rows, "manager", { id: "QL", team: "B1" }), {});
    assert.deepEqual(scope(rows, "sale"), {});
    assert.equal(scope(rows, "director").queue, queue);
  }
});
