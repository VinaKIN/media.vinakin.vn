import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "../lib/crm/sales-seed";
import { demoNow } from "../lib/group/demo";
import { empty, type Row } from "../lib/crm/sales-model";
import { execute, loadChanges, type Command } from "../lib/crm/sales-store";
import {
  inventory,
  makeLine,
  plus,
  localDay,
  dues,
  paid,
  debt,
} from "../lib/crm/sales-calc";

import { handoffs } from "../shared/shell/marketing-data";
import { creditStatus, creditReviewer } from "../lib/crm/sales-links";

const today = localDay(demoNow),
  base = seed(demoNow),
  id = "DH-QA",
  customer = "KH-101";
const fields = {
  kind: "order",
  customer,
  lines: [makeLine(base["SP-04"], 1, today)],
  warehouse: "Hà Nội",
  receiver: "Khách QA",
  address: "HN",
  due: plus(today, 5),
} satisfies Partial<Row>;

function sample(db = base) {
  let delta = empty();
  const go = (
    actor: Parameters<typeof execute>[2],
    action: Command["action"],
    more: Partial<Command> = {},
  ) => {
    delta = execute(db, delta, actor, { id, action, ...more }, demoNow);
  };
  const read = () => ({ ...db, ...delta.rows });
  const draft = () => go("sale", "save", { data: fields });
  const confirm = () => {
    draft();
    go("sale", "confirm");
  };
  const reload = () => loadChanges(JSON.stringify(delta));
  return {
    go,
    read,
    draft,
    confirm,
    reload,
    stock: () => inventory(read())("SP-04"),
  };
}

const bid = "DH-QB";
function pair(limit = 500000000, createB = true) {
  const s = sample({
    ...base,
    [customer]: { ...base[customer], credit: limit },
  });
  s.confirm();
  const start = () => {
    s.go("sale", "save", { id: bid, data: fields });
    s.go("sale", "confirm", { id: bid });
  };
  if (createB) start();
  const accept = (target: string, qty: number, reason: string) => {
    s.go("sale", "receive", { id: target, qty, reason });
    s.go("finance", "clearReceipt", { id: target, index: 0 });
  };
  const release = () => {
    s.go("sale", "askRelease", { id: bid });
    s.go("finance", "release", { id: bid });
  };
  return { ...s, accept, start, release };
}

test("T01 · Không báo lại mã của phiếu đã phân bổ hết trên đơn khác", () => {
  const s = pair();
  s.accept(id, 500000, "PHIEU-88");
  assert.throws(
    () =>
      s.go("sale", "receive", { id: bid, qty: 500000, reason: "phieu - ８８" }),
    /Chứng từ/,
  );
  assert.equal(paid(s.read()[bid]), 0);
  assert.equal(debt(s.read()[id]) + debt(s.read()[bid]), 3820000);
});
test("T02 · Đảo khoản thu sau duyệt làm vượt hạn mức, không xuất hoặc bàn giao", () => {
  const s = pair(3500000, false);
  s.accept(id, 2160000, "QA");
  s.start();
  s.release();
  s.go("finance", "void", { index: 0, reason: "Sai chứng từ" });
  const credit = creditStatus(s.read(), s.read()[bid], today);
  assert.equal(credit.projected, 4320000);
  assert.equal(credit.pending, true);
  const before = s.stock().held;
  for (const action of ["ship", "dispatch"] as const)
    assert.throws(
      () => s.go("warehouse", action, { id: bid, index: 0, qty: 1 }),
      /hạn mức|ngoại lệ|duyệt xuất/,
    );
  assert.equal(s.stock().held, before);
  assert.equal(s.reload()?.rows[bid].status, "Đã xác nhận");
});
const ticket = {
  id: "NK-101",
  name: "Người liên hệ",
  brand: "GERTIO",
  owner: "Hoàng Anh",
  stage: 5,
  region: "Hà Nội",
  interest: "Cửa nhôm kính",
  due: 0,
  intake: { email: "ketnoi@example.test", company: "Công ty mẫu" },
  place: { project: "Biệt thự mẫu", ward: "Phường mẫu" },
};
const room = { state: { began: 0, minutes: 0, leads: [ticket] } };
const lead = "MKT-V10-" + ticket.id;
function accepted() {
  const s = sample();
  s.go("sale", "save", {
    id: lead,
    marketingIntake: true,
    data: {
      kind: "lead",
      name: ticket.name,
      email: ticket.intake.email,
      external: lead,
      org: ticket.intake.company,
      place: ticket.place.project,
      ward: ticket.place.ward,
      interest: ticket.interest,
    },
  });
  return s;
}
test("T03 · Chuyển đổi bắt buộc đối chiếu phiếu Marketing, kể cả khi CRM còn bản cũ", () => {
  const s = accepted();
  assert.throws(
    () =>
      s.go("sale", "convert", {
        id: lead,
        data: { customer: "", group: "Nhà thầu" },
      }),
    /Marketing/,
  );
  assert.equal(s.read()[lead].customer, undefined);
});
test("T04 · Giữ công ty, công trình, phường xã khi nhận phiếu", () => {
  const [r] = handoffs(room, "sale");
  assert.deepEqual(r, {
    ...r,
    company: ticket.intake.company,
    project: ticket.place.project,
    ward: ticket.place.ward,
  });
  const s = accepted();
  assert.equal(s.read()[lead].place, ticket.place.project);
});
test("T05 · Hẹn sớm hơn hạn gốc trên số tiền chưa thu", () => {
  const s = pair();
  s.accept(id, 1200000, "QA-10");
  s.go("sale", "plan", { qty: 500000, date: plus(today, 1) });
  assert.deepEqual(dues(s.read()[id]), [
    { date: plus(today, 1), amount: 500000 },
    { date: plus(today, 5), amount: 460000 },
  ]);
});
test("T06 · Từ chối lập lịch khi đã hết nợ", () => {
  const s = pair();
  s.accept(id, 2160000, "PHIEU-09");
  assert.throws(
    () => s.go("sale", "plan", { qty: 1, date: plus(today, 20) }),
    /lịch thu|còn/,
  );
});

test("T01 · Hai phần của một phiếu, giữ số chờ, kiểm tra lại lúc duyệt", () => {
  const s = pair();
  const split = (target: string, qty: number, proofTotal = 500000) =>
    s.go("sale", "receive", { id: target, qty, proofTotal, reason: "P-101" });
  split(id, 200000);
  assert.throws(() => split(bid, 300001), /Chứng từ/);
  assert.throws(() => split(bid, 300000, 700000), /Chứng từ/);
  split(bid, 300000);
  s.go("finance", "clearReceipt", { id: bid, index: 0 });
  s.go("finance", "clearReceipt", { index: 0 });
  assert.throws(() => s.go("finance", "clearReceipt", { index: 0 }));
  assert.equal(paid(s.read()[id]) + paid(s.read()[bid]), 500000);
  assert.equal(s.reload()?.rows[bid].payments?.[0].proofTotal, 500000);
  const third = "DH-QC";
  s.go("sale", "save", { id: third, data: fields });
  s.go("sale", "confirm", { id: third });
  assert.throws(() => split(third, 1), /Chứng từ/);
});
test("T01 · Chứng từ khác khách và hai dòng chờ cũ không được xác nhận trùng", () => {
  const s = pair();
  s.go("sale", "receive", { qty: 200000, proofTotal: 500000, reason: "ABC" });
  const other = s.read();
  const collision = { ...other, [bid]: { ...other[bid], customer: "KH-104" } };
  assert.throws(
    () =>
      sample(collision).go("manager", "receive", {
        id: bid,
        qty: 1,
        reason: "ABC",
        proofTotal: 500000,
      }),
    /Chứng từ/,
  );
  const legacy = sample({
    ...other,
    [bid]: {
      ...other[bid],
      claims: [
        {
          date: today,
          proof: "abc",
          by: "sale",
          amount: 500000,
          state: "Chờ Kế toán",
        },
      ],
    },
  });
  assert.throws(
    () => legacy.go("finance", "clearReceipt", { id: bid, index: 0 }),
    /Chứng từ/,
  );
  assert.equal(paid(legacy.read()[bid]), 0);
});
test("T02 · Giữ hàng đến khi có ngoại lệ và Kế toán duyệt lại", () => {
  const s = pair(3500000, false);
  s.accept(id, 2160000, "PHIEU-MOI");
  s.start();
  s.release();
  s.go("finance", "void", { index: 0, reason: "Sai chứng từ" });
  assert.equal(s.read()[bid].release?.state, "Chờ duyệt xuất");
  assert.throws(() => s.go("finance", "release", { id: bid }), /ngoại lệ/);
  s.go(creditReviewer(s.read(), s.read()[bid], today), "approveCredit", {
    id: bid,
    reason: "Đã đối chiếu công nợ",
  });
  assert.throws(
    () => s.go("warehouse", "ship", { id: bid, index: 0, qty: 1 }),
    /duyệt xuất/,
  );
  s.go("finance", "release", { id: bid });
  s.go("warehouse", "ship", { id: bid, index: 0, qty: 1 });
  assert.equal(s.reload()?.rows[bid].status, "Đã giao");
});
test("T02 · Tăng nợ nhưng còn trong hạn mức vẫn được giao", () => {
  const s = pair(5000000, false);
  s.accept(id, 2160000, "PHIEU-MOI");
  s.start();
  s.release();
  s.go("finance", "void", { index: 0, reason: "Sai chứng từ" });
  s.go("warehouse", "ship", { id: bid, index: 0, qty: 1 });
  assert.equal(s.read()[bid].status, "Đã giao");
});
test("T03–T04 · Trả lại, sai Sale hoặc sai phiếu không được chuyển. Nhận lại đúng thì giữ dữ liệu", () => {
  const s = accepted();
  const convert = (marketingTicket: typeof ticket) =>
    s.go("sale", "convert", {
      id: lead,
      marketingTicket,
      data: { customer: "", group: "Nhà thầu" },
    });
  for (const patch of [
    { stage: 3 },
    { stage: 4 },
    { owner: "Khác" },
    { id: "NK-102" },
  ])
    assert.throws(() => convert({ ...ticket, ...patch }), /Marketing/);
  convert(ticket);
  const rows = s.reload()!.rows;
  assert.equal(rows[rows[lead].customer!].ward, ticket.place.ward);
  assert.equal(rows[rows[lead].customer!].name, ticket.intake.company);
  assert.equal(rows[rows[lead].contact!].name, ticket.name);
  assert.equal(rows[rows[lead].deal!].place, ticket.place.project);
  assert.throws(() => convert(ticket));
});
for (const days of [1, 5, 8]) {
  test(
    "T05–T06 · Hẹn ngày +" +
      days +
      " trong phần chưa hẹn, không dùng tiền đã thu",
    () => {
      const s = pair();
      s.accept(id, 1200000, "PHIEU-01");
      const plan = (qty: number) =>
        s.go("sale", "plan", { qty, date: plus(today, days) });
      assert.throws(() => plan(960001));
      plan(959999);
      assert.throws(() => plan(2));
      plan(1);
      assert.throws(() => plan(1));
      assert.equal(
        dues(s.reload()!.rows[id]).reduce((n, p) => n + p.amount, 0),
        960000,
      );
      s.go("finance", "void", { index: 0, reason: "Báo nhầm" });
      assert.equal(
        dues(s.read()[id]).reduce((n, p) => n + p.amount, 0),
        2160000,
      );
    },
  );
}

test("T02 · Phiếu kho đã chuẩn bị phải chờ duyệt lại nếu nợ tăng quá hạn mức", () => {
  const s = pair(3500000, false);
  s.accept(id, 2160000, "T02-XK");
  s.start();
  s.release();
  const slip = "XK-KIEMTRA";
  s.go("sale", "save", {
    id: slip,
    data: {
      kind: "stockout",
      order: bid,
      items: [{ index: 0, qty: 1, value: 0, condition: "Còn bán được" }],
    },
  });
  s.go("warehouse", "prepare", { id: slip });
  const held = s.stock().held;
  s.go("finance", "void", { index: 0, reason: "Sai chứng từ" });
  assert.throws(() => s.go("warehouse", "issue", { id: slip }), /duyệt xuất/);
  assert.equal(s.read()[slip].status, "Đã chuẩn bị");
  assert.equal(s.stock().held, held);
  s.go(creditReviewer(s.read(), s.read()[bid], today), "approveCredit", {
    id: bid,
    reason: "Chấp nhận sau đối chiếu",
  });
  s.go("finance", "release", { id: bid });
  s.go("warehouse", "issue", { id: slip });
  assert.equal(s.read()[slip].status, "Đã xuất");
  assert.equal(s.stock().held, held - 1);
});

test("T02 · Qua ngày đến hạn vẫn phải đối chiếu nợ tại thời điểm thực giao", () => {
  const s = pair();
  s.release();
  assert.throws(
    () =>
      execute(
        s.read(),
        empty(),
        "warehouse",
        { id: bid, action: "ship", index: 0, qty: 1 },
        plus(today, 6) + "T03:00:00.000Z",
      ),
    /duyệt xuất/,
  );
});

test("T05 · Đợt thu tiếp theo chỉ giảm lịch chưa trả, giữ nguyên số khi tải lại", () => {
  const s = pair();
  s.accept(id, 1200000, "T05-1");
  s.go("sale", "plan", { qty: 500000, date: plus(today, 1) });
  s.go("sale", "receive", { qty: 200000, reason: "T05-2" });
  s.go("finance", "clearReceipt", { index: 1 });
  assert.throws(() =>
    s.go("sale", "plan", { qty: 460001, date: plus(today, 2) }),
  );
  s.go("sale", "plan", { qty: 460000, date: plus(today, 2) });
  assert.deepEqual(dues(s.reload()!.rows[id]), [
    { date: plus(today, 1), amount: 300000 },
    { date: plus(today, 2), amount: 460000 },
  ]);
});
