import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  clockStart as at,
  dispatch,
  command,
  view,
  alarms,
  seller,
  seats,
  type Seat,
} from "../scripts/marketing-v10/operations";

function setup() {
  const db = initial();
  const row = db.leads.find(
    (l) => l.stage === 4 && l.place.region && l.intake?.email,
  )!;
  const seat = seats.find((s) => seller(s) === row.owner)!;
  const send = (u: Seat, op: string, data: object = {}, now = at) =>
    dispatch(db, u, command.parse({ id: row.id, op, ...data }), now);
  return { db, row, seat, send };
}

test("Sale trả đúng nhu cầu, Marketing bổ sung và giao lại cho chủ cũ", () => {
  const { db, row, seat, send } = setup();
  const owner = row.owner;
  assert.throws(() => send("Marketing", "return", { note: "Thiếu bản vẽ" }));
  assert.throws(() => send(seat, "return", { note: " " }));
  send(seat, "return", { note: "Thiếu kích thước" });
  assert.ok(alarms(row, at).includes("Cần bổ sung"));
  assert.ok(!view(db, seat, at).data.some((l) => l.id === row.id));
  assert.throws(() => send("Marketing", "assign", { place: row.place }));
  send("Marketing", "assign", {
    place: { ...row.place, region: "Hà Nội" },
    supplement: "2 × 3 m",
  });
  assert.equal(row.owner, owner);
  assert.equal(row.stage, 4);
  assert.equal(row.rework, undefined);
  send(seat, "take");
  send(seat, "reply", { note: "Hẹn khảo sát", nextAt: at + 60000 });
  assert.ok(alarms(row, at + 60001).includes("Quá hạn"));
  assert.throws(() => send(seat, "follow", { note: "Sai", expected: at }));
  send(seat, "follow", { note: "Đã gọi", expected: at + 60000 }, at + 61000);
  assert.deepEqual(alarms(row, at + 61000), []);
});

test("Đại lý chỉ nhận sau hai xác nhận, chuyển đúng 24 giờ và thu hồi", () => {
  const { row, send } = setup();
  row.shareProof = "Form F1 v2";
  assert.throws(() => send("Marketing", "refer"));
  send(
    seats.find((s) => seller(s) === row.owner)!,
    "take",
  );
  const sale = seats.find((s) => seller(s) === row.owner)!;
  assert.throws(() => send(sale, "refer"));
  send(sale, "confirmCall", { note: "Đã hỏi lại" });
  send(sale, "refer");
  const first = row.referral?.dealer;
  assert.ok(first);
  assert.throws(() => send(sale, "redirect", {}, at + 86399999));
  send(sale, "redirect", {}, at + 86400000);
  assert.notEqual(row.referral?.dealer, first);
  send(sale, "revoke");
  assert.equal(row.referral, undefined);
  assert.throws(() => send(sale, "refer"));
});
