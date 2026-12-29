import assert from "node:assert/strict";
import { test } from "node:test";
import {
  initial,
  dispatch,
  command,
  view,
  alarms,
  clockStart,
  work,
  type Seat,
  type Ticket,
} from "../scripts/marketing-review/operations";
import { advance } from "../scripts/marketing-review/suite";
import {
  filterRows,
  start,
  change,
} from "../scripts/marketing-review/ui/logic";

const at = clockStart;
const contact = {
  kind: "capture",
  campaign: "C1",
  name: "Mẫu 10",
  phone: "",
  email: "v10@example.test",
  region: "Đà Nẵng",
  ward: "Hải Châu",
  brand: "GERTIO",
  interest: "Cửa nhôm kính",
  medium: "Website",
  opt: true,
  project: "Nhà mẫu",
};
function room(region = contact.region) {
  const s = initial(at, true);
  const act = (who: Seat, op: unknown, now = at) =>
    dispatch(s, who, command.parse(op), now);
  act("Marketing", { op: "marketing", task: { ...contact, region } });
  const t = s.leads[0];
  return { s, act, t, id: t.id };
}
test("V10 Q92 · Giao đúng phường ngay, không đợi Email và không giao lần hai", () => {
  const { s, t, act, id } = room();
  assert.equal(t.stage, 4);
  assert.equal(t.owner, "Bảo Trâm");
  assert.equal(s.marketing.jobs[0].status, "Chờ gửi");
  advance(s, at + 60000);
  assert.equal(s.marketing.jobs[0].status, "Chờ tương tác");
  act(
    "Marketing",
    { op: "marketing", task: { kind: "signal", id, event: "Mở thư" } },
    at + 61000,
  );
  assert.equal(t.history.filter((v) => v.includes("Giao Bảo Trâm")).length, 1);
  assert.equal(t.stage, 4);
  assert.equal(
    view(s, "QLKD 2", at).data.some((v) => v.id === id),
    false,
  );
  assert.equal(
    view(s, "Bảo Trâm", at).data.some((v) => v.id === id),
    true,
  );
});
test("V10 Q92 · Thiếu địa bàn vẫn theo dõi sau hủy thư, Sale nhận thì ngừng kịch bản chờ", () => {
  const { s, t, id, act } = room("");
  assert.equal(t.stage, 3);
  act("Marketing", {
    op: "marketing",
    task: { kind: "signal", id, event: "Hủy nhận" },
  });
  advance(s, at + 60000);
  assert.equal(s.marketing.jobs[0].status, "Đã chặn");
  assert.ok(alarms(t, at).includes("Thiếu địa bàn"));
  act("Marketing", {
    op: "assign",
    id,
    place: { ...t.place, region: "Hà Nội", ward: "Tây Hồ" },
  });
  assert.equal(t.owner, "Khánh Vy");
  const b = room();
  b.act("Bảo Trâm", { op: "take", id: b.id });
  advance(b.s, at + 60000);
  assert.equal(b.s.marketing.jobs[0].sent, undefined);
  assert.equal(b.s.marketing.jobs[0].status, "Đã chặn");
});
test("V10 · Lịch gọi theo từng nhu cầu giữ đúng người, quá hạn, đổi lịch và đóng một lần", () => {
  const { t, s, act, id } = room();
  act("Bảo Trâm", { op: "take", id });
  const due = at + 120000;
  const reply = { op: "reply", id, note: "Khách hẹn gọi lại", nextAt: due };
  for (const nextAt of [at - 1, at, -1, Number.MAX_SAFE_INTEGER])
    assert.throws(() => act("Bảo Trâm", { ...reply, nextAt }));
  act("Bảo Trâm", reply);
  assert.equal(t.stage, 6);
  assert.deepEqual(alarms(t, due), ["Hẹn gọi lại"]);
  assert.deepEqual(alarms(t, due + 1), ["Quá hạn", "Hẹn gọi lại"]);
  assert.ok(work(t, due + 1).late);
  assert.equal(
    filterRows(view(s, "Bảo Trâm", due + 1).data, { late: true }).some(
      (x) => x.id === id,
    ),
    true,
  );
  const next = {
    op: "follow",
    id,
    expected: due,
    note: "Đổi giờ",
    nextAt: due + 60000,
  };
  for (const who of [
    "Sale",
    "QLKD",
    "Marketing",
    "Giám đốc",
    "Quản trị",
  ] as const)
    assert.throws(() => act(who, next, due));
  act("Bảo Trâm", next, due);
  assert.throws(() => act("Bảo Trâm", next, due));
  assert.equal(work(t, due + 1).late, false);
  const close = { op: "follow", id, expected: due + 60000, note: "Đã liên hệ" };
  act("Bảo Trâm", close, due + 1);
  assert.throws(() => act("Bảo Trâm", close, due + 1));
  assert.deepEqual(alarms(t, due + 1), []);
  assert.equal(t.history.filter((v) => v.includes("Đổi giờ")).length, 1);
  assert.ok(!view(s, "Hoàng Anh", due + 1).data.some((x) => x.id === id));
});
test("V10 · Chỉ hiện hẹn trong phạm vi, giữ đúng chủ khách giữa hai công trình", () => {
  const { s, act, id, t } = room();
  act("Bảo Trâm", { op: "take", id });
  act("Bảo Trâm", { op: "reply", id, note: "Hẹn", nextAt: at + 100000 });
  act("Marketing", {
    op: "need",
    id,
    place: {
      ...t.place,
      project: "Công trình khác",
      region: "Hà Nội",
      ward: "Tây Hồ",
    },
    interest: "Cửa",
    brand: "ROMADIO",
  });
  const other = s.leads[0];
  assert.equal(other.owner, t.owner);
  assert.equal(other.callAt, undefined);
  assert.equal(other.nearby, "Khánh Vy");
  const only = (who: Seat) =>
    view(s, who, at).data.filter(
      (x): x is Ticket => "contactId" in x && x.contactId === t.contactId,
    );
  assert.equal(only("QLKD").length, 2);
  assert.equal(only("QLKD 2").length, 0);
  assert.equal(only("Khánh Vy").length, 0);
});
test("V10 · Biên nhận cũ không làm khớp cổng. Dùng lại sự kiện không ghi hai lần", () => {
  let s = start();
  for (const [i, role] of (
    ["Cổng", "Marketing", "Sale", "QLKD", "Giám đốc"] as const
  ).entries())
    s = change(s, "GERTIO", role, i);
  s = change(s, "GERTIO", "Hệ thống", 5, "Sai phiên bản");
  assert.equal(s.cases.GERTIO.writes, 0);
  assert.equal(s.cases.GERTIO.step, 5);
  s = change(s, "GERTIO", "Hệ thống", 5);
  s = change(s, "GERTIO", "Hệ thống", 6);
  assert.equal(s.cases.GERTIO.writes, 1);
  assert.equal(s.cases.ROMADIO.writes, 0);
});
