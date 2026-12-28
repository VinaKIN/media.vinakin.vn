import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  apply,
  clients,
  canSee,
  type Env,
  type Role,
  type Scope,
  releaseCheck,
} from "../modules/operations/logic/control";
import { routeToCRM } from "../modules/operations/logic/bridge";
import { assistantCommand } from "../modules/hub/logic/guided";
import { settle } from "../modules/operations/logic/finance";
import { territoryStart } from "../modules/settings/logic/territories";
import { seedAll } from "../lib/crm/sales-seed-web";
import { demoNow } from "../lib/group/demo";
import { debt, inventory } from "../lib/crm/sales-calc";
import { empty, list } from "../lib/crm/sales-model";
import { execute } from "../lib/crm/sales-store";
import { reps } from "../lib/crm/presentation";
const db = seedAll(demoNow);
const env = (role: Role): Env => ({
  db,
  role,
  team: "B1",
  rep: reps[0],
  day: "2026-12-18",
  at: demoNow,
  areas: territoryStart().areas,
});
const channel = {
  op: "configure",
  item: {
    channel: "facebook",
    key: "page1",
    zone: "Bắc",
    brand: "GERTIO",
    enabled: true,
  },
};
const event = {
  op: "receive",
  account: "page1",
  channel: "facebook",
  event: "lead1",
  city: "Hà Nội",
  ward: "",
  need: true,
  contact: true,
  consent: true,
};
const active = apply(initial(), channel, env("admin"), 0);
test("26A: quản trị tạo nhiều nguồn, từ chối bí mật, kênh tắt, trùng và bản lưu cũ", () => {
  assert.throws(() => apply(initial(), channel, env("director"), 0));
  assert.throws(() =>
    apply(
      initial(),
      { ...channel, item: { ...channel.item, token: "invalid" } },
      env("admin"),
      0,
    ),
  );
  for (const key of ["tiktok", "personal", "misa"])
    assert.throws(() =>
      apply(
        initial(),
        { ...channel, item: { ...channel.item, channel: key } },
        env("admin"),
        0,
      ),
    );
  assert.equal(apply(active, channel, env("admin"), 1), active);
  assert.throws(() => apply(active, channel, env("admin"), 0));
  assert.throws(() => apply(initial(), event, env("marketing"), 0));
});
test("27A: không tự nhận nếu thiếu đồng ý, sai vùng hoặc chủ cũ hết quyền", () => {
  const capture = (changes: object) =>
    apply(active, { ...event, ...changes }, env("marketing"), 1).tasks[0];
  assert.equal(capture({ consent: false }).stage, "Chờ bổ sung");
  assert.equal(capture({ city: "Đà Nẵng" }).rep, "");
  assert.equal(capture({ customer: "KH-102" }).rep, "");
  assert.equal(capture({ customer: "KH-101" }).rep, reps[0]);
  const inbox = apply(active, event, env("marketing"), 1);
  assert.equal(apply(inbox, event, env("marketing"), 2), inbox);
  assert.throws(() =>
    apply(
      inbox,
      { op: "advance", index: 0 },
      { ...env("sale"), rep: reps[1] },
      2,
    ),
  );
  const received = apply(inbox, { op: "advance", index: 0 }, env("sale"), 2);
  assert.equal(received.tasks[0].stage, "Đã tiếp nhận");
  assert.throws(() =>
    apply(received, { op: "advance", index: 0 }, env("sale"), 2),
  );
  assert.equal(JSON.stringify(received.journal).includes(reps[0]), false);
});
test("24A/28A: quyền theo cặp, chặn quyền chéo, ngày hết hạn loại trừ, không tự duyệt", () => {
  const start = initial(),
    p = { ...start.grants[0], subject: "PGD", rights: ["clients"] };
  const pending = apply(
    start,
    { op: "propose", grant: p, remove: false },
    env("admin"),
    0,
  );
  const close = { op: "decide", id: 1, accept: true };
  assert.throws(() => apply(pending, close, env("admin"), 1));
  const ok = apply(pending, close, env("director"), 1);
  const scope: Scope = {
    zone: "Bắc",
    brand: "GERTIO",
    city: "Hà Nội",
    ward: "",
  };
  const record = { ...scope, rep: reps[0] };
  assert.equal(
    canSee(ok.grants, env("deputy"), record, "2026-12-31", "clients"),
    true,
  );
  assert.equal(
    canSee(ok.grants, env("deputy"), record, "2027-01-01", "clients"),
    false,
  );
  assert.equal(
    canSee(ok.grants, env("deputy"), record, "2026-12-18", "debt"),
    false,
  );
  assert.equal(
    canSee(
      ok.grants,
      env("sale"),
      { ...record, rep: reps[1] },
      "2026-12-18",
      "clients",
    ),
    false,
  );
  ok.grants.push({
    ...ok.grants[0],
    subject: "PGD",
    brand: "ROMADIO",
    zone: "Trung",
  });
  assert.equal(
    canSee(
      ok.grants,
      env("deputy"),
      { ...record, brand: "ROMADIO" },
      "2026-12-18",
      "clients",
    ),
    false,
  );
  assert.equal(
    canSee(
      ok.grants,
      env("deputy"),
      { ...record, zone: "Trung" },
      "2026-12-18",
      "clients",
    ),
    false,
  );
  assert.throws(() => apply(ok, close, env("director"), 2));
});
test("31A: chỉ hiện khách được giao, quyền không được cộng theo vai trò", () => {
  assert.equal(clients(initial(), env("deputy")).length, 0);
  assert.equal(clients(initial(), env("admin")).length, 0);
  const own = clients(initial(), env("sale"));
  assert.ok(own.length > 0 && own.every((c) => c.rep === reps[0]));
  assert.throws(() =>
    apply(initial(), { op: "inspect", id: "KH-102" }, env("sale"), 0),
  );
  assert.equal(clients(initial(), env("director")).length, 40);
});
test("17A: yêu cầu đối chiếu chỉ Kho được đóng, không làm đổi tồn", () => {
  const before = inventory(db)("SP-01", "Hà Nội");
  const check = {
    op: "check",
    sku: "SP-01",
    warehouse: "Hà Nội",
    reason: "Đếm lại",
  };
  assert.throws(() => apply(initial(), check, env("warehouse"), 0));
  assert.throws(() =>
    apply(initial(), { ...check, warehouse: "Đà Nẵng" }, env("finance"), 0),
  );
  const waiting = apply(initial(), check, env("finance"), 0);
  assert.equal(apply(waiting, check, env("finance"), 1), waiting);
  const close = { op: "resolve", id: 1 };
  assert.throws(() => apply(waiting, close, env("finance"), 1));
  assert.equal(
    apply(waiting, close, env("warehouse"), 1).checks[0].closed,
    true,
  );
  assert.deepEqual(inventory(db)("SP-01", "Hà Nội"), before);
});
test("Q62: Sale báo thu, chỉ Kế toán xác nhận một lần", () => {
  const order = list(db, "order").find(
    (o) => debt(o) > 10000 && db[o.customer!].rep === reps[0],
  )!;
  assert.ok(order);
  const base = debt(order);
  const claim = execute(
    db,
    empty(),
    "sale",
    { action: "receive", id: order.id, qty: 10000, reason: "CT-MAU" },
    demoNow,
  );
  assert.equal(debt(claim.rows[order.id]), base);
  const decision = {
    action: "clearReceipt",
    index: 0,
    id: order.id,
    reason: "",
  };
  assert.throws(() => settle(db, claim, "director", decision, demoNow));
  assert.throws(() =>
    settle(db, claim, "finance", { ...decision, action: "ship" }, demoNow),
  );
  const done = settle(db, claim, "finance", decision, demoNow);
  assert.equal(debt(done.rows[order.id]), base - 10000);
  assert.throws(() => settle(db, done, "finance", decision, demoNow));
});
test("Q61: áp dụng ngưỡng chặt hơn và chặn thiếu hạn mức trước xuất", () => {
  const order = db["ĐH-1208"];
  const copy = {
    ...db,
    [order.customer!]: { ...db[order.customer!], credit: undefined },
  };
  assert.equal(releaseCheck(copy, order, "2026-12-18").blocked, true);
});
test("27A: bổ sung điều kiện còn thiếu, sinh đúng một tiềm năng và giữ nguồn", () => {
  const draft = apply(
    active,
    { ...event, consent: false },
    env("marketing"),
    1,
  );
  assert.equal(routeToCRM(db, empty(), draft.tasks[0], demoNow).revision, 0);
  const ready = apply(
    draft,
    {
      op: "review",
      index: 0,
      city: "Hà Nội",
      ward: "",
      need: true,
      consent: true,
      contact: true,
    },
    env("marketing"),
    2,
  );
  const state = routeToCRM(db, empty(), ready.tasks[0], demoNow);
  assert.equal(Object.keys(state.rows).length, 1);
  assert.equal(state.rows[ready.tasks[0].lead!].source, "Facebook");
  assert.equal(routeToCRM(db, state, ready.tasks[0], demoNow), state);
});
test("22A: lệnh tắt trợ lý trong Chat và bong bóng", () => {
  assert.equal(assistantCommand("@KeToan đối chiếu")?.agent, "KeToan");
  assert.equal(assistantCommand("@QuanTri ai được xem?")?.agent, "QuanTri");
});
