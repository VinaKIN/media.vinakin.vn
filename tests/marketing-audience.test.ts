import { test } from "node:test";
import assert from "node:assert/strict";
import {
  empty,
  clockStart as at,
  initial,
  command,
  dispatch,
  view,
  type Ticket,
} from "../scripts/marketing-v10/operations";
import { advance, allowed } from "../scripts/marketing-v10/suite";
import {
  careGate,
  lifeSummary,
  reminders,
  syncLedger,
} from "../scripts/marketing-v10/life";
import { emptyDesk } from "../scripts/marketing-v10/desk";
function room() {
  const s = initial();
  for (const n of [1, 2])
    dispatch(
      s,
      "Sale",
      command.parse({
        op: "capture",
        name: "Điểm " + n,
        device: "desktop",
        email: "mock" + n + "@example.test",
        phone: "090000011" + n,
        brand: "ROMADIO",
        segment: "Đại lý",
        source: "QR",
        interest: "Cửa đi",
        place: { ...empty, region: "Đà Nẵng" },
        request: true,
        note: "",
        expected: "",
        ads: n === 1,
        channels: ["Email", "Zalo OA"],
        proof: "Tại showroom",
      }),
      at,
    );
  return s;
}
test("Tiếp thị lại · OA không cấp ZNS, tách tệp quảng cáo và gửi nhóm theo quyền", () => {
  const s = room(),
    [x, y] = s.leads;
  assert.equal(allowed(s.marketing, x, "Zalo ZNS"), false);
  assert.equal(allowed(s.marketing, x, "Email"), false);
  assert.equal(careGate(s, x, "Zalo OA", at), "");
  assert.notEqual(careGate(s, x, "Ads", at), "");
  assert.equal(careGate(s, y, "Ads", at), "");
  const op = command.parse({
    op: "audience",
    kind: "Khách mới",
    channel: "Email",
    ids: [x.id, y.id],
    delay: 1,
  });
  assert.throws(() => dispatch(s, "Sale", op, at), /FORBIDDEN/);
  dispatch(s, "Marketing", op, at);
  dispatch(
    s,
    "Marketing",
    { op: "life", id: y.id, event: "Rút đồng ý" },
    at + 59000,
  );
  advance(s, at + 60000);
  assert.equal(y.life?.runs[0].status, "Đã dừng");
  assert.equal(x.life?.runs[0].status, "Đã gửi thử");
  assert.equal(careGate(s, x, "Zalo OA", at + 60000 + 86400000), "");
  assert.match(careGate(s, x, "Zalo OA", at + 60000 + 86400000 - 1), /24/);
  assert.throws(
    () => dispatch(s, "Marketing", op, at + 2 * 86400000),
    /NO_CONSENT/,
  );
  assert.equal(x.life?.runs.length, 1);
});
test("Đối soát Kinh doanh · nhắc một lần khi giao, hủy đơn ngừng nhắc, không thay doanh số mẫu", () => {
  const s = room(),
    t = s.leads[0];
  const d = emptyDesk();
  s.marketing.desk = d;
  d.ledger.push({
    order: "O1",
    ticket: t.id,
    lead: "L1",
    state: "Đã giao",
    source: "QR",
    entries: [{ date: "2026-12-28", amount: 100000 }],
    changes: [],
    exported: at,
  });
  syncLedger(s, at);
  const length = t.history.length;
  syncLedger(s, at + 1000);
  assert.equal(t.history.length, length);
  assert.ok(reminders(t, at).includes("Hỏi thăm sau giao"));
  d.ledger[0].state = "Đã hủy";
  d.ledger[0].entries = [];
  syncLedger(s, at + 2000);
  assert.ok(!reminders(t, at + 2000).includes("Hỏi thăm sau giao"));
  assert.equal(
    s.marketing.sales.reduce((sum, x) => sum + x.amount, 0),
    124000000,
  );
});
test("5.000 nhu cầu · phân nhóm hồ sơ và quyền xem từng đội", () => {
  const s = room();
  s.leads = Array.from({ length: 5000 }, (_, i): Ticket => ({
    ...s.leads[0],
    id: String(i),
    owner: i % 2 ? "Minh Khang" : "Hoàng Anh",
    contactId: String(i),
  }));
  assert.equal(lifeSummary(s.leads, []).size, 5000);
  assert.equal(view(s, "Sale", at).data.length, 2500);
  assert.equal(view(s, "QLKD 2", at).data.length, 2500);
  assert.equal(view(s, "Quản trị", at).data.length, 0);
});
