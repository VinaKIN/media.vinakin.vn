import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seed } from "../lib/crm/sales-seed";
import {
  empty,
  list,
  type DB,
  type Role,
  type Row,
} from "../lib/crm/sales-model";
import { execute, visible, type Command } from "../lib/crm/sales-store";
import {
  confirmed,
  inventory,
  localDay,
  quantity,
} from "../lib/crm/sales-calc";
import {
  available,
  canCreate,
  canEdit,
  canRefund,
  covered,
  docKinds,
  isDoc,
  issuable,
  lowStock,
  nextSteps,
  orderStages,
  parseLeads,
  returnable,
  shortages,
  uninvoiced,
  type Step,
} from "../lib/crm/after-view";

const db = seed(demoNow),
  today = localDay(demoNow),
  roles: Role[] = ["sale", "manager", "director"];
const run = (base: DB, role: Role, ...commands: Command[]) => ({
  ...base,
  ...commands.reduce((d, c) => execute(base, d, role, c, demoNow), empty())
    .rows,
});
const all: Omit<Step, "label">[] = [
  ...(
    [
      "submit",
      "approve",
      "reject",
      "cancel",
      "restock",
      "finish",
      "accept",
      "number",
      "prepare",
      "issue",
      "convert",
    ] as const
  ).map((action) => ({ action })),
  ...[
    "Đã đặt",
    "Đã nhận",
    "Đang xử lý",
    "Chờ khách",
    "Hoàn thành",
    "Mới",
    "Đang liên hệ",
    "Đủ điều kiện",
    "Không phù hợp",
  ].map((status) => ({ action: "advance" as const, status })),
];

test("Every button shown is accepted by the command, and every hidden one is refused", () => {
  const rows = Object.values(db).filter(
    (r) => isDoc(r.kind) || r.kind === "lead",
  );
  // The same documents again, as if the manager had written them.
  const extra = rows.map((r) => ({
    ...r,
    id: r.id + "9",
    creator: "manager" as const,
    sender: r.sender && ("manager" as const),
  }));
  // Every state a return, refund or purchase can be in.
  const states: Row[] = ["Nháp", "Đã duyệt", "Đã nhận hàng", "Hủy"].map(
    (status, i) => ({
      ...list(db, "return")[0],
      id: "TH-80" + i,
      status,
      sender: undefined,
    }),
  );
  const base: DB = {
    ...db,
    ...Object.fromEntries([...extra, ...states].map((r) => [r.id, r])),
  };
  let shown = 0;
  for (const r of [...rows, ...extra, ...states])
    for (const role of roles) {
      if (!visible(r, role)) continue;
      const steps = nextSteps(r, role);
      for (const s of all) {
        const offered = steps.some(
          (x) => x.action === s.action && x.status === s.status,
        );
        let error = "";
        try {
          run(base, role, {
            id: r.id,
            action: s.action,
            reason: "Kiểm tra",
            data: {
              ...(s.status ? { status: s.status } : {}),
              invoiceNo: "GIẢ-1",
              invoiceDate: today,
            },
          });
        } catch (e) {
          error = (e as Error).message;
        }
        const label = [r.id, r.status, role, s.action, s.status, error].join(
          " | ",
        );
        if (offered) {
          shown++;
          // Stock and quantity limits depend on data, not on the button.
          assert.ok(!error || /tồn|vượt|đã có/.test(error), label);
        } else assert.ok(error, label);
      }
    }
  assert.ok(shown > 150);
});

test("Creating and editing follow the role rules", () => {
  assert.equal(canCreate("return", "director"), false);
  assert.equal(canCreate("invoice", "director"), true);
  assert.ok(docKinds.every((k) => !canCreate(k, "dealer")));
  const draft = list(db, "invoice").find((r) => r.status === "Nháp")!;
  assert.equal(canEdit(draft, "sale"), true);
  assert.equal(canEdit({ ...draft, status: "Chờ xử lý" }, "sale"), false);
});

test("Quantities offered by the forms are exactly what the commands accept", () => {
  const order = list(db, "order").find(
    (o) =>
      o.rep === "Hoàng Anh" &&
      returnable(db, o).length &&
      !list(db, "return").some((r) => r.order === o.id),
  )!;
  const [{ index, left }] = returnable(db, order);
  const give = (qty: number) =>
    run(
      db,
      "sale",
      {
        id: "TH-900",
        action: "save",
        data: {
          kind: "return",
          order: order.id,
          reason: "Khác",
          items: [{ index, qty, value: 0, condition: "Còn bán được" }],
        },
      },
      { id: "TH-900", action: "submit" },
    );
  assert.throws(() => give(left + 1), /vượt/);
  const after = give(left);
  assert.ok(!returnable(after, order).some((x) => x.index === index));
  assert.ok(returnable(after, order, "TH-900").some((x) => x.index === index));

  const open = list(db, "order").find((o) => issuable(db, o).length)!;
  const [part] = issuable(db, open);
  assert.ok(
    part.left <=
      quantity(open.lines![part.index]) - open.lines![part.index].delivered,
  );

  const [ship] = uninvoiced(db, order);
  const billed = run(db, "sale", {
    id: "HDN-900",
    action: "save",
    data: {
      kind: "invoice",
      order: order.id,
      shipment: ship.code,
      items: ship.items.map((x) => ({
        index: x.index,
        qty: x.left,
        value: 0,
        condition: "Còn bán được" as const,
      })),
    },
  });
  assert.ok(!uninvoiced(billed, order).some((x) => x.code === ship.code));
  assert.ok(covered(db, order).length);
  assert.equal(canRefund(db, order), 0);
  assert.equal(available(db, "refund", order), false);
  assert.equal(available(db, "return", order), true);
  assert.equal(available(after, "return", { ...order, status: "Nháp" }), false);
});

test("Shortages, low stock and order stages", () => {
  const stock = inventory(db);
  for (const o of list(db, "order").filter(confirmed)) {
    assert.ok(shortages(db, o, stock).every((s) => s.qty > 0));
    const stages = orderStages(db, o);
    assert.equal(stages.length, 5);
    assert.equal(stages[0][1], "xong");
    assert.equal(stages[1][1] === "xong", o.status === "Đã giao");
    assert.equal(stages[4][1] === "xong", !!o.recorded);
  }
  assert.ok(
    lowStock(db, stock).every(
      (x) => stock(x.sku).available < db[x.sku].minStock!,
    ),
  );
});

test("Leads: pasted rows are checked, activities follow the lead into the customer", () => {
  const sheet = parseLeads(
    "Tên\tĐiện thoại\nKhách A\t0900000001\t\ta@example.test\tĐơn vị A\nKhách B\t0900 000 001\nKhách C\t\t\tsai-email",
  );
  assert.equal(sheet.entries.length, 1);
  assert.equal(sheet.entries[0].org, "Đơn vị A");
  assert.equal(sheet.errors.length, 2);

  const call: Command = {
    id: "HD-900",
    action: "save",
    data: {
      kind: "activity",
      target: "TN-001",
      name: "Gọi tiềm năng",
      group: "Cuộc gọi",
      date: today,
    },
  };
  const logged = run(db, "sale", call);
  assert.equal(logged["HD-900"].rep, db["TN-001"].rep);
  assert.equal(logged["HD-900"].customer, undefined);
  const foreign = list(db, "lead").find((r) => r.rep !== "Hoàng Anh")!;
  assert.throws(() =>
    run(db, "sale", { ...call, data: { ...call.data, target: foreign.id } }),
  );
  const turned = run(db, "sale", call, { id: "TN-001", action: "convert" });
  assert.equal(turned["HD-900"].customer, turned["TN-001"].customer);
  assert.ok(turned["HD-900"].customer);
});
